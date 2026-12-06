import { describe, test, expect } from '@jest/globals';
import { resolveTurn, leaveBattle } from '../../src/battle/engine.js';

/** Objetos equipados, habilidades, Sustituto y Transformación (traits.js y engine.js). */

const always = () => 0;
const never = () => 0.999;
const move = (o = {}) => ({
    name: 'tackle', label: 'Placaje', power: 40, accuracy: 100, priority: 0, pp: 35, ppLeft: 35,
    type: 'normal', damageClass: 'physical', target: 'selected-pokemon', relations: { double: [], half: [], none: ['ghost'] }, ...o,
});
const status = (name, o = {}) => move({ name, label: name, power: 0, damageClass: 'status', ...o });
const mon = (o = {}) => ({
    id: 'x', name: 'rattata', level: 20, hp: 100, maxHp: 100, types: ['normal'],
    stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 50 }, moves: [move()], volatile: {}, ...o,
});
const fast = (o = {}) => mon({ name: 'jolteon', stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 200 }, ...o });
const turn = (pm, em, { player = fast(), enemy = mon(), rng = never, field = null } = {}) => resolveTurn({ player, enemy, playerMove: pm, enemyMove: em, rng, field });
const dmg = (pm, opts) => 100 - turn(pm, null, opts).enemy.hp;
const types = (events) => events.map((e) => e.type);

describe('objetos equipados', () => {
    test('Restos curan al final del turno; Baya Zidra se come con poca vida y se gasta', () => {
        const r = turn(null, null, { player: fast({ hp: 60, heldItem: 'leftovers' }) });
        expect(r.player.hp).toBe(66);
        const berry = turn(null, move({ power: 120 }), { enemy: mon(), player: fast({ hp: 60, heldItem: 'sitrus-berry' }) });
        expect(berry.events).toContainEqual(expect.objectContaining({ type: 'item-used', item: 'sitrus-berry' }));
        expect(berry.player.heldItem).toBeNull();
    });

    test('potenciador de tipo (+20 %), Cinta Elegida (+50 % de ataque) y Vidasfera (+30 % con retroceso)', () => {
        const base = dmg(move());
        expect(dmg(move(), { player: fast({ heldItem: 'silk-scarf' }) })).toBeGreaterThan(base);
        expect(dmg(move(), { player: fast({ heldItem: 'charcoal' }) })).toBe(base);
        expect(dmg(move(), { player: fast({ heldItem: 'choice-band' }) })).toBeGreaterThan(base * 1.3);
        const orb = turn(move(), null, { player: fast({ heldItem: 'life-orb' }) });
        expect(orb.player.hp).toBe(90);
    });

    test('objeto elegido: queda fijado el primer movimiento', () => {
        const ember = move({ name: 'ember', type: 'fire', damageClass: 'special' });
        const player = fast({ heldItem: 'choice-specs', moves: [move(), ember] });
        const first = turn(move(), null, { player });
        expect(first.player.volatile.choiceLock).toBe('tackle');
        const second = turn(ember, null, { player: first.player });
        expect(second.events.find((e) => e.type === 'move').move).toBe('tackle');
        // Al cambiar de pokemon (PvP) se libera
        expect(leaveBattle(second.player).volatile.choiceLock).toBeUndefined();
    });

    test('Banda Focus: con la vida llena aguanta con 1 PS y se gasta', () => {
        const r = turn(move({ power: 500 }), null, { enemy: mon({ heldItem: 'focus-sash' }) });
        expect(r.enemy.hp).toBe(1);
        expect(r.enemy.heldItem).toBeNull();
        expect(types(r.events)).toContain('endure');
    });

    test('Baya Ziuela cura el estado al momento', () => {
        const r = turn(status('thunder-wave', { ailment: 'paralysis', type: 'electric' }), null, { enemy: mon({ heldItem: 'lum-berry' }) });
        expect(r.enemy.status).toBeNull();
        expect(r.enemy.heldItem).toBeNull();
    });
});

describe('habilidades', () => {
    test('Espesura/Mar Llamas/Torrente: +50 % con poca vida', () => {
        const vine = move({ name: 'vine-whip', type: 'grass' });
        const full = dmg(vine, { player: fast({ ability: 'overgrow' }) });
        const low = dmg(vine, { player: fast({ ability: 'overgrow', hp: 20 }) });
        expect(low).toBeGreaterThan(full * 1.3);
    });

    test('Intimidación baja el ataque del rival al salir (una sola vez)', () => {
        const r = turn(null, null, { player: fast({ ability: 'intimidate' }) });
        expect(r.enemy.stages.attack).toBe(-1);
        expect(turn(null, null, { player: r.player, enemy: r.enemy }).enemy.stages.attack).toBe(-1);
    });

    test('Levitación anula tierra; Absorbe Agua cura con agua', () => {
        const quake = move({ name: 'earthquake', type: 'ground', power: 100 });
        expect(dmg(quake, { enemy: mon({ ability: 'levitate' }) })).toBe(0);
        const r = turn(move({ name: 'water-gun', type: 'water', damageClass: 'special' }), null, { enemy: mon({ ability: 'water-absorb', hp: 50 }) });
        expect(r.enemy.hp).toBe(75);
    });

    test('Electricidad Estática puede paralizar a quien golpea con un ataque físico', () => {
        const r = turn(move(), null, { enemy: mon({ ability: 'static' }), rng: always });
        expect(r.player.status).toBe('paralysis');
    });

    test('Robustez: aguanta con la vida llena y no le afectan los KO directos', () => {
        expect(turn(move({ power: 500 }), null, { enemy: mon({ ability: 'sturdy' }) }).enemy.hp).toBe(1);
        const fissure = move({ name: 'fissure', power: null, accuracy: 30, category: 'ohko', type: 'ground' });
        expect(turn(fissure, null, { enemy: mon({ ability: 'sturdy' }), rng: () => 0.1 }).enemy.hp).toBe(100);
    });

    test('Insomnio no se duerme; Cuerpo Puro no deja bajar estadísticas', () => {
        const sleep = status('hypnosis', { ailment: 'sleep', type: 'psychic', accuracy: null });
        expect(turn(sleep, null, { enemy: mon({ ability: 'insomnia' }) }).enemy.status).toBeNull();
        const growl = status('growl', { statChanges: [{ stat: 'attack', change: -1 }], statTarget: 'target' });
        expect(turn(growl, null, { enemy: mon({ ability: 'clear-body' }) }).enemy.stages.attack).toBe(0);
    });

    test('Nado Rápido dobla la velocidad con lluvia', () => {
        const slow = mon({ name: 'goldeen', ability: 'swift-swim', stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 60 } });
        const r = resolveTurn({ player: slow, enemy: mon({ stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 100 } }),
            playerMove: move(), enemyMove: move(), rng: never, field: { weather: { type: 'rain', turns: 3 }, player: {}, enemy: {} } });
        expect(r.events.find((e) => e.type === 'move').side).toBe('player');
    });
});

describe('Sustituto y Transformación', () => {
    test('Sustituto: cuesta un cuarto de la vida y recibe los golpes hasta romperse', () => {
        const sub = status('substitute', { target: 'user' });
        const made = turn(sub, null);
        expect(made.player.hp).toBe(75);
        expect(made.player.volatile.substitute).toBe(25);
        const hit = resolveTurn({ player: made.player, enemy: mon(), playerMove: null, enemyMove: move({ power: 200 }), rng: never });
        expect(hit.player.hp).toBe(75);
        expect(hit.player.volatile.substitute).toBeUndefined();
        expect(hit.events).toContainEqual(expect.objectContaining({ type: 'substitute', phase: 'broken' }));
        // Los movimientos de estado no le afectan
        const poison = status('toxic', { ailment: 'poison' });
        expect(resolveTurn({ player: made.player, enemy: mon(), playerMove: null, enemyMove: poison, rng: never }).player.status).toBeNull();
    });

    test('Transformación copia estadísticas, tipos y movimientos (5 PP); al cambiar se deshace', () => {
        const flamethrower = move({ name: 'flamethrower', type: 'fire', damageClass: 'special', power: 90 });
        const ditto = fast({ name: 'ditto', moves: [status('transform')] });
        const enemy = mon({ name: 'charizard', types: ['fire', 'flying'], moves: [flamethrower], stats: { attack: 84, defense: 78, spAttack: 109, spDefense: 85, speed: 100 } });
        const r = turn(status('transform'), null, { player: ditto, enemy });
        expect(r.player.types).toEqual(['fire', 'flying']);
        expect(r.player.stats.spAttack).toBe(109);
        expect(r.player.moves).toEqual([expect.objectContaining({ name: 'flamethrower', pp: 5, ppLeft: 5 })]);
        const back = leaveBattle(r.player);
        expect(back.types).toEqual(['normal']);
        expect(back.moves[0].name).toBe('transform');
    });
});

describe('habilidades (auditoría 3.ª generación)', () => {
    const rain = () => ({ weather: { type: 'rain', turns: 3 }, player: {}, enemy: {} });
    const sand = () => ({ weather: { type: 'sandstorm', turns: 3 }, player: {}, enemy: {} });
    const ember = move({ name: 'ember', label: 'Ascuas', type: 'fire', damageClass: 'special' });
    const shock = move({ name: 'thunder-shock', label: 'Impactrueno', type: 'electric', damageClass: 'special' });
    const water = move({ name: 'water-gun', type: 'water', damageClass: 'special' });

    test('Caparazón y Armadura Batalla: nunca reciben críticos', () => {
        const crit = turn(move(), null, { rng: always, enemy: mon({ ability: 'shell-armor' }) });
        expect(crit.events.find((e) => e.type === 'move').critical).toBe(false);
        expect(turn(move(), null, { rng: always }).events.find((e) => e.type === 'move').critical).toBe(true);
    });

    test('Insonorizar: los movimientos de sonido no le afectan', () => {
        const growl = status('growl', { statChanges: [{ stat: 'attack', change: -1 }], target: 'all-opponents' });
        const r = turn(growl, null, { enemy: mon({ ability: 'soundproof' }) });
        expect(r.enemy.stages?.attack || 0).toBe(0);
    });

    test('Superguarda: solo le dañan los supereficaces', () => {
        const shedinja = () => mon({ name: 'shedinja', ability: 'wonder-guard', types: ['bug', 'ghost'], hp: 1, maxHp: 1 });
        expect(turn(move({ relations: { double: [], half: [], none: [] } }), null, { enemy: shedinja() }).enemy.hp).toBe(1);
        expect(turn(move({ ...ember, relations: { double: ['bug'], half: [], none: [] } }), null, { enemy: shedinja() }).enemy.hp).toBe(0);
    });

    test('Absorbe Fuego potencia sus ataques de fuego; Pararrayos absorbe la electricidad y sube el At. Esp.', () => {
        const fire = turn(ember, null, { enemy: mon({ ability: 'flash-fire' }) });
        expect(fire.enemy.hp).toBe(100);
        expect(fire.enemy.volatile.flashFire).toBe(true);
        const rod = turn(shock, null, { enemy: mon({ ability: 'lightning-rod' }) });
        expect(rod.enemy.hp).toBe(100);
        expect(rod.enemy.stages.spAttack).toBe(1);
    });

    test('Entusiasmo: más daño físico', () => {
        const mid = () => 0.5;
        expect(dmg(move(), { rng: mid, player: fast({ ability: 'hustle' }) })).toBeGreaterThan(dmg(move(), { rng: mid }));
    });

    test('Escama Especial: más defensa con un problema de estado', () => {
        const hit = (enemy) => turn(move(), null, { enemy }).events.find((e) => e.type === 'move').damage;
        expect(hit(mon({ ability: 'marvel-scale', status: 'burn' }))).toBeLessThan(hit(mon({ ability: 'marvel-scale' })));
    });

    test('Piel Tosca: daña a quien lo toca (1/8)', () => {
        const r = turn(move(), null, { enemy: mon({ ability: 'rough-skin' }) });
        expect(r.player.hp).toBe(100 - Math.floor(100 / 8));
        expect(types(r.events)).toContain('rough-skin');
        // Sin contacto, nada
        expect(turn(ember, null, { enemy: mon({ ability: 'rough-skin' }) }).player.hp).toBe(100);
    });

    test('Lodo Líquido: quien absorbe se hace daño', () => {
        const absorb = move({ name: 'absorb', type: 'grass', damageClass: 'special', drain: 50 });
        const r = turn(absorb, null, { player: fast({ hp: 80 }), enemy: mon({ ability: 'liquid-ooze' }) });
        expect(r.player.hp).toBeLessThan(80);
        expect(types(r.events)).toContain('ooze-damage');
    });

    test('Polvo Escudo: sin efectos secundarios', () => {
        const r = turn(move({ ...ember, ailment: 'burn', ailmentChance: 100 }), null, { rng: always, enemy: mon({ ability: 'shield-dust' }) });
        expect(r.enemy.status).toBeFalsy();
    });

    test('Despiste: no se enamora', () => {
        const attract = status('attract', { label: 'Atracción' });
        const r = turn(attract, null, { player: fast({ gender: 'male' }), enemy: mon({ gender: 'female', ability: 'oblivious' }) });
        expect(r.enemy.volatile.attract).toBeFalsy();
    });

    test('Sincronía: devuelve el estado a quien se lo causó', () => {
        const toxic = status('poison-powder', { ailment: 'poison', type: 'poison' });
        const r = turn(toxic, null, { enemy: mon({ ability: 'synchronize' }) });
        expect(r.enemy.status).toBe('poison');
        expect(r.player.status).toBe('poison');
    });

    test('Humedad: impide Autodestrucción', () => {
        const boom = move({ name: 'self-destruct', power: 200, selfKo: true });
        const r = turn(boom, null, { enemy: mon({ ability: 'damp' }) });
        expect(r.player.hp).toBe(100);
        expect(r.enemy.hp).toBe(100);
    });

    test('Ausente: actúa un turno sí y otro no', () => {
        const first = turn(move(), null, { player: fast({ ability: 'truant' }) });
        expect(first.enemy.hp).toBeLessThan(100);
        const second = turn(move(), null, { player: first.player, enemy: first.enemy });
        expect(second.events).toContainEqual(expect.objectContaining({ type: 'cant-move', reason: 'truant' }));
        expect(second.enemy.hp).toBe(first.enemy.hp);
    });

    test('Cura Lluvia y Velo Arena', () => {
        expect(turn(null, null, { player: fast({ ability: 'rain-dish', hp: 50 }), field: rain() }).player.hp).toBeGreaterThan(50);
        expect(turn(null, null, { player: fast({ ability: 'sand-veil' }), field: sand() }).player.hp).toBe(100);
        expect(turn(null, null, { player: fast(), field: sand() }).player.hp).toBeLessThan(100);
    });

    test('Aclimatación anula el clima: la lluvia no potencia el agua', () => {
        const wet = dmg(water, { field: rain() });
        const nine = dmg(water, { field: rain(), enemy: mon({ ability: 'cloud-nine' }) });
        expect(nine).toBeLessThan(wet);
    });

    test('Predicción: Castform cambia de tipo con el clima', () => {
        const r = turn(null, null, { player: fast({ name: 'castform', ability: 'forecast' }), field: rain() });
        expect(r.player.types).toEqual(['water']);
    });

    test('Cambio Color: toma el tipo del ataque recibido', () => {
        const r = turn(ember, null, { enemy: mon({ ability: 'color-change' }) });
        expect(r.enemy.types).toEqual(['fire']);
    });

    test('Calco: copia la habilidad del rival al salir', () => {
        const r = turn(null, null, { player: fast({ ability: 'trace' }), enemy: mon({ ability: 'intimidate' }) });
        expect(r.events).toContainEqual(expect.objectContaining({ type: 'ability', traced: 'intimidate' }));
        expect(r.enemy.stages.attack).toBe(-1);
    });

    test('Cura Natural: se cura al retirarse', () => {
        expect(leaveBattle(mon({ ability: 'natural-cure', status: 'poison' })).status).toBeNull();
    });
});

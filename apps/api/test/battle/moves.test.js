import { describe, test, expect } from '@jest/globals';
import { resolveTurn, calcDamage, pickPlayerMove, emptyField } from '../../src/battle/engine.js';

/** Efectos de los movimientos que van más allá del daño (engine.js). */

const always = () => 0; // acierta, sin crítico, aplica todos los efectos con probabilidad
const seq = (...values) => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };
const never = () => 0.999; // nunca aplica los efectos con probabilidad

const move = (overrides = {}) => ({
    name: 'tackle', label: 'Placaje', power: 40, accuracy: 100, priority: 0, pp: 35, ppLeft: 35,
    type: 'normal', damageClass: 'physical', target: 'selected-pokemon',
    relations: { double: [], half: [], none: ['ghost'] },
    ...overrides,
});
const status = (name, overrides = {}) => move({ name, label: name, power: 0, damageClass: 'status', ...overrides });
const mon = (overrides = {}) => ({
    id: 'x', name: 'rattata', level: 20, hp: 100, maxHp: 100, types: ['normal'],
    stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 50 },
    moves: [move()], volatile: {},
    ...overrides,
});
const fast = (o = {}) => mon({ name: 'jolteon', stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 200 }, ...o });
const turn = (playerMove, enemyMove, { player = fast(), enemy = mon(), rng = always, field = null, allowFlee = false } = {}) =>
    resolveTurn({ player, enemy, playerMove, enemyMove, rng, field, allowFlee });
const types = (events) => events.map((e) => e.type);

describe('Drenadoras', () => {
    const leechSeed = status('leech-seed', { ailment: 'leech-seed', accuracy: 90 });
    test('cada turno quita 1/8 al rival y cura lo mismo a quien la usó', () => {
        const r = turn(leechSeed, null, { player: fast({ hp: 50 }) });
        expect(r.enemy.volatile.leechSeed).toBe(true);
        expect(r.enemy.hp).toBe(100 - 12);
        expect(r.player.hp).toBe(50 + 12);
        expect(r.events.find((e) => e.type === 'heal')).toMatchObject({ side: 'player', reason: 'leech-seed' });
        // sigue al turno siguiente sin volver a usarla
        const r2 = turn(null, null, { player: r.player, enemy: r.enemy });
        expect(r2.enemy.hp).toBe(100 - 24);
    });
    test('no afecta a los planta', () => {
        const r = turn(leechSeed, null, { enemy: mon({ types: ['grass'] }) });
        expect(r.enemy.volatile.leechSeed).toBeUndefined();
        expect(r.events.find((e) => e.type === 'move').noEffect).toBe(true);
    });
});

describe('confusión y atrapar', () => {
    test('Supersónico confunde; confundido puede golpearse a sí mismo', () => {
        const r = turn(status('supersonic', { ailment: 'confusion', accuracy: 55 }), null, { rng: () => 0.2 });
        expect(r.enemy.volatile.confusion).toBeGreaterThan(0);
        const enemy = { ...r.enemy, volatile: { confusion: 3 } };
        const r2 = turn(null, move(), { enemy, rng: () => 0.1 });
        expect(types(r2.events)).toContain('confusion-hurt');
        expect(types(r2.events)).not.toContain('move');
    });
    test('la confusión dura al menos un turno de verdad y se avisa en cada intento', () => {
        // Con el número más bajo (rng 0), sigue confuso en su siguiente intento: se avisa y puede herirse
        const r = turn(status('supersonic', { ailment: 'confusion' }), null, { rng: () => 0 });
        expect(r.enemy.volatile.confusion).toBe(2);
        const r2 = turn(null, move(), { enemy: r.enemy, rng: () => 0.9 });
        expect(r2.events).toContainEqual(expect.objectContaining({ type: 'volatile', effect: 'confusion', tick: true, side: 'enemy' }));
        expect(types(r2.events)).toContain('move');
        // Y al siguiente se le pasa (y ataca con normalidad)
        const r3 = turn(null, move(), { enemy: r2.enemy, rng: () => 0.9 });
        expect(r3.events).toContainEqual(expect.objectContaining({ type: 'volatile', effect: 'confusion', end: true }));
        expect(r3.enemy.volatile.confusion).toBeUndefined();
    });
    test('Atadura hace daño y atrapa unos turnos con daño al final de cada uno', () => {
        const bind = move({ name: 'bind', label: 'Atadura', power: 15, accuracy: 85, ailment: 'trap', minTurns: 4, maxTurns: 5 });
        const r = turn(bind, null);
        expect(r.enemy.volatile.trap).toMatchObject({ move: 'Atadura' });
        expect(types(r.events)).toContain('trap-damage');
    });
});

describe('golpes múltiples, crítico y retroceso', () => {
    test('Doble patada golpea dos veces', () => {
        const r = turn(move({ name: 'double-kick', power: 30, minHits: 2, maxHits: 2 }), null);
        const ev = r.events.find((e) => e.type === 'move');
        expect(ev.hits).toBe(2);
        expect(ev.damage).toBe(100 - r.enemy.hp);
    });
    test('Mordisco puede hacer retroceder si se mueve primero', () => {
        const r = turn(move({ name: 'bite', power: 60, flinchChance: 30 }), move(), { rng: () => 0.1 });
        expect(r.events.find((e) => e.type === 'cant-move')).toMatchObject({ side: 'enemy', reason: 'flinch' });
    });
    test('crítico alto: Cuchillada con rng 0.1 es crítico (1/8), Placaje no (1/24)', () => {
        expect(calcDamage(fast(), mon(), move({ name: 'slash', critRate: 1 }), seq(0, 0.1, 0.5)).critical).toBe(true);
        expect(calcDamage(fast(), mon(), move(), seq(0, 0.1, 0.5)).critical).toBe(false);
    });
});

describe('daño fijo y KO directo', () => {
    test('Tiro vital hace tanto como el nivel; Furia dragón, 40', () => {
        expect(turn(move({ name: 'seismic-toss', power: null, type: 'fighting' }), null, { enemy: mon({ types: ['water'] }) }).enemy.hp).toBe(80);
        expect(turn(move({ name: 'dragon-rage', power: null, type: 'dragon' }), null).enemy.hp).toBe(60);
    });
    test('Fisura debilita de golpe si acierta y falla contra rivales de más nivel', () => {
        const fissure = move({ name: 'fissure', power: null, accuracy: 30, category: 'ohko', type: 'ground' });
        expect(turn(fissure, null, { rng: () => 0.1 }).enemy.hp).toBe(0);
        expect(turn(fissure, null, { rng: () => 0.1, enemy: mon({ level: 50 }) }).enemy.hp).toBe(100);
    });
});

describe('carga, recarga y protección', () => {
    test('Vuelo: primer turno sube (invulnerable), segundo ataca sin elegir', () => {
        const fly = move({ name: 'fly', power: 90, type: 'flying', accuracy: 95 });
        const player = fast({ moves: [fly] });
        const r1 = turn(fly, move(), { player });
        expect(r1.events.find((e) => e.type === 'charge')).toMatchObject({ side: 'player', move: 'fly' });
        expect(r1.events.find((e) => e.type === 'move' && e.side === 'enemy').missed).toBe(true);
        expect(pickPlayerMove(r1.player, 3).name).toBe('fly'); // cualquier índice: sigue con Vuelo
        const r2 = turn(pickPlayerMove(r1.player, 0), null, { player: r1.player, enemy: r1.enemy });
        expect(r2.events.find((e) => e.type === 'move' && e.side === 'player').damage).toBeGreaterThan(0);
        expect(r2.player.moves[0].ppLeft).toBe(34); // los PP se gastan una vez
    });
    test('Hiperrayo obliga a descansar el turno siguiente', () => {
        const r1 = turn(move({ name: 'hyper-beam', power: 150, type: 'normal' }), null, { enemy: mon({ hp: 300, maxHp: 300 }) });
        expect(r1.player.volatile.recharge).toBe(true);
        const r2 = turn(move(), null, { player: r1.player, enemy: r1.enemy });
        expect(r2.events.find((e) => e.type === 'cant-move')).toMatchObject({ side: 'player', reason: 'recharge' });
    });
    test('Protección bloquea el ataque de ese turno', () => {
        const r = turn(status('protect', { priority: 4, target: 'user', accuracy: null }), move());
        expect(types(r.events)).toEqual(expect.arrayContaining(['protect', 'protected']));
        expect(r.player.hp).toBe(100);
    });
});

describe('clima, pantallas y otros', () => {
    test('Danza lluvia potencia el agua 5 turnos y luego se acaba', () => {
        const water = move({ name: 'water-gun', type: 'water', damageClass: 'special' });
        const r = turn(status('rain-dance', { target: 'entire-field', accuracy: null }), null);
        expect(r.field.weather).toEqual({ type: 'rain', turns: 4 });
        const wet = calcDamage(fast(), mon(), water, () => 0.5, r.field);
        const dry = calcDamage(fast(), mon(), water, () => 0.5, emptyField());
        expect(wet.damage).toBeGreaterThan(dry.damage);
        let field = r.field;
        for (let i = 0; i < 4; i++) field = turn(null, null, { field }).field;
        expect(field.weather).toBeNull();
    });
    test('Tormenta de arena daña a quien no es roca, tierra o acero', () => {
        const r = turn(status('sandstorm', { target: 'entire-field', accuracy: null }), null, { player: fast({ types: ['rock'] }) });
        expect(r.enemy.hp).toBeLessThan(100);
        expect(r.player.hp).toBe(100);
    });
    test('Reflejo reduce a la mitad el daño físico', () => {
        const field = { weather: null, player: {}, enemy: { reflect: 3 } };
        const withReflect = calcDamage(fast(), mon(), move({ power: 80 }), () => 0.5, field, 'enemy');
        const without = calcDamage(fast(), mon(), move({ power: 80 }), () => 0.5, emptyField(), 'enemy');
        expect(withReflect.damage).toBeLessThan(without.damage * 0.6);
    });
    test('Velo sagrado evita los estados', () => {
        const field = { weather: null, player: {}, enemy: { safeguard: 3 } };
        const r = turn(status('thunder-wave', { ailment: 'paralysis', type: 'electric', relations: { double: [], half: [], none: ['ground'] } }), null, { field });
        expect(r.enemy.status).toBeNull();
        expect(types(r.events)).toContain('blocked');
    });
    test('Descanso cura del todo y duerme dos turnos', () => {
        const r = turn(status('rest', { target: 'user', accuracy: null }), null, { player: fast({ hp: 10, status: 'poison' }) });
        expect(r.player).toMatchObject({ hp: 100, status: 'sleep', sleepTurns: 2 });
    });
    test('Bostezo duerme al final del turno siguiente', () => {
        const r1 = turn(status('yawn', { ailment: 'yawn', accuracy: null }), null);
        expect(r1.enemy.status).toBeNull();
        const r2 = turn(null, null, { player: r1.player, enemy: r1.enemy });
        expect(r2.enemy.status).toBe('sleep');
    });
    test('Teletransporte solo saca del combate contra salvajes', () => {
        const teleport = status('teleport', { target: 'user', accuracy: null });
        expect(turn(teleport, move(), { allowFlee: true }).fled).toBe('player');
        const trainer = turn(teleport, move());
        expect(trainer.fled).toBeNull();
        expect(trainer.events.find((e) => e.type === 'move' && e.side === 'player').noEffect).toBe(true);
    });
    test('Salpicadura no hace nada (pero lo dice)', () => {
        expect(types(turn(status('splash', { target: 'user', accuracy: null }), null).events)).toContain('splash');
    });
});

describe('potencia variable', () => {
    const variable = (name, o = {}) => move({ name, power: null, ...o });
    const damageOf = (m, opts) => 100 - turn(m, null, opts).enemy.hp;

    test('Patada baja hace más daño cuanto más pesa el rival', () => {
        const kick = variable('low-kick', { type: 'fighting' });
        const light = damageOf(kick, { enemy: mon({ weight: 40 }) }); // 4 kg
        const heavy = damageOf(kick, { enemy: mon({ weight: 2100 }) }); // 210 kg
        expect(light).toBeGreaterThan(0);
        expect(heavy).toBeGreaterThan(light * 3);
    });

    test('sin peso conocido, Patada baja usa 60 y no deja de hacer daño', () => {
        expect(damageOf(variable('low-kick', { type: 'fighting' }), { enemy: mon() })).toBeGreaterThan(0);
    });

    test('Azote pega más con poca vida', () => {
        const flail = variable('flail');
        const full = damageOf(flail, { player: fast({ hp: 100 }) });
        const low = damageOf(flail, { player: fast({ hp: 2 }) });
        expect(low).toBeGreaterThan(full * 5);
    });

    test('Erupción pega menos con poca vida', () => {
        const eruption = variable('eruption', { type: 'fire', damageClass: 'special' });
        expect(damageOf(eruption, { player: fast({ hp: 100 }) })).toBeGreaterThan(damageOf(eruption, { player: fast({ hp: 20 }) }));
    });

    test('Magnitud dice qué magnitud ha salido', () => {
        const events = turn(variable('magnitude', { type: 'ground' }), null, { rng: seq(0, 0, 0, 0.5, 0.99) }).events;
        const ev = events.find((e) => e.type === 'move');
        expect(ev.damage).toBeGreaterThan(0);
        expect(ev.magnitude).toBeGreaterThanOrEqual(4);
    });

    test('un movimiento de daño desconocido sin potencia hace daño igualmente', () => {
        expect(damageOf(variable('natural-gift'))).toBeGreaterThan(0);
    });

    test('Contraataque sigue sin hacer daño por potencia', () => {
        expect(damageOf(variable('counter', { type: 'fighting', priority: -5 }))).toBe(0);
    });
});

describe('movimientos que usan otros', () => {
    test('Mov. espejo usa el último movimiento del rival', () => {
        const ember = move({ name: 'ember', label: 'Ascuas', power: 40, type: 'fire', damageClass: 'special' });
        // El rival (más lento) usó Ascuas el turno anterior
        const enemy = mon({ moves: [ember], volatile: { lastMove: 'ember' } });
        const r = turn(status('mirror-move', { label: 'Mov. espejo', type: 'flying' }), null, { enemy });
        expect(r.events.find((e) => e.type === 'calls')?.called).toBe('Ascuas');
        expect(r.enemy.hp).toBeLessThan(100);
    });

    test('Mov. espejo falla si el rival aún no ha hecho nada', () => {
        const r = turn(status('mirror-move', { type: 'flying' }), null);
        expect(r.events.find((e) => e.type === 'move').noEffect).toBe(true);
    });

    test('Metrónomo usa un movimiento de la lista y no gasta sus PP', () => {
        const pool = [move({ name: 'ember', label: 'Ascuas', type: 'fire', damageClass: 'special' })];
        const metronome = status('metronome', { label: 'Metrónomo', ppLeft: 10 });
        const r = resolveTurn({ player: fast({ moves: [metronome] }), enemy: mon(), playerMove: metronome, enemyMove: null, rng: always, metronomePool: pool });
        expect(r.events.find((e) => e.type === 'calls')?.called).toBe('Ascuas');
        expect(r.enemy.hp).toBeLessThan(100);
        expect(r.player.moves[0].ppLeft).toBe(9);
    });

    test('Mimético copia el último movimiento del rival y después lo usa', () => {
        const ember = move({ name: 'ember', label: 'Ascuas', power: 40, type: 'fire', damageClass: 'special' });
        const mimicMove = status('mimic', { label: 'Mimético' });
        const enemy = mon({ moves: [ember], volatile: { lastMove: 'ember' } });
        const first = turn(mimicMove, null, { enemy });
        expect(first.player.volatile.mimic.name).toBe('ember');
        expect(first.enemy.hp).toBe(100);
        const second = turn(mimicMove, null, { player: first.player, enemy: first.enemy });
        expect(second.enemy.hp).toBeLessThan(100);
    });

    test('Conversión cambia el tipo al de otro de sus movimientos', () => {
        const conversion = status('conversion');
        const player = fast({ moves: [conversion, move({ name: 'ember', type: 'fire' })] });
        const r = turn(conversion, null, { player });
        expect(r.player.types).toEqual(['fire']);
        expect(r.player.volatile.typeOverride).toEqual(['fire']);
    });

    test('Venganza aguanta dos turnos y devuelve el doble del daño', () => {
        const bide = move({ name: 'bide', power: null, accuracy: null, priority: 1 });
        const tackle = move();
        let player = mon({ name: 'chansey', moves: [bide], hp: 200, maxHp: 200 });
        let enemy = mon({ moves: [tackle], hp: 300, maxHp: 300 });
        let taken = 0;
        for (let i = 0; i < 3; i++) {
            const before = player.hp;
            const r = resolveTurn({ player, enemy, playerMove: bide, enemyMove: tackle, rng: always });
            if (i < 2) taken += before - r.player.hp;
            player = r.player; enemy = r.enemy;
        }
        expect(taken).toBeGreaterThan(0);
        expect(300 - enemy.hp).toBe(taken * 2);
    });
});

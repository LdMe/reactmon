import { describe, test, expect } from '@jest/globals';
import {
    calcDamage, effectiveness, goesFirst, resolveTurn, chooseEnemyMove, pickPlayerMove, STRUGGLE,
} from '../../src/battle/engine.js';

/** rng que devuelve los valores dados en orden (y después el último). */
const seq = (...values) => {
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)];
};
// Sin fallo (0 < precisión), sin crítico (0.5 > 1/24), aleatorio máximo (factor 1)
const NEUTRAL = () => seq(0, 0.5, 1 - 1e-9);

const move = (overrides = {}) => ({
    name: 'tackle', power: 40, accuracy: 100, priority: 0, pp: 35, ppLeft: 35,
    type: 'normal', damageClass: 'physical',
    relations: { double: [], half: ['rock', 'steel'], none: ['ghost'] },
    ...overrides,
});
const ember = move({ name: 'ember', type: 'fire', damageClass: 'special', relations: { double: ['grass', 'bug'], half: ['water', 'fire'], none: [] } });

const mon = (overrides = {}) => ({
    id: 'x', name: 'rattata', level: 10, hp: 100, maxHp: 100, types: ['normal'],
    stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 50 },
    moves: [move()],
    ...overrides,
});

describe('effectiveness', () => {
    test('doble, mitad, inmune y combinaciones', () => {
        expect(effectiveness(ember, ['grass'])).toBe(2);
        expect(effectiveness(ember, ['grass', 'bug'])).toBe(4);
        expect(effectiveness(ember, ['water'])).toBe(0.5);
        expect(effectiveness(ember, ['grass', 'water'])).toBe(1);
        expect(effectiveness(move(), ['ghost'])).toBe(0);
    });
});

describe('calcDamage', () => {
    test('fórmula base sin modificadores', () => {
        // ((2*10/5+2) * 40 * 50/50) / 50 + 2 = 6*40/50 + 2 = 6.8 -> 7
        const r = calcDamage(mon({ types: ['water'] }), mon(), move(), NEUTRAL());
        expect(r.damage).toBe(7);
        expect(r.stab).toBe(false);
    });

    test('STAB x1.5', () => {
        const r = calcDamage(mon({ types: ['normal'] }), mon(), move(), NEUTRAL());
        expect(r.stab).toBe(true);
        expect(r.damage).toBe(Math.round(6.8 * 1.5));
    });

    test('ataque especial usa spAttack / spDefense', () => {
        const attacker = mon({ types: ['water'], stats: { attack: 10, defense: 50, spAttack: 100, spDefense: 50, speed: 50 } });
        const defender = mon({ stats: { attack: 50, defense: 999, spAttack: 50, spDefense: 50, speed: 50 } });
        const r = calcDamage(attacker, defender, ember, NEUTRAL());
        // 6*40*100/50/50 + 2 = 11.6 -> 12
        expect(r.damage).toBe(12);
    });

    test('super eficaz e inmunidad', () => {
        const grass = mon({ types: ['grass'] });
        expect(calcDamage(mon({ types: ['water'] }), grass, ember, NEUTRAL()).effectiveness).toBe(2);
        const ghost = mon({ types: ['ghost'] });
        const r = calcDamage(mon({ types: ['water'] }), ghost, move(), NEUTRAL());
        expect(r.damage).toBe(0);
        expect(r.effectiveness).toBe(0);
    });

    test('fallo por precisión', () => {
        const r = calcDamage(mon(), mon(), move({ accuracy: 50 }), seq(0.6));
        expect(r.missed).toBe(true);
        expect(r.damage).toBe(0);
    });

    test('precisión null no falla nunca', () => {
        const r = calcDamage(mon(), mon(), move({ accuracy: null }), seq(0.5, 1 - 1e-9));
        expect(r.missed).toBe(false);
    });

    test('crítico x1.5', () => {
        const normal = calcDamage(mon({ types: ['water'] }), mon(), move(), seq(0, 0.5, 1 - 1e-9)).damage;
        const crit = calcDamage(mon({ types: ['water'] }), mon(), move(), seq(0, 0, 1 - 1e-9));
        expect(crit.critical).toBe(true);
        expect(crit.damage).toBe(Math.round(6.8 * 1.5));
        expect(normal).toBe(7);
    });

    test('movimientos de estado no hacen daño', () => {
        const r = calcDamage(mon(), mon(), move({ power: 0, damageClass: 'status' }), NEUTRAL());
        expect(r.damage).toBe(0);
    });

    test('un golpe eficaz hace como mínimo 1', () => {
        const weak = mon({ level: 1, stats: { attack: 1, defense: 50, spAttack: 1, spDefense: 50, speed: 1 } });
        const r = calcDamage(weak, mon({ types: ['rock'] }), move({ power: 10 }), seq(0, 0.5, 0));
        expect(r.damage).toBeGreaterThanOrEqual(1);
    });
});

describe('orden de turno', () => {
    test('prioridad antes que velocidad', () => {
        const slow = mon({ stats: { ...mon().stats, speed: 1 } });
        const fast = mon({ stats: { ...mon().stats, speed: 200 } });
        expect(goesFirst(slow, move({ priority: 1 }), fast, move(), seq(0.9))).toBe(true);
        expect(goesFirst(slow, move(), fast, move(), seq(0.1))).toBe(false);
    });

    test('empate de velocidad a suertes', () => {
        expect(goesFirst(mon(), move(), mon(), move(), seq(0.1))).toBe(true);
        expect(goesFirst(mon(), move(), mon(), move(), seq(0.9))).toBe(false);
    });
});

describe('resolveTurn', () => {
    test('el más rápido ataca primero y si debilita el otro no ataca', () => {
        const player = mon({ name: 'pikachu', stats: { ...mon().stats, speed: 100, attack: 500 } });
        const enemy = mon({ name: 'rattata', hp: 5 });
        const { events, enemy: e, player: p } = resolveTurn({
            player, enemy, playerMove: player.moves[0], enemyMove: enemy.moves[0], rng: () => 0.3,
        });
        expect(events.map((ev) => ev.type)).toEqual(['move', 'faint']);
        expect(events[0].side).toBe('player');
        expect(events[1]).toMatchObject({ side: 'enemy', pokemon: 'rattata' });
        expect(e.hp).toBe(0);
        expect(p.hp).toBe(100);
    });

    test('gasta PP y no modifica los objetos de entrada', () => {
        const player = mon();
        const enemy = mon();
        const r = resolveTurn({ player, enemy, playerMove: player.moves[0], enemyMove: enemy.moves[0], rng: () => 0.3 });
        expect(r.player.moves[0].ppLeft).toBe(34);
        expect(r.enemy.moves[0].ppLeft).toBe(34);
        expect(player.moves[0].ppLeft).toBe(35);
        expect(player.hp).toBe(100);
    });

    test('sin movimiento del jugador (cambio) solo ataca el rival', () => {
        const r = resolveTurn({ player: mon(), enemy: mon(), playerMove: null, enemyMove: move(), rng: () => 0.3 });
        expect(r.events).toHaveLength(1);
        expect(r.events[0].side).toBe('enemy');
    });
});

describe('elección de movimientos', () => {
    test('sin PP: Forcejeo', () => {
        const tired = mon({ moves: [move({ ppLeft: 0 })] });
        expect(pickPlayerMove(tired, 0)).toBe(STRUGGLE);
        expect(chooseEnemyMove(tired, mon(), () => 0.5)).toBe(STRUGGLE);
    });

    test('no se puede usar un movimiento sin PP si quedan otros', () => {
        const p = mon({ moves: [move({ ppLeft: 0 }), move({ name: 'quick-attack' })] });
        expect(() => pickPlayerMove(p, 0)).toThrow('PP');
        expect(pickPlayerMove(p, 1).name).toBe('quick-attack');
        expect(() => pickPlayerMove(p, 7)).toThrow();
    });

    test('entrenador elige el más dañino (casi siempre)', () => {
        const trainer = mon({ types: ['fire'], moves: [move(), ember] });
        expect(chooseEnemyMove(trainer, mon({ types: ['grass'], hp: 999, maxHp: 999 }), seq(0.5), { smart: true }).name).toBe('ember');
    });
});

// ---------------------------------------------------------------------------
// Fase 5: estados alterados y cambios de estadísticas
// ---------------------------------------------------------------------------
import { stageMultiplier, effectiveStat, applyStatus } from '../../src/battle/engine.js';

const growl = move({ name: 'growl', power: 0, damageClass: 'status', target: 'all-opponents',
    statChanges: [{ stat: 'attack', change: -1 }], statTarget: 'target' });
const swordsDance = move({ name: 'swords-dance', power: 0, damageClass: 'status', target: 'user',
    statChanges: [{ stat: 'attack', change: 2 }], statTarget: 'user' });
const thunderWave = move({ name: 'thunder-wave', power: 0, damageClass: 'status', type: 'electric',
    ailment: 'paralysis', ailmentChance: 0 });
const poisonPowder = move({ name: 'poison-powder', power: 0, damageClass: 'status', type: 'poison',
    ailment: 'poison', ailmentChance: 0 });
const hypnosis = move({ name: 'hypnosis', power: 0, damageClass: 'status', ailment: 'sleep', ailmentChance: 0 });
const turn = (player, enemy, playerMove, enemyMove = null, rng = () => 0.5) =>
    resolveTurn({ player, enemy, playerMove, enemyMove, rng });

describe('etapas de estadísticas', () => {
    test('multiplicadores', () => {
        expect(stageMultiplier(0)).toBe(1);
        expect(stageMultiplier(2)).toBe(2);
        expect(stageMultiplier(-1)).toBeCloseTo(2 / 3);
        expect(stageMultiplier(6)).toBe(4);
    });

    test('Gruñido baja el ataque del rival y su daño', () => {
        const r = turn(mon({ moves: [growl] }), mon(), growl);
        expect(r.events).toContainEqual(expect.objectContaining({ type: 'stat', side: 'enemy', stat: 'attack', change: -1 }));
        expect(r.enemy.stages.attack).toBe(-1);
        expect(r.events.find((e) => e.type === 'move').noEffect).toBeFalsy();
        const normal = calcDamage(mon({ types: ['water'] }), mon(), move(), NEUTRAL()).damage;
        const weakened = calcDamage(mon({ types: ['water'], stages: { attack: -1 } }), mon(), move(), NEUTRAL()).damage;
        expect(weakened).toBeLessThan(normal);
    });

    test('Danza Espada sube el ataque propio; con +6 ya no tiene efecto', () => {
        const r = turn(mon({ moves: [swordsDance] }), mon(), swordsDance);
        expect(r.player.stages.attack).toBe(2);
        const maxed = turn(mon({ stages: { attack: 6 }, moves: [swordsDance] }), mon(), swordsDance);
        expect(maxed.events).toContainEqual(expect.objectContaining({ type: 'stat', change: 0 }));
        expect(maxed.events.find((e) => e.type === 'move').noEffect).toBe(true);
    });
});

describe('estados alterados', () => {
    test('parálisis: velocidad a la mitad y a veces no se mueve', () => {
        const r = turn(mon(), mon(), thunderWave);
        expect(r.enemy.status).toBe('paralysis');
        expect(effectiveStat(r.enemy, 'speed')).toBe(25);
        const blocked = turn(mon(), mon({ status: 'paralysis' }), null, move(), seq(0.1));
        expect(blocked.events[0]).toMatchObject({ type: 'cant-move', side: 'enemy', reason: 'paralysis' });
    });

    test('inmunidades por tipo y no se acumulan estados', () => {
        expect(turn(mon(), mon({ types: ['electric'] }), thunderWave).enemy.status).toBeNull();
        expect(turn(mon(), mon({ types: ['steel'] }), poisonPowder).enemy.status).toBeNull();
        expect(turn(mon(), mon({ status: 'burn' }), thunderWave).enemy.status).toBe('burn');
    });

    test('veneno y quemadura quitan vida al final del turno', () => {
        const poisoned = turn(mon(), mon({ status: 'poison' }), null);
        expect(poisoned.events.at(-1)).toMatchObject({ type: 'residual', side: 'enemy', damage: 12, hp: 88 });
        const burned = turn(mon(), mon({ status: 'burn' }), null);
        expect(burned.events.at(-1)).toMatchObject({ type: 'residual', damage: 6 });
    });

    test('la quemadura reduce a la mitad el daño físico', () => {
        const normal = calcDamage(mon({ types: ['water'], stats: { ...mon().stats, attack: 200 } }), mon(), move(), NEUTRAL()).damage;
        const burned = calcDamage(mon({ types: ['water'], status: 'burn', stats: { ...mon().stats, attack: 200 } }), mon(), move(), NEUTRAL()).damage;
        expect(burned).toBeLessThan(normal);
    });

    test('sueño: 1-3 turnos sin moverse y después se despierta', () => {
        let enemy = turn(mon(), mon(), hypnosis, null, () => 0.99).enemy;
        expect(enemy).toMatchObject({ status: 'sleep', sleepTurns: 3 });
        for (let i = 0; i < 3; i++) {
            const r = turn(mon(), enemy, null, move());
            expect(r.events[0]).toMatchObject({ type: 'cant-move', reason: 'sleep' });
            enemy = r.enemy;
        }
        const awake = turn(mon(), enemy, null, move());
        expect(awake.events.map((e) => e.type)).toEqual(['wake', 'move']);
        expect(awake.enemy.status).toBeNull();
    });

    test('efecto secundario de un ataque: solo con su probabilidad', () => {
        const flame = move({ name: 'ember', type: 'fire', damageClass: 'special', ailment: 'burn', ailmentChance: 10 });
        expect(turn(mon(), mon(), flame, null, () => 0.5).enemy.status).toBeNull();
        expect(turn(mon(), mon(), flame, null, () => 0.05).enemy.status).toBe('burn');
    });

    test('drenaje y retroceso', () => {
        const absorb = move({ name: 'absorb', power: 40, drain: 50 });
        const r = turn(mon({ types: ['water'], hp: 50 }), mon(), absorb);
        const heal = r.events.find((e) => e.type === 'heal');
        expect(heal.side).toBe('player');
        expect(r.player.hp).toBe(50 + heal.amount);
        const takeDown = move({ name: 'take-down', power: 90, drain: -25 });
        const r2 = turn(mon(), mon(), takeDown);
        expect(r2.events).toContainEqual(expect.objectContaining({ type: 'recoil', side: 'player' }));
        expect(r2.player.hp).toBeLessThan(100);
    });

    test('applyStatus no afecta a pokemon debilitados', () => {
        const events = [];
        expect(applyStatus(mon({ hp: 0 }), 'poison', 'enemy', () => 0.5, events)).toBe(false);
        expect(events).toHaveLength(0);
    });
});

import { evolutionWithItem } from '../../src/items.js';

describe('evolución con objetos', () => {
    const chain = (current, next) => ({ name: current, evolutions: [{ name: current, trigger: 'level-up' }, next] });
    test('piedras y cable de enlace', () => {
        expect(evolutionWithItem(chain('vulpix', { name: 'ninetales', trigger: 'use-item', item: { name: 'fire-stone' } }), 'fire-stone')).toBe('ninetales');
        expect(evolutionWithItem(chain('vulpix', { name: 'ninetales', trigger: 'use-item', item: { name: 'fire-stone' } }), 'water-stone')).toBeNull();
        expect(evolutionWithItem(chain('kadabra', { name: 'alakazam', trigger: 'trade' }), 'link-cable')).toBe('alakazam');
        expect(evolutionWithItem(chain('charmander', { name: 'charmeleon', trigger: 'level-up', level: 16 }), 'link-cable')).toBeNull();
        expect(evolutionWithItem({ name: 'tauros', evolutions: [] }, 'moon-stone')).toBeNull();
    });
});

import { evolve, formForLevel, getEvolutionChainData, evolutionWithItem as evolutionFor } from '../../src/controllers/pokemon/evolutionController.js';
import { ITEMS } from '../../src/items.js';

describe('evolución por nivel', () => {
    const charmander = [
        { name: 'charmander', level: 0, trigger: 'level-up' },
        { name: 'charmeleon', level: 16, trigger: 'level-up' },
        { name: 'charizard', level: 36, trigger: 'level-up' },
    ];
    const vulpix = [
        { name: 'vulpix', level: 0, trigger: 'level-up' },
        { name: 'ninetales', level: null, trigger: 'use-item', item: { name: 'fire-stone' } },
    ];
    test('avanza por nivel, también varias fases', () => {
        expect(evolve({ name: 'charmander', level: 10, evolutions: charmander })).toBe('charmander');
        expect(evolve({ name: 'charmander', level: 20, evolutions: charmander })).toBe('charmeleon');
        expect(evolve({ name: 'charmander', level: 40, evolutions: charmander })).toBe('charizard');
        expect(evolve({ name: 'charizard', level: 50, evolutions: charmander })).toBe('charizard');
    });
    test('nunca retrocede ni evoluciona sola por piedra', () => {
        expect(evolve({ name: 'ninetales', level: 20, evolutions: vulpix })).toBe('ninetales');
        expect(evolve({ name: 'vulpix', level: 60, evolutions: vulpix })).toBe('vulpix');
        expect(evolve({ name: 'tauros', level: 40, evolutions: [] })).toBe('tauros');
    });
});

describe('forma de un pokemon que aparece (salvaje o entrenador)', () => {
    const bulbasaur = [
        { name: 'bulbasaur', id: 1, level: 0, trigger: 'level-up' },
        { name: 'ivysaur', id: 2, level: 16, trigger: 'level-up' },
        { name: 'venusaur', id: 3, level: 32, trigger: 'level-up' },
    ];
    const vulpix = [
        { name: 'vulpix', id: 37, level: 0, trigger: 'level-up' },
        { name: 'ninetales', id: 38, level: null, trigger: 'use-item', item: { name: 'fire-stone' } },
    ];
    const pichu = [
        { name: 'pichu', id: 172, level: 0, trigger: 'level-up', isBaby: true },
        { name: 'pikachu', id: 25, level: null, trigger: 'level-up' }, // por amistad
        { name: 'raichu', id: 26, level: null, trigger: 'use-item' },
    ];
    const zubat = [
        { name: 'zubat', id: 41, level: 0, trigger: 'level-up' },
        { name: 'golbat', id: 42, level: 22, trigger: 'level-up' },
        { name: 'crobat', id: 169, level: null, trigger: 'level-up' }, // amistad (2ª generación)
    ];
    const at = (name, level, chain) => formForLevel({ name, level, evolutions: chain }, 151);

    test('con nivel bajo baja a la forma anterior (una o varias fases)', () => {
        expect(at('ivysaur', 4, bulbasaur)).toBe('bulbasaur');
        expect(at('venusaur', 20, bulbasaur)).toBe('ivysaur');
        expect(at('venusaur', 10, bulbasaur)).toBe('bulbasaur');
        expect(at('ivysaur', 16, bulbasaur)).toBe('ivysaur');
        expect(at('bulbasaur', 50, bulbasaur)).toBe('bulbasaur'); // subir lo hace evolve()
    });

    test('las formas de piedra, intercambio o amistad salen desde el nivel 35', () => {
        expect(at('ninetales', 20, vulpix)).toBe('vulpix');
        expect(at('ninetales', 35, vulpix)).toBe('ninetales');
        expect(at('raichu', 10, pichu)).toBe('pikachu');
    });

    test('no baja a bebés ni a especies fuera del juego (MAX_POKEMON)', () => {
        expect(at('pikachu', 3, pichu)).toBe('pikachu');
        expect(formForLevel({ name: 'pikachu', level: 3, evolutions: pichu.map((p) => ({ ...p, isBaby: false })) }, 151)).toBe('pikachu');
        expect(formForLevel({ name: 'crobat', level: 10, evolutions: zubat }, 251)).toBe('zubat');
        expect(at('tauros', 3, [])).toBe('tauros');
    });
});

describe('cadenas con ramas (PokeAPI)', () => {
    const sp = (name, id) => ({ name, url: `https://pokeapi.co/api/v2/pokemon-species/${id}/` });
    const node = (name, id, details, evolves_to = [], is_baby = false) => ({ species: sp(name, id), evolution_details: details, evolves_to, is_baby });
    const eevee = {
        chain: node('eevee', 133, [], [
            node('vaporeon', 134, [{ trigger: { name: 'use-item' }, item: { name: 'water-stone' } }]),
            node('espeon', 196, [{ trigger: { name: 'level-up' }, min_happiness: 160, time_of_day: 'day' }]),
            node('umbreon', 197, [{ trigger: { name: 'level-up' }, min_happiness: 160, time_of_day: 'night' }]),
            node('leafeon', 470, [{ trigger: { name: 'level-up' }, location: { name: 'eterna-forest' } }]),
        ]),
    };
    const poliwag = {
        chain: node('poliwag', 60, [], [node('poliwhirl', 61, [{ trigger: { name: 'level-up' }, min_level: 25 }], [
            node('poliwrath', 62, [{ trigger: { name: 'use-item' }, item: { name: 'water-stone' } }]),
            node('politoed', 186, [{ trigger: { name: 'trade' }, held_item: { name: 'kings-rock' } }]),
        ])]),
    };
    const pichu = {
        chain: node('pichu', 172, [], [node('pikachu', 25, [{ trigger: { name: 'level-up' }, min_happiness: 220 }], [
            node('raichu', 26, [{ trigger: { name: 'use-item' }, item: { name: 'thunder-stone' } }]),
        ])], true),
    };
    const noon = new Date('2026-06-01T12:00:00+02:00');
    const midnight = new Date('2026-06-01T23:30:00+02:00');

    test('las ramas cuelgan de la misma fase y se quitan las especies fuera del juego', () => {
        const chain = getEvolutionChainData(eevee, 386);
        expect(chain.map((s) => s.name)).toEqual(['eevee', 'vaporeon', 'espeon', 'umbreon']);
        expect(chain.slice(1).every((s) => s.from === 'eevee')).toBe(true);
        expect(chain.find((s) => s.name === 'espeon')).toMatchObject({ trigger: 'friendship', timeOfDay: 'day' });
        // Con solo la 1ª generación, Pikachu empieza la cadena (sin Pichu)
        const kanto = getEvolutionChainData(pichu, 151);
        expect(kanto.map((s) => [s.name, s.from])).toEqual([['pikachu', null], ['raichu', 'pikachu']]);
    });

    test('objetos: piedras, intercambio con objeto y amistad según la hora', () => {
        const eeveeChain = getEvolutionChainData(eevee, 386);
        const withItem = (name, key, now, chain = eeveeChain) => evolutionFor({ name, evolutions: chain }, key, ITEMS[key], { now });
        expect(withItem('eevee', 'water-stone', noon)).toBe('vaporeon');
        expect(withItem('eevee', 'soothe-bell', noon)).toBe('espeon');
        expect(withItem('eevee', 'soothe-bell', midnight)).toBe('umbreon');
        const poli = getEvolutionChainData(poliwag, 386);
        expect(withItem('poliwhirl', 'kings-rock', noon, poli)).toBe('politoed');
        expect(withItem('poliwhirl', 'water-stone', noon, poli)).toBe('poliwrath');
        expect(withItem('poliwhirl', 'link-cable', noon, poli)).toBeNull();
        expect(withItem('poliwag', 'kings-rock', noon, poli)).toBeNull();
    });

    test('por nivel sigue la rama de nivel; al aparecer baja por la rama correcta', () => {
        const poli = getEvolutionChainData(poliwag, 386);
        expect(evolve({ name: 'poliwag', level: 30, evolutions: poli })).toBe('poliwhirl');
        expect(formForLevel({ name: 'politoed', level: 20, evolutions: poli }, 386)).toBe('poliwag');
        expect(formForLevel({ name: 'politoed', level: 30, evolutions: poli }, 386)).toBe('poliwhirl');
        expect(formForLevel({ name: 'politoed', level: 40, evolutions: poli }, 386)).toBe('politoed');
    });
});

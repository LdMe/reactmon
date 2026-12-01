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
        expect(r.noEffect).toBe(true);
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

    test('entrenador elige el más dañino (70 %)', () => {
        const trainer = mon({ types: ['fire'], moves: [move(), ember] });
        expect(chooseEnemyMove(trainer, mon({ types: ['grass'] }), seq(0.1), { smart: true }).name).toBe('ember');
    });
});

import { describe, test, expect } from '@jest/globals';
import { toEngineMove, toCombatant, statAtLevel } from '../../src/battle/snapshot.js';

/** Paso de los datos de PokeAPI al motor (snapshot.js). */

const pokeapiMove = (name, { target = 'selected-pokemon', category, stats = [], ailment = 'none', damageClass = 'status', power = null } = {}) => ({
    name,
    power,
    pp: 30,
    accuracy: 100,
    damage_class: { name: damageClass },
    target: { name: target },
    type: { name: 'normal', damage_relations: {} },
    stat_changes: stats.map(([stat, change]) => ({ stat: { name: stat }, change })),
    meta: { category: { name: category }, ailment: { name: ailment }, ailment_chance: 0, stat_chance: 0 },
});

describe('a quién afectan los cambios de estadísticas', () => {
    // Así vienen de PokeAPI: Gruñido y Malicioso son 'net-good-stats' aunque bajan las del rival
    test.each([
        ['growl', { target: 'all-opponents', category: 'net-good-stats', stats: [['attack', -1]] }, 'target'],
        ['leer', { target: 'all-opponents', category: 'net-good-stats', stats: [['defense', -1]] }, 'target'],
        ['string-shot', { target: 'all-opponents', category: 'net-good-stats', stats: [['speed', -2]] }, 'target'],
        ['swords-dance', { target: 'user', category: 'net-good-stats', stats: [['attack', 2]] }, 'user'],
        ['ancient-power', { category: 'damage-raise', damageClass: 'special', power: 60, stats: [['attack', 1]] }, 'user'],
        ['acid', { category: 'damage-lower', damageClass: 'special', power: 40, stats: [['special-defense', -1]] }, 'target'],
    ])('%s', (name, data, expected) => {
        expect(toEngineMove(pokeapiMove(name, data)).statTarget).toBe(expected);
    });
});

describe('estadísticas', () => {
    test('crecen con el nivel, como en los juegos', () => {
        expect(statAtLevel({ base_stat: 100, multiplier: 1 }, 50)).toBe(105);
        expect(statAtLevel({ base_stat: 100, multiplier: 1.2 }, 50)).toBe(125);
        expect(statAtLevel({ base_stat: 50 }, 5)).toBe(10);
    });

    test('el combatiente lleva ataque, defensa, ataque y defensa especiales y velocidad a su nivel', () => {
        const stats = [45, 49, 49, 65, 65, 45].map((base_stat) => ({ base_stat, multiplier: 1 }));
        const low = toCombatant({ _id: 'a', name: 'bulbasaur', level: 5, hp: 20, maxHp: 20, types: [], stats, activeMoves: [] });
        const high = toCombatant({ _id: 'b', name: 'bulbasaur', level: 50, hp: 20, maxHp: 20, types: [], stats, activeMoves: [] });
        expect(low.stats).toEqual({ attack: 9, defense: 9, spAttack: 11, spDefense: 11, speed: 9 });
        expect(high.stats).toEqual({ attack: 54, defense: 54, spAttack: 70, spDefense: 70, speed: 50 });
    });
});

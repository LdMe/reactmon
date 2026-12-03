import { describe, test, expect } from '@jest/globals';
import { teamLevel, trainerLevels } from '../../src/battle/service.js';

/** Niveles de los entrenadores de zona: se adaptan al equipo sin depender de un solo pokemon. */

const team = (...levels) => levels.map((level) => ({ level }));
const middle = () => 0.5; // sin variación: justo el nivel de referencia

describe('Nivel del equipo', () => {
    test('es la media de los tres mejores, no el máximo', () => {
        expect(teamLevel(team(50, 20, 18, 5))).toBe(29);
        expect(teamLevel(team(12))).toBe(12);
        expect(teamLevel([])).toBe(1);
    });
});

describe('Niveles de un entrenador', () => {
    test('parejo: todos rondan el nivel del equipo', () => {
        const { levels } = trainerLevels(team(50, 20, 18), 3, { style: 'even', random: middle });
        expect(levels).toEqual([29, 29, 29]);
    });

    test('espejo: cada uno frente a uno de los tuyos, y el más fuerte sale el último', () => {
        const { levels } = trainerLevels(team(50, 20, 18), 4, { style: 'mirror', random: middle });
        expect(levels).toEqual([18, 18, 20, 50]);
    });

    test('mixto: a medio camino entre los dos', () => {
        const { levels } = trainerLevels(team(50, 20, 18), 3, { style: 'mixed', random: middle });
        expect(levels).toEqual([24, 25, 40]);
    });

    test('la variación queda dentro de su margen', () => {
        expect(trainerLevels(team(40), 1, { style: 'even', random: () => 0 }).levels).toEqual([34]);
        expect(trainerLevels(team(40), 1, { style: 'even', random: () => 0.9999 }).levels).toEqual([46]);
        expect(trainerLevels(team(40), 1, { style: 'mirror', random: () => 0 }).levels).toEqual([36]);
    });

    test('el rango de la zona manda', () => {
        const { levels } = trainerLevels(team(50, 20, 18), 4, { style: 'mirror', random: middle, range: { min: 20, max: 30 } });
        expect(levels).toEqual([20, 20, 20, 30]);
    });

    test('el estilo se elige al azar si no se pide uno', () => {
        expect(trainerLevels(team(10), 2, { random: () => 0 }).style).toBe('even');
        expect(trainerLevels(team(10), 2, { random: () => 0.5 }).style).toBe('mirror');
        expect(trainerLevels(team(10), 2, { random: () => 0.9 }).style).toBe('mixed');
    });
});

import { describe, test, expect, afterEach } from '@jest/globals';
import { api, createUser, login, userWithSession } from './helpers/factories.js';
import {
    GameEvent, PRESETS, seedPresetEvents, isActive, occurrences, midnightOf, eventSpawnOptions, eventMultiplier, clearEventCache, dayKeyOf,
} from '../src/events.js';

/** Eventos que se repiten: días de la semana y temporadas del año. */

const ALWAYS = { start: new Date('2020-01-01T00:00:00Z'), end: new Date('2100-01-01T00:00:00Z') };
const weekly = (days, o = {}) => ({ ...ALWAYS, name: 'x', recurrence: { kind: 'weekly', days }, ...o });
const yearly = (from, to, o = {}) => ({ ...ALWAYS, name: 'x', recurrence: { kind: 'yearly', from, to }, ...o });
// Domingo 6 de diciembre de 2026 a las 11:00 en Madrid
const SUNDAY = new Date('2026-12-06T11:00:00+01:00');

afterEach(() => clearEventCache());

describe('cuándo están activos', () => {
    test('semanales: el día entero en la hora del juego', () => {
        expect(isActive(weekly([0]), SUNDAY)).toBe(true);
        expect(isActive(weekly([1]), SUNDAY)).toBe(false);
        // Cuenta la hora de Madrid, no la UTC
        expect(isActive(weekly([0]), new Date('2026-12-06T23:30:00+01:00'))).toBe(true);
        expect(isActive(weekly([1]), new Date('2026-12-07T00:10:00+01:00'))).toBe(true);
    });

    test('temporadas: rango de días, también cruzando el año', () => {
        const xmas = yearly('12-20', '01-06');
        expect(isActive(xmas, new Date('2026-12-25T12:00:00+01:00'))).toBe(true);
        expect(isActive(xmas, new Date('2027-01-06T20:00:00+01:00'))).toBe(true);
        expect(isActive(xmas, new Date('2027-01-07T08:00:00+01:00'))).toBe(false);
        expect(isActive(yearly('10-25', '11-02'), SUNDAY)).toBe(false);
    });

    test('apagado o fuera de sus fechas de validez, no cuenta', () => {
        expect(isActive(weekly([0], { enabled: false }), SUNDAY)).toBe(false);
        expect(isActive(weekly([0], { end: new Date('2026-12-01T00:00:00Z') }), SUNDAY)).toBe(false);
    });

    test('próximas veces: los días seguidos se juntan', () => {
        const weekend = occurrences(weekly([6, 0]), SUNDAY, 7);
        expect(weekend).toHaveLength(2);
        // El de ahora empezó el sábado a medianoche (hora del juego)
        expect(weekend[0].start).toEqual(midnightOf('2026-12-05'));
        expect(weekend[0].end).toEqual(midnightOf('2026-12-07'));
        expect(weekend[1].start).toEqual(midnightOf('2026-12-12'));
        // Una temporada larga acaba cuando acaba, aunque sea después del horizonte
        const xmas = occurrences(yearly('12-20', '01-06'), new Date('2026-12-22T12:00:00+01:00'), 7);
        expect(xmas).toEqual([{ start: midnightOf('2026-12-20'), end: midnightOf('2027-01-07') }]);
    });

    test('la medianoche respeta el horario de verano', () => {
        expect(midnightOf('2026-12-06').toISOString()).toBe('2026-12-05T23:00:00.000Z');
        expect(midnightOf('2026-07-06').toISOString()).toBe('2026-07-05T22:00:00.000Z');
    });
});

describe('efectos', () => {
    test('multiplicadores y tipos que salen más, solo el día que toca', async () => {
        const today = new Date(`${dayKeyOf()}T12:00:00Z`).getUTCDay();
        await GameEvent.create(weekly([today], { multipliers: { money: 2 }, types: ['fire'], typeBoost: 3 }));
        await GameEvent.create(weekly([(today + 1) % 7], { multipliers: { money: 5 } }));
        expect(await eventMultiplier('money')).toBe(2);
        expect((await eventSpawnOptions('Ruta 1')).typeBoosts).toEqual({ fire: 3 });
    });
});

describe('eventos de serie y panel', () => {
    test('se crean una sola vez', async () => {
        expect(await seedPresetEvents()).toBe(PRESETS.length);
        expect(await seedPresetEvents()).toBe(0);
        expect(await GameEvent.countDocuments()).toBe(PRESETS.length);
    });

    test('el panel crea semanales y temporadas; los jugadores ven cada vez que toca', async () => {
        await createUser({ username: 'oak', role: 'admin' });
        const cookie = await login('oak');
        const post = (body) => api().post('/api/admin/events').set('Cookie', cookie).send(body);
        const today = new Date(`${dayKeyOf()}T12:00:00Z`).getUTCDay();
        expect((await post({ name: 'Hoy', recurrence: { kind: 'weekly', days: [today] }, types: ['ghost'] })).status).toBe(201);
        expect((await post({ name: 'Sin días', recurrence: { kind: 'weekly', days: [] } })).status).toBe(400);
        expect((await post({ name: 'Mal', recurrence: { kind: 'yearly', from: '13-01', to: '01-02' } })).status).toBe(400);
        expect((await post({ name: 'Mal tipo', recurrence: { kind: 'weekly', days: [1] }, types: ['agua'] })).status).toBe(400);
        expect((await post({ name: 'Apagado', enabled: false, recurrence: { kind: 'weekly', days: [0, 1, 2, 3, 4, 5, 6] } })).status).toBe(201);

        const { cookie: ash } = await userWithSession({ username: 'ash' });
        const events = (await api().get('/api/game/events').set('Cookie', ash)).body;
        const mine = events.filter((e) => e.name === 'Hoy');
        // Hoy y el mismo día de la semana que viene
        expect(mine.map((e) => e.active)).toEqual([true, false]);
        expect(mine[0].types).toEqual(['ghost']);
        expect(events.some((e) => e.name === 'Apagado')).toBe(false);
    });
});

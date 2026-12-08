import { describe, test, expect } from '@jest/globals';
import { api, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Zone from '../src/models/templates/zone.js';
import {
    ensureTravel, ensureOffers, choosingRegion, linesHere, takeLine, acceptHook, arrivalStop, reachZone, hooksView,
} from '../src/travel.js';
import { LINES, HOOKS, WORKERS, CONTRASTS } from '../content/travel.js';
import { REGION_CONTENT } from '../content/index.js';
import { APPEARANCES } from '../content/appearances.js';

const player = (extra = {}) => ({ username: 'ash', startRegion: 'auria', region: 'auria', champions: [], badges: [], money: 0, ...extra });

describe('viajes: contenido', () => {
    test('cada parada es una zona de su región; Coralia solo tiene puerto', () => {
        for (const line of LINES) {
            for (const [region, zone] of Object.entries(line.stops)) {
                expect([line.key, REGION_CONTENT[region].zones.some((z) => z.name === zone)]).toEqual([line.key, true]);
            }
        }
        expect(LINES.filter((l) => l.stops.coralia).every((l) => l.mode === 'ferry')).toBe(true);
    });

    test('ganchos y trabajadores con textos para cada medio y aspectos que existen', () => {
        for (const hook of HOOKS) {
            expect([hook.key, Boolean(hook.ride.train && hook.ride.ferry && hook.offer.length && hook.arrival.length && hook.echo)]).toEqual([hook.key, true]);
            if (typeof hook.speaker === 'object') expect([hook.key, Boolean(APPEARANCES[hook.speaker.sprite])]).toEqual([hook.key, true]);
        }
        for (const worker of Object.values(WORKERS)) expect(Boolean(APPEARANCES[worker.sprite])).toBe(true);
        // Una frase para cada llegada (de cualquier región a cualquier otra)
        for (const to of Object.keys(REGION_CONTENT)) {
            for (const from of Object.keys(REGION_CONTENT)) if (from !== to) expect([from, to, Boolean(CONTRASTS[to]?.[from])]).toEqual([from, to, true]);
        }
    });
});

describe('viajes: reglas', () => {
    test('partidas nuevas: solo la región de inicio; de antes con una Liga ganada, todas', () => {
        const fresh = player();
        ensureTravel(fresh);
        expect(fresh.travel.visited).toEqual(['auria']);
        const old = player({ champions: ['auria'] });
        ensureTravel(old);
        expect(old.travel.visited).toEqual(['auria', 'brumaria', 'coralia']);
        expect(choosingRegion(old)).toEqual([]);
    });

    test('tras la 1.ª Liga, un gancho hacia cada región que falta; tras la 2.ª, dos distintos hacia la última', () => {
        const user = player({ champions: [] });
        ensureTravel(user);
        expect(ensureOffers(user)).toBe(false);
        user.champions = ['auria'];
        expect(ensureOffers(user)).toBe(true);
        expect(user.travel.offers.map((o) => o.to).sort()).toEqual(['brumaria', 'coralia']);
        // Sin rival, nunca el gancho del rival
        expect(user.travel.offers.every((o) => o.key !== 'rival')).toBe(true);
        // No se vuelven a repartir
        const before = user.travel.offers;
        expect(ensureOffers(user)).toBe(false);
        expect(user.travel.offers).toBe(before);

        const first = user.travel.offers.find((o) => o.to === 'brumaria');
        const trip = acceptHook(user, first.key, 'brumaria', 'Senda');
        expect(trip.mode).toBe('train');
        expect(user.region).toBe('brumaria');
        expect(user.zone).toBe('Senda');
        expect(user.travel.offers).toEqual([]);
        expect(choosingRegion(user)).toEqual([]);

        user.champions = ['auria', 'brumaria'];
        ensureOffers(user);
        const offers = user.travel.offers;
        expect(offers.map((o) => o.to)).toEqual(['coralia', 'coralia']);
        expect(offers[0].key).not.toBe(offers[1].key);
        expect(offers.some((o) => o.key === first.key)).toBe(false);
    });

    test('al llegar: cómo se ve la región según de dónde vienes, y el gancho rechazado se recuerda', () => {
        const user = player({ champions: ['auria'] });
        ensureTravel(user);
        user.travel.offers = [{ key: 'reportaje', from: 'auria', to: 'brumaria' }, { key: 'ocaso', from: 'auria', to: 'coralia' }];
        acceptHook(user, 'reportaje', 'brumaria', 'Senda');
        expect(user.travel.declined).toEqual([{ key: 'ocaso', from: 'auria', to: 'coralia' }]);

        user.champions = ['auria', 'brumaria'];
        user.travel.offers = [{ key: 'liga', from: 'brumaria', to: 'coralia' }];
        const trip = acceptHook(user, 'liga', 'coralia', 'Costa Caracola');
        expect(trip.mode).toBe('ferry');
        expect(trip.lines[0].text).toBe(CONTRASTS.coralia.brumaria);
        expect(trip.lines.at(-1).text).toMatch(/Equipo Ocaso/);
        expect(trip.lines.at(-1).text).toMatch(/Coralia/);
        expect(user.travel.declined).toEqual([]);
        expect(() => acceptHook(user, 'liga', 'coralia', 'Costa Caracola')).toThrow(/Nadie te ha propuesto/);
    });

    test('las líneas solo van a regiones visitadas: si no, el trabajador dice que está cortada (y da la pista)', () => {
        const user = player({ zone: 'Metrópolis Luminosa' });
        ensureTravel(user);
        user.champions = ['auria'];
        user.travel.offers = [{ key: 'muestras', from: 'auria', to: 'brumaria' }];
        const lines = linesHere(user);
        expect(lines.map((l) => [l.key, l.open])).toEqual([['auria-brumaria', false], ['auria-coralia', false]]);
        const train = lines.find((l) => l.key === 'auria-brumaria');
        expect(train.lines.map((l) => l.speaker)).toEqual([WORKERS.train.name, WORKERS.train.name]);
        expect(train.lines[1].text).toMatch(/La científica Vega/);
        expect(lines.find((l) => l.key === 'auria-coralia').lines).toHaveLength(1);
        expect(() => takeLine(user, 'auria-brumaria')).toThrow(/cortada/);
        expect(() => takeLine(user, 'brumaria-coralia')).toThrow(/no sale de aquí/);
    });

    test('el primer viaje en una línea se paga y da el pase; se llega a la parada si ya la alcanzaste', () => {
        const user = player({ champions: ['auria'], zone: 'Metrópolis Luminosa', money: 2500, travel: null });
        ensureTravel(user);
        user.travel.visited = ['auria', 'brumaria'];
        const ride = takeLine(user, 'auria-brumaria');
        expect([ride.paid, ride.to, user.money, user.travel.passes]).toEqual([2000, 'brumaria', 500, ['auria-brumaria']]);
        // No has llegado a Villa Farolillos ni eres campeón de Brumaria: a la primera zona
        expect(ride.stop).toBeNull();
        reachZone(user, 'Villa Farolillos');
        expect(arrivalStop(user, ride.line, 'brumaria')).toBe('Villa Farolillos');
        expect(takeLine(user, 'auria-brumaria').paid).toBe(0);
        // Sin dinero no se puede comprar el billete del ferry
        user.travel.visited.push('coralia');
        expect(() => takeLine(user, 'auria-coralia')).toThrow(/no te llega/);
        // Campeón: a la parada siempre
        expect(arrivalStop({ ...user, champions: ['auria', 'coralia'] }, LINES[1], 'coralia')).toBe('Ciudad Dinamo');
    });

    test('los ganchos dicen quién te los ofrece y no dejan huecos sin rellenar', () => {
        const user = player({ champions: ['auria'] });
        ensureTravel(user);
        user.travel.offers = [{ key: 'ocaso', from: 'auria', to: 'coralia' }];
        const [view] = hooksView(user);
        expect(view).toMatchObject({ to: 'coralia', toName: 'Coralia', from: 'El agente Ortega', mode: 'ferry' });
        expect(view.lines[0].text).toMatch(/Auria/);
        expect(view.lines.every((l) => !/\{/.test(l.text))).toBe(true);
    });
});

describe('viajes: en la API', () => {
    const setup = async () => {
        await Zone.create({ name: 'Llanuras Doradas', order: 1, region: 'auria' });
        await Zone.create({ name: 'Metrópolis Luminosa', order: 4, region: 'auria' });
        await Zone.create({ name: 'Senda de los Cerezos', order: 1, region: 'brumaria' });
        await Zone.create({ name: 'Villa Farolillos', order: 3, region: 'brumaria' });
        await Zone.create({ name: 'Costa Caracola', order: 1, region: 'coralia' });
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, {
            zone: 'Metrópolis Luminosa', region: 'auria', startRegion: 'auria', champions: ['auria'], money: 10000,
            travel: { visited: ['auria'], hubs: [], passes: [], offers: [], declined: [], trips: [] },
        });
        return { user, cookie };
    };

    test('gancho a Brumaria, llegar a su estación y volver en tren', async () => {
        const { user, cookie } = await setup();
        const here = await api().get('/api/game/here').set('Cookie', cookie);
        expect(here.status).toBe(200);
        expect(here.body.hooks.map((h) => h.to).sort()).toEqual(['brumaria', 'coralia']);
        expect(here.body.travel.map((l) => [l.key, l.open])).toEqual([['auria-brumaria', false], ['auria-coralia', false]]);
        expect((await api().post('/api/game/travel/lines/auria-brumaria').set('Cookie', cookie)).status).toBe(409);

        const hook = here.body.hooks.find((h) => h.to === 'brumaria');
        const accept = await api().post('/api/game/travel/hooks/accept').set('Cookie', cookie).send({ key: hook.key, to: 'brumaria' });
        expect(accept.status).toBe(200);
        expect(accept.body.trip).toMatchObject({ mode: 'train', from: 'auria', to: 'brumaria', toName: 'Brumaria' });
        expect(accept.body.hooks).toEqual([]);
        let fresh = await User.findById(user._id);
        expect([fresh.region, fresh.zone]).toEqual(['brumaria', 'Senda de los Cerezos']);

        // En la primera zona no hay estación; en Villa Farolillos, sí
        expect((await api().get('/api/game/here').set('Cookie', cookie)).body.travel).toEqual([]);
        expect((await api().put('/api/user/zone').set('Cookie', cookie).send({ zone: 'Villa Farolillos' })).status).toBe(200);
        const station = await api().get('/api/game/here').set('Cookie', cookie);
        expect(station.body.travel).toEqual([expect.objectContaining({ key: 'auria-brumaria', open: true, price: 2000, to: 'auria' })]);

        const back = await api().post('/api/game/travel/lines/auria-brumaria').set('Cookie', cookie);
        expect(back.status).toBe(200);
        expect(back.body.trip).toMatchObject({ mode: 'train', to: 'auria', zone: 'Metrópolis Luminosa' });
        expect(back.body.money).toBe(8000);
        // Vuelta a Brumaria: gratis y a su estación (ya la alcanzaste)
        const again = await api().post('/api/game/travel/lines/auria-brumaria').set('Cookie', cookie);
        expect(again.body.trip.zone).toBe('Villa Farolillos');
        expect(again.body.money).toBe(8000);
        fresh = await User.findById(user._id);
        expect(fresh.travel.passes).toEqual(['auria-brumaria']);
        // Coralia sigue sin visitar
        expect(fresh.travel.visited).toEqual(['auria', 'brumaria']);
    });
});

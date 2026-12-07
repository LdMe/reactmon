import { describe, test, expect } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import { ERRANDS } from '../content/errands.js';
import { SECRETS } from '../content/secrets.js';
import { CONTENT_ZONE_REGIONS } from '../content/index.js';
import { APPEARANCES } from '../content/appearances.js';
import { allItems } from '../src/items.js';
import { TYPE_LABELS } from '../src/missions.js';
import { offersHere, acceptErrand, advanceErrand, errandsView, errandsHere, typesLabel } from '../src/errands.js';
import { secretView, solveSecret } from '../src/secrets.js';

/** Encargos (personajes recurrentes) y secretos de las zonas. */

const water = { _id: 'w', name: 'squirtle', types: [{ name: 'water' }] };
const fire = { _id: 'f', name: 'charmander', types: [{ name: 'fire' }] };
const player = (rest = {}) => ({ username: 'ash', zone: 'Llanuras Doradas', badges: [], champions: [], errands: {}, secrets: [], items: new Map(), money: 0, ...rest });
const badges = (n, region) => Array.from({ length: n }, () => ({ region }));

describe('contenido', () => {
    test('zonas, personajes, objetos y tipos que existen', () => {
        const items = allItems();
        const ids = new Set(ERRANDS.map((e) => e.id));
        expect(ids.size).toBe(ERRANDS.length);
        for (const e of ERRANDS) {
            const people = [e.giver, ...e.steps.map((s) => s.npc).filter(Boolean)];
            for (const p of people) expect(APPEARANCES[p.sprite]).toBeDefined();
            for (const zone of [e.zone, ...e.steps.map((s) => s.zone)]) expect(CONTENT_ZONE_REGIONS[zone]).toBeDefined();
            // Todo el encargo en la misma región
            expect(new Set([e.zone, ...e.steps.map((s) => s.zone)].map((z) => CONTENT_ZONE_REGIONS[z])).size).toBe(1);
            if (e.after) expect(ids.has(e.after)).toBe(true);
            for (const s of e.steps) {
                expect(s.hint).toMatch(/\S/);
                for (const t of s.needs?.types || []) expect(TYPE_LABELS[t]).toBeDefined();
            }
            for (const { item } of e.rewards.items) expect(items[item]).toBeDefined();
        }
        for (const s of SECRETS) {
            expect(CONTENT_ZONE_REGIONS[s.zone]).toBeDefined();
            for (const t of s.types) expect(TYPE_LABELS[t]).toBeDefined();
            for (const { item } of s.rewards.items) expect(items[item]).toBeDefined();
        }
    });
});

describe('encargos', () => {
    test('te lo ofrecen en su zona, lo aceptas y lo haces paso a paso yendo a otras zonas', () => {
        const user = player();
        expect(offersHere(user).map((e) => e.id)).toEqual(['tino-1']);
        acceptErrand(user, 'tino-1');
        expect(offersHere(user)).toEqual([]);
        // El primer paso es en la Costa Espumosa: aquí no hay nada que hacer
        expect(() => advanceErrand(user, 'tino-1', [])).toThrow(/nada que hacer aquí/);
        expect(errandsView(user).active[0]).toMatchObject({ id: 'tino-1', zone: 'Costa Espumosa', step: 1, steps: 2 });

        user.zone = 'Costa Espumosa';
        const first = advanceErrand(user, 'tino-1', []);
        expect(first).toMatchObject({ from: 'Pescador Ramón', done: false, next: expect.stringMatching(/Tino/) });
        user.zone = 'Llanuras Doradas';
        const last = advanceErrand(user, 'tino-1', []);
        expect(last).toMatchObject({ done: true, text: expect.stringMatching(/ash/), rewards: { money: 600, items: [{ item: 'great-ball', quantity: 3 }] } });
        expect(user.money).toBe(600);
        expect(errandsView(user)).toMatchObject({ active: [], done: [{ id: 'tino-1' }] });
    });

    test('la historia del personaje sigue: el siguiente, después del anterior y con las medallas de su región', () => {
        const user = player({ zone: 'Metrópolis Luminosa', badges: badges(3, 'auria') });
        expect(offersHere(user)).toEqual([]);
        user.errands = { 'tino-1': { step: 2, done: new Date() } };
        expect(offersHere(user).map((e) => e.id)).toEqual(['tino-2']);
        expect(offersHere({ ...user, badges: badges(2, 'auria') })).toEqual([]);
    });

    test('a veces hay que enseñar un pokemon de un tipo', () => {
        const user = player({ zone: 'Metrópolis Luminosa', badges: badges(3, 'auria'), errands: { 'tino-1': { step: 2, done: new Date() } } });
        acceptErrand(user, 'tino-2');
        expect(errandsHere(user, [fire]).steps[0]).toMatchObject({ ready: false, needs: { label: 'de tipo Agua' }, helper: null });
        expect(() => advanceErrand(user, 'tino-2', [fire])).toThrow(/de tipo Agua/);
        const done = advanceErrand(user, 'tino-2', [fire, water]);
        expect(done.text).toMatch(/Squirtle/);
        expect(done.outro).toMatch(/Squirtle/);
    });

    test('premios del acto de la región y saludo de quien ya te conoce', () => {
        // Brumaria como acto II: el doble de dinero
        const user = player({ zone: 'Arrozales de Niebla', startRegion: 'auria', champions: ['auria'], badges: badges(1, 'brumaria') });
        acceptErrand(user, 'saul-1');
        user.zone = 'Villa Farolillos';
        advanceErrand(user, 'saul-1', []);
        user.zone = 'Arrozales de Niebla';
        expect(advanceErrand(user, 'saul-1', []).rewards.money).toBe(1600);
        // Lía: si ya hiciste su reportaje en otra región, te saluda
        const lia = player({ zone: 'Senda de los Cerezos' });
        expect(errandsHere(lia, []).offers.find((o) => o.id === 'lia-brumaria').text).toMatch(/Soy Lía/);
        lia.errands = { 'lia-auria': { step: 3, done: new Date() } };
        expect(errandsHere(lia, []).offers.find((o) => o.id === 'lia-brumaria').text).toMatch(/Otra vez nos cruzamos/);
    });

    test('«de tipo Bicho o Planta»', () => {
        expect(typesLabel(['bug', 'grass'])).toBe('de tipo Bicho o Planta');
        expect(typesLabel(['fire', 'ground', 'rock'])).toBe('de tipo Fuego, Tierra o Roca');
    });
});

describe('secretos de las zonas', () => {
    test('hace falta un pokemon del tipo; se hace una vez y da premios', () => {
        const user = player({ zone: 'Costa Espumosa' });
        expect(secretView(user, [fire])).toMatchObject({ id: 'auria-cala', needs: 'de tipo Agua', helper: null });
        expect(() => solveSecret(user, 'auria-cala', [fire])).toThrow(/de tipo Agua/);
        const result = solveSecret(user, 'auria-cala', [fire, water]);
        expect(result.text).toMatch(/Squirtle/);
        expect(result.rewards.items.map((i) => i.item)).toEqual(['water-stone', 'ultra-ball']);
        expect(user.money).toBe(800);
        expect(secretView(user, [water])).toBeNull();
        expect(() => solveSecret(user, 'auria-cala', [water])).toThrow();
    });

    test('rutas: lo que hay en la zona, aceptar, avanzar y el secreto', async () => {
        const { user, cookie } = await userWithSession();
        const squirtle = await createPokemon({ owner: user, name: 'squirtle', id: 7 });
        await Pokemon.updateOne({ _id: squirtle._id }, { types: [{ name: 'water' }] });
        await User.updateOne({ _id: user._id }, { zone: 'Costa Espumosa', badges: badges(2, 'auria') });
        const here = await api().get('/api/game/here').set('Cookie', cookie);
        expect(here.body).toMatchObject({ offers: [], steps: [], secret: { id: 'auria-cala', helper: { name: 'squirtle' } } });
        const solved = await api().post('/api/game/secrets/auria-cala').set('Cookie', cookie);
        expect(solved.body).toMatchObject({ result: { title: 'La cala escondida' }, secret: null });

        await User.updateOne({ _id: user._id }, { zone: 'Llanuras Doradas' });
        const accepted = await api().post('/api/game/errands/tino-1/accept').set('Cookie', cookie);
        expect(accepted.body).toMatchObject({ accepted: 'tino-1', offers: [] });
        expect((await api().post('/api/game/errands/tino-1/advance').set('Cookie', cookie)).status).toBe(409);
        const journal = await api().get('/api/game/journal').set('Cookie', cookie);
        expect(journal.body.errands.active[0]).toMatchObject({ id: 'tino-1', zone: 'Costa Espumosa' });
    });
});

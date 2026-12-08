import { describe, test, expect } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import { ARCS, CHAPTER_BADGES } from '../content/errands.js';
import { SECRETS } from '../content/secrets.js';
import { CONTENT_ZONE_REGIONS, REGION_CONTENT } from '../content/index.js';
import { APPEARANCES } from '../content/appearances.js';
import { allItems } from '../src/items.js';
import { TYPE_LABELS } from '../src/missions.js';
import {
    offersHere, acceptErrand, advanceErrand, errandsView, errandsHere, typesLabel, generateErrandPlan, ensureErrandPlan, errandsOf,
} from '../src/errands.js';
import { secretView, solveSecret } from '../src/secrets.js';

/** Encargos (historias repartidas a cada jugador) y secretos de las zonas. */

const water = { _id: 'w', name: 'squirtle', types: [{ name: 'water' }] };
const fire = { _id: 'f', name: 'charmander', types: [{ name: 'fire' }] };
const badges = (n, region) => Array.from({ length: n }, () => ({ region }));
/** Azar con semilla (mulberry32), para repetir planes. */
const seeded = (seed) => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Un plan conocido en Auria: la historia de la mascota de Tino. */
const fixedPlan = () => ({
    ...generateErrandPlan(seeded(1)),
    auria: {
        arc: 'mascota', giver: 'tino', n1: 'anselmo', n2: 'clara', t: 'water',
        zones: { home: 'Llanuras Doradas', a: 'Bosque Susurrante', b: 'Costa Espumosa', c: 'Gruta Cristalina' },
        chapters: [
            { u: 'fire', v: 'grass', items: [['great-ball', 3]] },
            { u: 'fire', v: 'bug', items: [['mystic-water', 1]] },
            { u: 'rock', v: 'ice', items: [['expert-belt', 1], ['ultra-ball', 3]] },
        ],
        lia: { zones: { home: 'Bosque Susurrante', a: 'Llanuras Doradas', b: 'Costa Espumosa', c: 'Metrópolis Luminosa' }, t: 'bug', u: 'water', v: 'electric' },
    },
});
const player = (rest = {}) => ({ username: 'ash', zone: 'Llanuras Doradas', badges: [], champions: [], errands: {}, secrets: [], items: new Map(), money: 0,
    errandPlan: fixedPlan(), ...rest });
const zoneBadges = Object.fromEntries(Object.values(REGION_CONTENT).flatMap((c) => c.zones.map((z) => [z.name, z])));

describe('contenido', () => {
    test('cualquier plan: zonas, personajes, objetos y tipos que existen, y todo relleno', () => {
        const items = allItems();
        for (let seed = 1; seed <= 200; seed++) {
            const errands = errandsOf({ errandPlan: generateErrandPlan(seeded(seed)) });
            expect(new Set(errands.map((e) => e.id)).size).toBe(errands.length);
            // Una historia distinta en cada región
            expect(new Set(errands.filter((e) => e.id.endsWith('-1')).map((e) => e.title)).size).toBe(3);
            for (const e of errands) {
                const people = [e.giver, ...e.steps.map((s) => s.npc).filter((n) => n && n !== 'none')];
                for (const p of people) expect(APPEARANCES[p.sprite]).toBeDefined();
                const zones = [e.zone, ...e.steps.map((s) => s.zone)];
                // Todo el encargo en su región, sin las zonas de campeones
                for (const zone of zones) {
                    expect(CONTENT_ZONE_REGIONS[zone]).toBe(e.region);
                    expect(zoneBadges[zone].requiredChampion).toBeFalsy();
                }
                if (!e.series) for (const zone of zones) expect(zoneBadges[zone].requiredBadges).toBeLessThanOrEqual(Math.max(1, e.minBadges));
                for (const s of e.steps) {
                    expect(s.hint).toMatch(/\S/);
                    for (const t of s.needs?.types || []) expect(TYPE_LABELS[t]).toBeDefined();
                }
                for (const text of [e.title, e.offer, e.offerAgain, e.thanks, e.outro, ...e.steps.flatMap((s) => [s.hint, s.text])].filter(Boolean)) {
                    expect(text).not.toMatch(/\{(?!player\}|pokemon\})\w+\}|undefined/);
                }
                for (const { item } of e.rewards.items) expect(items[item]).toBeDefined();
            }
        }
        for (const arc of Object.values(ARCS)) expect(arc.length).toBe(CHAPTER_BADGES.length);
        for (const s of SECRETS) {
            expect(CONTENT_ZONE_REGIONS[s.zone]).toBeDefined();
            for (const t of s.types) expect(TYPE_LABELS[t]).toBeDefined();
            for (const { item } of s.rewards.items) expect(items[item]).toBeDefined();
        }
    });

    test('cada partida, historias distintas; las cuentas de antes reciben las suyas', () => {
        const titles = (seed) => errandsOf({ errandPlan: generateErrandPlan(seeded(seed)) }).map((e) => `${e.title}·${e.giver.name}·${e.zone}`);
        expect(titles(1)).not.toEqual(titles(2));
        expect(titles(3)).toEqual(titles(3));
        const old = { errandPlan: null };
        expect(ensureErrandPlan(old)).toBe(true);
        expect(ensureErrandPlan(old)).toBe(false);
        expect(Object.keys(old.errandPlan)).toEqual(Object.keys(REGION_CONTENT));
    });
});

describe('encargos', () => {
    test('te lo ofrecen en su zona, lo aceptas y lo haces paso a paso yendo a otras zonas', () => {
        const user = player();
        expect(offersHere(user).map((e) => e.id)).toEqual(['auria-1']);
        // La petición, como conversación (un globo por párrafo)
        const [offer] = errandsHere(user, []).offers;
        expect(offer).toMatchObject({ title: 'Se ha escapado', from: 'Tino', sprite: 'pokekid' });
        expect(offer.lines.map((l) => l.speaker)).toEqual(['Tino', 'Tino']);
        expect(offer.lines[1].text).toMatch(/Bosque Susurrante/);
        expect(acceptErrand(user, 'auria-1').next).toMatch(/Bosque Susurrante/);
        expect(offersHere(user)).toEqual([]);
        // El primer paso es en el Bosque Susurrante: aquí no hay nada que hacer
        expect(() => advanceErrand(user, 'auria-1', [])).toThrow(/nada que hacer aquí/);
        expect(errandsView(user).active[0]).toMatchObject({ id: 'auria-1', zone: 'Bosque Susurrante', step: 1, steps: 2 });

        user.zone = 'Bosque Susurrante';
        expect(errandsHere(user, []).steps[0]).toMatchObject({ from: 'Pescador Anselmo', sprite: 'fisherman', ready: true });
        const first = advanceErrand(user, 'auria-1', []);
        expect(first).toMatchObject({ done: false, next: expect.stringMatching(/Tino/), lines: [{ speaker: 'Pescador Anselmo', sprite: 'fisherman' }] });
        expect(first.rewards).toBeUndefined();
        user.zone = 'Llanuras Doradas';
        const last = advanceErrand(user, 'auria-1', []);
        expect(last).toMatchObject({ done: true, rewards: { money: 600, items: [{ item: 'great-ball', quantity: 3, lost: 0 }] } });
        // Lo que dice Tino y, después, lo que pasa (contado, sin nadie que hable)
        expect(last.lines).toEqual([
            expect.objectContaining({ speaker: 'Tino', text: expect.stringMatching(/ash/) }),
            expect.objectContaining({ speaker: null, text: expect.stringMatching(/Tino abraza/) }),
        ]);
        expect(user.money).toBe(600);
        expect(errandsView(user)).toMatchObject({ active: [], done: [{ id: 'auria-1' }] });
    });

    test('la historia sigue: el siguiente capítulo, después del anterior y con las medallas de su región', () => {
        const user = player({ badges: badges(3, 'auria') });
        expect(offersHere(user).map((e) => e.id)).toEqual(['auria-1']);
        user.errands = { 'auria-1': { step: 2, done: new Date() } };
        expect(offersHere(user).map((e) => e.id)).toEqual(['auria-2']);
        expect(offersHere({ ...user, badges: badges(2, 'auria') })).toEqual([]);
    });

    test('a veces hay que enseñar un pokemon de un tipo; al terminar, te dan las gracias', () => {
        const user = player({ badges: badges(3, 'auria'), errands: { 'auria-1': { step: 2, done: new Date() } } });
        acceptErrand(user, 'auria-2');
        expect(errandsHere(user, [fire]).steps[0]).toMatchObject({ ready: false, needs: { label: 'de tipo Agua' }, helper: null });
        expect(() => advanceErrand(user, 'auria-2', [fire])).toThrow(/de tipo Agua/);
        expect(advanceErrand(user, 'auria-2', [fire, water]).lines[0].text).toMatch(/Squirtle/);
        user.zone = 'Bosque Susurrante';
        const done = advanceErrand(user, 'auria-2', [water, fire]);
        expect(done.lines.map((l) => l.speaker)).toEqual(['Pescador Anselmo', 'Tino', null]);
        expect(done.lines[0].text).toMatch(/Charmander/);
        expect(done.rewards.items).toEqual([expect.objectContaining({ item: 'mystic-water', quantity: 1 })]);
    });

    test('premios del acto de la región y saludo de quien ya te conoce', () => {
        // Brumaria como acto II: el doble de dinero
        const plan = fixedPlan();
        const home = plan.brumaria.zones.home;
        const user = player({ zone: home, errandPlan: plan, startRegion: 'auria', champions: ['auria'], badges: badges(1, 'brumaria') });
        acceptErrand(user, 'brumaria-1');
        for (const step of errandsOf(user).find((e) => e.id === 'brumaria-1').steps) {
            user.zone = step.zone;
            const result = advanceErrand(user, 'brumaria-1', [water, fire]);
            if (result.done) expect(result.rewards.money).toBe(1200);
        }
        // Lía: si ya hiciste su reportaje en otra región, te saluda
        const lia = player({ zone: plan.brumaria.lia.zones.home, badges: badges(1, 'brumaria') });
        const offer = () => errandsHere(lia, []).offers.find((o) => o.id === 'lia-brumaria');
        expect(offer().lines[0].text).toMatch(/Soy Lía/);
        lia.errands = { 'lia-auria': { step: 3, done: new Date() } };
        expect(offer().lines[0].text).toMatch(/Otra vez nos cruzamos/);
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
        // Sin plan (cuenta de antes): se le reparte al mirar la zona
        expect((await User.findById(user._id)).errandPlan).toBeNull();
        const here = await api().get('/api/game/here').set('Cookie', cookie);
        expect((await User.findById(user._id)).errandPlan.auria.arc).toBeDefined();
        expect(here.body).toMatchObject({ steps: [], secret: { id: 'auria-cala', helper: { name: 'squirtle' } } });
        const solved = await api().post('/api/game/secrets/auria-cala').set('Cookie', cookie);
        expect(solved.body).toMatchObject({ result: { title: 'La cala escondida' }, secret: null });


        await User.updateOne({ _id: user._id }, { zone: 'Llanuras Doradas', errandPlan: fixedPlan() });
        const here2 = await api().get('/api/game/here').set('Cookie', cookie);
        expect(here2.body.offers[0]).toMatchObject({ id: 'auria-1', from: 'Tino', lines: [{ speaker: 'Tino' }, { speaker: 'Tino' }] });
        const accepted = await api().post('/api/game/errands/auria-1/accept').set('Cookie', cookie);
        expect(accepted.body).toMatchObject({ accepted: 'auria-1', offers: [], next: expect.stringMatching(/Bosque Susurrante/) });
        expect((await api().post('/api/game/errands/auria-1/advance').set('Cookie', cookie)).status).toBe(409);
        const journal = await api().get('/api/game/journal').set('Cookie', cookie);
        expect(journal.body.errands.active[0]).toMatchObject({ id: 'auria-1', zone: 'Bosque Susurrante' });
    });

    test('ruta: el último capítulo de la región trae una página del diario de A., y te la da quien te lo pidió', async () => {
        const { user, cookie } = await userWithSession();
        const squirtle = await createPokemon({ owner: user, name: 'squirtle', id: 7 });
        await Pokemon.updateOne({ _id: squirtle._id }, { types: [{ name: 'water' }] });
        const done = { step: 2, done: new Date() };
        await User.updateOne({ _id: user._id }, { zone: 'Costa Espumosa', badges: badges(5, 'auria'), errandPlan: fixedPlan(),
            errands: { 'auria-1': done, 'auria-2': done, 'auria-3': { step: 1, since: new Date(), done: null } } });
        const res = await api().post('/api/game/errands/auria-3/advance').set('Cookie', cookie);
        expect(res.status).toBe(200);
        expect(res.body.result).toMatchObject({ done: true, pages: [{ id: 'auria-cabana' }] });
        expect(res.body.result.lines.at(-1)).toMatchObject({ speaker: 'Tino', text: expect.stringMatching(/firmada con una «A\.»/) });
        expect(res.body.result.rewards.items.map((i) => i.item)).toEqual(['expert-belt', 'ultra-ball']);
    });
});

import { describe, test, expect } from '@jest/globals';
import { api, createUser, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Zone from '../src/models/templates/zone.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import { exploreStep } from '../src/explore.js';
import {
    rumorCandidates, makeRumor, confirmRumors, rumorSpeciesHere, syncMail, openMail, dueLetters, journalView, MAX_ZONE_RUMORS,
} from '../src/journal.js';

/** Diario: rumores (explorar) y correo. */

const entry = (name, id, { rarity = 'common', timeProfile = 'both', byTime = { day: null, night: null } } = {}) =>
    ({ name, id, types: ['normal'], rarity, timeProfile, byTime, sprite: `/${name}.png`, event: false });
const TABLE = [
    entry('rattata', 19),
    entry('scyther', 123, { rarity: 'rare' }),
    entry('hoothoot', 163, { timeProfile: 'night' }),
    entry('pidgey', 16, { timeProfile: 'more-day' }),
    entry('mewtwo', 150, { rarity: 'legendary' }),
];
const person = { name: 'Pescadora Marta', sprite: 'fisherman' };
const fresh = (rest = {}) => ({ username: 'ash', zone: 'Bosque', seenPokemons: [], seenAt: {}, rumors: [], mail: [], badges: [], champions: [], ...rest });

describe('rumores', () => {
    test('de qué se habla: lo poco común o lo que solo sale de día o de noche, sin ver ahí todavía', () => {
        const names = rumorCandidates(fresh(), 'Bosque', TABLE).map((c) => [c.entry.name, c.time]);
        expect(names).toEqual([['scyther', null], ['hoothoot', 'night']]);
        // Ya visto aquí de noche: ya no hay rumor de él
        const seen = fresh({ seenAt: { 163: { Bosque: ['night'] } } });
        expect(rumorCandidates(seen, 'Bosque', TABLE).map((c) => c.entry.name)).toEqual(['scyther']);
        // Visto en otra zona sí puede haber rumor aquí, pero pesa menos que uno que no tienes
        const elsewhere = fresh({ seenPokemons: [123], seenAt: { 123: { Lago: ['day'] } } });
        const [scyther, hoothoot] = rumorCandidates(elsewhere, 'Bosque', TABLE);
        expect(scyther.weight).toBeLessThan(hoothoot.weight * 2);
    });

    test('se apunta, sube su probabilidad en la zona y a su hora, y se confirma al verlo', async () => {
        const user = fresh();
        const rumor = await makeRumor(user, person, () => 0.99, { table: TABLE });
        expect(rumor).toMatchObject({ species: 'hoothoot', speciesId: 163, zone: 'Bosque', time: 'night', from: 'Pescadora Marta', found: null });
        expect(rumor.text).toMatch(/Hoothoot/);
        expect(rumorSpeciesHere(user, 'night')).toEqual(['hoothoot']);
        expect(rumorSpeciesHere(user, 'day')).toEqual([]);
        expect(rumorSpeciesHere({ ...user, zone: 'Lago' }, 'night')).toEqual([]);
        // No se repite el mismo rumor
        expect(rumorCandidates(user, 'Bosque', TABLE).map((c) => c.entry.name)).toEqual(['scyther']);

        expect(confirmRumors(user, 163, 'Lago')).toEqual([]);
        expect(confirmRumors(user, 163, 'Bosque')).toHaveLength(1);
        expect(user.rumors[0].found).toBeInstanceOf(Date);
        expect(rumorSpeciesHere(user, 'night')).toEqual([]);
    });

    test(`como mucho ${MAX_ZONE_RUMORS} sin confirmar en una zona`, async () => {
        const user = fresh();
        expect(await makeRumor(user, person, () => 0, { table: TABLE })).not.toBeNull();
        expect(await makeRumor(user, person, () => 0, { table: TABLE })).not.toBeNull();
        expect(await makeRumor(user, person, () => 0, { table: TABLE })).toBeNull();
    });

    test('explorar: alguien te cuenta un rumor de la zona', async () => {
        await Zone.create({ name: 'Bosque', habitat: 'forest', pokemon_species: ['rattata', 'scyther'], rarity: { scyther: 'rare' } });
        await PokemonTemplate.create({ id: '19', name: 'rattata', types: ['normal'] });
        await PokemonTemplate.create({ id: '123', name: 'scyther', types: ['bug', 'flying'] });
        const created = await createUser({ username: 'ash' });
        const user = await User.findById(created._id);
        user.zone = 'Bosque';
        const mine = await createPokemon({ owner: user });
        // Hay evento (0); 0.99 cae en el último (rumor); el resto, quién y qué dice
        let calls = 0;
        const { event } = await exploreStep(user, [mine], () => (calls++ === 0 ? 0 : 0.99));
        expect(event).toMatchObject({ type: 'rumor', species: 'scyther', speciesId: 123, zone: 'Bosque', from: expect.any(String), text: expect.stringMatching(/Scyther/) });
        expect(user.rumors).toHaveLength(1);
    });
});

describe('correo', () => {
    const ids = (user) => dueLetters(user).map((l) => l.id);

    test('llega lo que toca según la aventura, una sola vez', () => {
        const user = fresh({ startRegion: 'brumaria', rival: { key: 'noa' } });
        expect(ids(user)).toEqual(['welcome-brumaria']);
        user.badges = [{ region: 'brumaria' }];
        expect(ids(user)).toEqual(['welcome-brumaria', 'first-badge']);
        user.badges = Array.from({ length: 8 }, () => ({ region: 'brumaria' }));
        user.champions = ['brumaria'];
        expect(ids(user)).toEqual(['welcome-brumaria', 'first-badge', 'half-badges-brumaria', 'champion-brumaria', 'family-champion', 'explorer-page', 'rival-1']);
        // Viaja a Coralia: carta de su profesora, con Ultra Ball
        user.region = 'coralia';
        const coralia = dueLetters(user).find((l) => l.id === 'welcome-coralia');
        expect(coralia).toMatchObject({ from: 'Profesora Marea', items: [{ item: 'ultra-ball', quantity: 5 }] });
        expect(coralia.body).toMatch(/Coralia/);
        expect(coralia.body).not.toMatch(/\{/);

        expect(syncMail(user)).toHaveLength(8);
        expect(syncMail(user)).toHaveLength(0);
        expect(journalView(user).unread).toBe(8);
        const rival = user.mail.find((m) => m.id === 'rival-1');
        expect(rival).toMatchObject({ from: 'Noa', sprite: 'barry' });
        expect(rival.body).toMatch(/ash/);
    });

    test('recién reiniciada (sin inicial ni región) no llega ninguna carta; al elegir inicial, solo la de su región', () => {
        const user = fresh({ startRegion: null, region: null, pokemons: [], savedPokemons: [] });
        expect(syncMail(user)).toEqual([]);
        user.startRegion = 'coralia';
        user.region = 'coralia';
        expect(syncMail(user).map((l) => l.id)).toEqual(['welcome-coralia']);
    });

    test('al abrir una carta se recogen sus adjuntos una sola vez', () => {
        const user = new User({ username: 'ash', password: 'x', badges: [{ name: 'Brisa' }] });
        syncMail(user);
        const before = user.items.get('super-potion') || 0;
        const { received } = openMail(user, 'first-badge');
        expect(received).toEqual([{ item: 'super-potion', name: expect.any(String), quantity: 3 }]);
        expect(user.items.get('super-potion')).toBe(before + 3);
        expect(openMail(user, 'first-badge').received).toEqual([]);
        expect(user.items.get('super-potion')).toBe(before + 3);
        expect(() => openMail(user, 'nope')).toThrow(/no existe/);
    });

    test('rutas: el Diario trae las cartas nuevas y se abren', async () => {
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { badges: [{ name: 'Brisa', region: 'auria' }] });
        const journal = await api().get('/api/game/journal').set('Cookie', cookie);
        expect(journal.status).toBe(200);
        expect(journal.body.mail.map((m) => m.id).sort()).toEqual(['first-badge', 'welcome-auria']);
        expect(journal.body.unread).toBe(2);
        const open = await api().post('/api/game/journal/mail/first-badge/open').set('Cookie', cookie);
        expect(open.body).toMatchObject({ unread: 1, received: [{ item: 'super-potion', quantity: 3 }] });
        // El Diario no va en los datos del usuario
        const me = await api().get('/api/user').set('Cookie', cookie);
        expect(me.body.mail).toBeUndefined();
    });
});

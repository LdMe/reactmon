import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { api, createPokemon, createUser, login, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import evolutionController from '../src/controllers/pokemon/evolutionController.js';
import pokemonController from '../src/controllers/pokemon/pokemonController.js';
import { Trade } from '../src/trades.js';
import { levelsFor } from '../src/daycare.js';

let ash, ashCookie, gary, garyCookie;
const as = (cookie) => ({
    get: (url) => api().get('/api' + url).set('Cookie', cookie),
    post: (url, body) => api().post('/api' + url).set('Cookie', cookie).send(body),
});

beforeEach(async () => {
    ({ user: ash, cookie: ashCookie } = await userWithSession());
    gary = await createUser({ username: 'gary' });
    garyCookie = await login('gary');
});
afterEach(() => jest.restoreAllMocks());

describe('intercambios', () => {
    test('ofrecer, responder y confirmar; el que evoluciona por intercambio evoluciona', async () => {
        const [pikachu, kadabra] = [await createPokemon({ owner: ash, name: 'pikachu', id: 25 }), await createPokemon({ owner: ash, name: 'kadabra', id: 64 })];
        const [eevee] = [await createPokemon({ owner: gary, name: 'eevee', id: 133 }), await createPokemon({ owner: gary, name: 'ditto', id: 132 })];

        // No se puede dar el único pokemon ni ofrecerse a uno mismo
        expect((await as(ashCookie).post('/trades', { to: 'ash', pokemonId: kadabra._id })).status).toBe(400);
        const offer = await as(ashCookie).post('/trades', { to: 'gary', pokemonId: kadabra._id });
        expect(offer.status).toBe(201);
        const trade = offer.body[0];
        expect(trade).toMatchObject({ status: 'offered', mine: true, to: 'gary', fromPokemon: { name: 'kadabra' } });
        // El mismo pokemon no puede estar en dos intercambios
        expect((await as(ashCookie).post('/trades', { to: 'gary', pokemonId: kadabra._id })).status).toBe(409);
        // Solo el destinatario responde y solo el que ofrece confirma
        expect((await as(ashCookie).post(`/trades/${trade._id}/answer`, { pokemonId: pikachu._id })).status).toBe(403);
        expect((await as(garyCookie).post(`/trades/${trade._id}/answer`, { pokemonId: eevee._id })).status).toBe(200);
        expect((await as(garyCookie).post(`/trades/${trade._id}/confirm`)).status).toBe(403);

        jest.spyOn(evolutionController, 'getEvolutions').mockImplementation(async (p) => (p.name === 'kadabra'
            ? [{ name: 'abra', from: null }, { name: 'kadabra', from: 'abra' }, { name: 'alakazam', from: 'kadabra', trigger: 'trade', heldItem: null }]
            : []));
        jest.spyOn(pokemonController, 'evolveTo').mockImplementation(async (id, name) => {
            await Pokemon.updateOne({ _id: id }, { name });
            return Pokemon.findById(id);
        });
        const done = await as(ashCookie).post(`/trades/${trade._id}/confirm`);
        expect(done.status).toBe(200);
        expect(done.body[0]).toMatchObject({ status: 'done', result: { evolutions: [{ from: 'kadabra', to: 'alakazam' }] } });

        const [ashAfter, garyAfter] = await Promise.all([User.findById(ash._id), User.findById(gary._id)]);
        expect(ashAfter.pokemons.map(String)).toEqual([String(pikachu._id), String(eevee._id)]);
        expect(garyAfter.pokemons.map(String)).toContain(String(kadabra._id));
        expect(String((await Pokemon.findById(kadabra._id)).owner)).toBe(String(gary._id));
        expect((await Pokemon.findById(kadabra._id)).name).toBe('alakazam');
        expect(ashAfter.capturedPokemons).toContain(133);
    });

    test('rechazar o cancelar cierra el intercambio', async () => {
        const mine = await createPokemon({ owner: ash });
        await createPokemon({ owner: ash });
        await createPokemon({ owner: gary });
        const { body } = await as(ashCookie).post('/trades', { to: 'gary', pokemonId: mine._id });
        expect((await as(garyCookie).post(`/trades/${body[0]._id}/close`)).body[0].status).toBe('rejected');
        expect((await as(ashCookie).post(`/trades/${body[0]._id}/close`)).status).toBe(409);
        expect(await Trade.countDocuments({ status: 'rejected' })).toBe(1);
    });
});

describe('guardería y huevos', () => {
    test('niveles por experiencia acumulada, con tope', () => {
        expect(levelsFor(5, 0, 75, 100)).toBe(1); // 5 -> 6 cuesta 75
        expect(levelsFor(5, 0, 74, 100)).toBe(0);
        expect(levelsFor(5, 0, 100000, 10)).toBe(5);
    });

    test('dejar, ganar experiencia con el tiempo, pagar y recogerlo', async () => {
        const [first, second] = [await createPokemon({ owner: ash, level: 5 }), await createPokemon({ owner: ash, level: 5, name: 'eevee', id: 133 })];
        expect((await as(ashCookie).post('/daycare/deposit', { pokemonId: first._id })).body.slots[0].pokemon).toMatchObject({ name: 'rattata' });
        expect((await User.findById(ash._id)).pokemons.map(String)).toEqual([String(second._id)]);
        expect((await as(ashCookie).post('/daycare/deposit', { pokemonId: second._id })).status).toBe(409); // es el último del equipo

        // Una hora: 120 de experiencia -> nivel 6 (75), sobran 45
        await User.updateOne({ _id: ash._id }, { $set: { 'daycare.slots.0.since': new Date(Date.now() - 60 * 60000) } });
        const view = (await as(ashCookie).get('/daycare')).body;
        expect(view.slots[0]).toMatchObject({ minutes: 60, xp: 120, levels: 1, cost: 200 });
        expect(view.pair).toBeNull();

        const out = await as(ashCookie).post('/daycare/withdraw');
        expect(out.status).toBe(200);
        const after = await User.findById(ash._id);
        expect(after.money).toBe(1000 - 200);
        expect(after.pokemons.map(String)).toContain(String(first._id));
        expect((await Pokemon.findById(first._id)).level).toBe(6);
        expect(after.daycare).toBeNull();
    });

    test('la guardería antigua (un solo pokemon) se sigue leyendo', async () => {
        const old = await createPokemon({ level: 5 });
        await Pokemon.updateOne({ _id: old._id }, { owner: ash._id });
        await User.updateOne({ _id: ash._id }, { daycare: { pokemon: old._id, since: new Date(), eggAt: new Date() } });
        const view = (await as(ashCookie).get('/daycare')).body;
        expect(view.slots).toHaveLength(1);
        expect(view.slots[0].pokemon.name).toBe('rattata');
    });

    test('con una pareja, huevo cada 4 horas con las stats heredadas; eclosiona tras ganar combates', async () => {
        await PokemonTemplate.create({ id: '19', name: 'rattata', types: ['normal'] });
        await SpeciesTemplate.create({ id: 19, name: 'rattata', capture_rate: 255, gender_rate: 4, egg_groups: [{ name: 'ground' }] });
        const mom = await createPokemon({ owner: ash });
        const dad = await createPokemon({ owner: ash });
        await createPokemon({ owner: ash });
        await Pokemon.updateOne({ _id: mom._id }, { gender: 'female' });
        await Pokemon.updateOne({ _id: dad._id }, { gender: 'male' });
        jest.spyOn(evolutionController, 'getEvolutions').mockResolvedValue([]);
        jest.spyOn(pokemonController, 'fetchPokemon').mockResolvedValue({ id: 19, name: 'rattata' });
        await as(ashCookie).post('/daycare/deposit', { pokemonId: mom._id });
        expect((await as(ashCookie).post('/daycare/egg')).status).toBe(409); // sin pareja
        const both = (await as(ashCookie).post('/daycare/deposit', { pokemonId: dad._id })).body;
        expect(both.pair).toEqual({ ok: true, species: 'rattata', mother: 'rattata' });
        expect((await as(ashCookie).post('/daycare/egg')).status).toBe(409); // aún no han pasado 4 horas
        await User.updateOne({ _id: ash._id }, { $set: { 'daycare.eggAt': new Date(Date.now() - 5 * 3600e3) } });
        const egg = await as(ashCookie).post('/daycare/egg');
        expect(egg.body.eggs).toEqual([expect.objectContaining({ species: 'rattata', needed: 3, progress: 0, parents: ['rattata', 'rattata'] })]);
        expect(egg.body.eggs[0].stats).toHaveLength(6);

        // Eclosión (sin PokeAPI): nace con las stats del huevo
        const { advanceEggs } = await import('../src/daycare.js');
        const born = jest.spyOn(pokemonController, 'getNewPokemon').mockImplementation(async (name, { level }) => createPokemon({ name, level }));
        const user = await User.findById(ash._id);
        const events = [];
        for (let i = 0; i < 3; i++) await advanceEggs(user, events);
        expect(events).toEqual([expect.objectContaining({ type: 'hatch', pokemon: 'rattata' })]);
        expect(born.mock.calls[0][1].stats.map((s) => s.multiplier)).toEqual(egg.body.eggs[0].stats);
        expect(born.mock.calls[0][1].inheritedMoves).toEqual(egg.body.eggs[0].moves);
        expect(user.eggs).toHaveLength(0);
        expect(user.pokemons).toHaveLength(2);
    });
});

describe('Pokédex y eventos', () => {
    test('premios por especies registradas, una sola vez', async () => {
        const view = (await as(ashCookie).get('/game/pokedex-rewards')).body;
        expect(view.milestones[0]).toMatchObject({ count: 10, reached: false, claimed: false });
        expect((await as(ashCookie).post('/game/pokedex-rewards/10/claim')).status).toBe(409);
        await User.updateOne({ _id: ash._id }, { capturedPokemons: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
        const claimed = await as(ashCookie).post('/game/pokedex-rewards/10/claim');
        expect(claimed.body.milestones[0]).toMatchObject({ reached: true, claimed: true });
        const user = await User.findById(ash._id);
        expect(user.money).toBe(2000);
        expect(user.items.get('great-ball')).toBe(5);
        expect((await as(ashCookie).post('/game/pokedex-rewards/10/claim')).status).toBe(409);
    });

    test('el panel programa eventos y los jugadores ven los activos y próximos', async () => {
        await createUser({ username: 'oak', role: 'admin' });
        const admin = as(await login('oak'));
        const hour = 3600e3;
        const res = await admin.post('/admin/events', {
            name: 'Finde x2', start: new Date(Date.now() - hour), end: new Date(Date.now() + hour), multipliers: { xp: 2 },
        });
        expect(res.status).toBe(201);
        expect((await admin.post('/admin/events', { name: 'Mal', start: new Date(), end: new Date(Date.now() - hour) })).status).toBe(400);
        expect((await admin.post('/admin/events', { name: 'Mal', start: new Date(), end: new Date(Date.now() + hour), species: ['agumon'] })).status).toBe(400);
        await admin.post('/admin/events', { name: 'Futuro', start: new Date(Date.now() + 48 * hour), end: new Date(Date.now() + 50 * hour) });
        const events = (await as(ashCookie).get('/game/events')).body;
        expect(events.map((e) => [e.name, e.active])).toEqual([['Finde x2', true], ['Futuro', false]]);
    });
});

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { api, createPokemon, createUser, login, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import pokemonController from '../src/controllers/pokemon/pokemonController.js';
import { PackType, rollPack, listPackTypes, pickPackSpecies } from '../src/packs.js';
import { todayKey } from '../src/missions.js';
import { resetSettingsCache } from '../src/settings.js';

let ash, cookie, adminCookie;
const as = (c, base = '/api') => ({
    get: (url) => api().get(base + url).set('Cookie', c),
    post: (url, body) => api().post(base + url).set('Cookie', c).send(body),
    put: (url, body) => api().put(base + url).set('Cookie', c).send(body),
    del: (url) => api().delete(base + url).set('Cookie', c),
});
const admin = () => as(adminCookie, '/api/admin');
const seq = (...values) => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };

beforeEach(async () => {
    ({ user: ash, cookie } = await userWithSession());
    await createUser({ username: 'oak', role: 'admin' });
    adminCookie = await login('oak');
});
afterEach(() => {
    jest.restoreAllMocks();
    resetSettingsCache();
});

describe('sobres', () => {
    test('los de serie existen; al cobrar una misión se gana uno y se abre con dinero y objetos', async () => {
        const types = await listPackTypes();
        expect(types.map((p) => p.key)).toEqual(expect.arrayContaining(['basico', 'plata', 'oro', 'planta', 'electrico', 'fuego', 'agua']));

        await createPokemon({ owner: ash });
        const doc = await User.findById(ash._id);
        doc.missions = { v: 2, date: todayKey(), list: [{ id: 'a', kind: 'capture', goal: 1, progress: 1, reward: { pack: 'basico' } }], offered: 1, completed: 0, rerollsUsed: 0, seq: 1 };
        await doc.save();
        const missions = (await as(cookie).get('/missions')).body;
        expect(missions.missions[0].rewardPack).toMatchObject({ key: 'basico', name: 'Sobre básico', tier: 'common' });
        await as(cookie).post('/missions/a/claim');
        expect((await as(cookie).get('/packs')).body).toEqual([expect.objectContaining({ key: 'basico', count: 1 })]);

        const before = (await User.findById(ash._id)).money;
        const opened = await as(cookie).post('/packs/basico/open');
        expect(opened.status).toBe(200);
        const money = opened.body.contents.find((c) => c.kind === 'money');
        expect(money.amount).toBeGreaterThanOrEqual(150);
        expect(money.amount).toBeLessThanOrEqual(300);
        const items = opened.body.contents.filter((c) => c.kind === 'item');
        expect(items.length).toBeGreaterThanOrEqual(1);
        const after = await User.findById(ash._id);
        expect(after.money).toBe(before + money.amount);
        for (const item of items) expect(after.items.get(item.key)).toBeGreaterThanOrEqual(item.qty);
        expect(opened.body.packs).toEqual([]);
        expect((await as(cookie).post('/packs/basico/open')).status).toBe(409);
    });

    test('pokemon del sobre: al equipo (o al PC), de los tipos del sobre; sin sitio, dinero', async () => {
        for (const [id, name, types, legend] of [[1, 'bulbasaur', ['grass', 'poison'], false], [43, 'oddish', ['grass', 'poison'], false], [4, 'charmander', ['fire'], false], [251, 'celebi', ['psychic', 'grass'], true]]) {
            await PokemonTemplate.create({ id: String(id), name, types });
            await SpeciesTemplate.create({ id, name, is_mythical: legend });
        }
        const grass = await PackType.findOne({ key: 'planta' }).lean() || (await listPackTypes()).find((p) => p.key === 'planta');
        // Nunca un legendario ni de otro tipo
        for (let i = 0; i < 12; i++) expect(['bulbasaur', 'oddish']).toContain(await pickPackSpecies(grass, {}, () => i / 12));

        await createPokemon({ owner: ash, level: 12 });
        const user = await User.findById(ash._id);
        jest.spyOn(pokemonController, 'getNewPokemon').mockImplementation(async (name, { level }) => createPokemon({ name, level, id: 1 }));
        const pack = { ...grass, pokemon: { ...grass.pokemon, chance: 100 }, draws: { min: 0, max: 0 } };
        const contents = await rollPack(pack, user, { random: seq(0, 0, 0, 0) });
        const mon = contents.find((c) => c.kind === 'pokemon');
        expect(mon).toMatchObject({ name: 'bulbasaur', where: 'team', level: 10 }); // 12 - 2 de diferencia
        expect(user.pokemons).toHaveLength(2);
        expect(String((await Pokemon.findById(user.pokemons[1])).owner)).toBe(String(ash._id));

        user.pokemons = Array(6).fill(user.pokemons[0]);
        user.savedPokemons = Array(60).fill(user.pokemons[0]); // PC lleno (60 sin medallas)
        const full = await rollPack(pack, user, { random: seq(0, 0, 0, 0) });
        expect(full.find((c) => c.kind === 'pokemon')).toMatchObject({ converted: 800 });
    });

    test('las MT de élite (las que no se venden) solo salen ya avanzada la región', async () => {
        const pack = { money: { min: 0, max: 0 }, draws: { min: 5, max: 5 },
            prizes: [{ item: 'tm-thunderbolt', min: 1, max: 1, weight: 100 }, { item: 'tm-dig', min: 1, max: 1, weight: 1 }] };
        const keys = async (user) => (await rollPack(pack, user, { apply: false, random: () => 0.1 })).map((c) => c.key);
        const badges = (n, region = 'auria') => Array.from({ length: n }, () => ({ region }));
        // Con 1 medalla: nunca Rayo (aunque pese 100 a 1)
        expect(await keys({ region: 'auria', badges: badges(1), champions: [] })).toEqual(['tm-dig']);
        // Con 5 medallas de la región en la que está, o con una Liga ganada, sí
        expect(await keys({ region: 'auria', badges: badges(5), champions: [] })).toEqual(['tm-thunderbolt']);
        expect(await keys({ region: 'brumaria', badges: badges(5, 'auria'), champions: [] })).toEqual(['tm-dig']);
        expect(await keys({ region: 'brumaria', badges: [], champions: ['auria'] })).toEqual(['tm-thunderbolt']);
    });

    test('el panel crea, edita, prueba, regala y borra sobres; y elige de dónde salen', async () => {
        const bad = await admin().post('/packs', { name: 'Malo', draws: { min: 1, max: 1 }, prizes: [{ item: 'no-existe', min: 1, max: 1, weight: 1 }] });
        expect(bad.status).toBe(400);
        const created = await admin().post('/packs', {
            name: 'Sobre Fantasma', tier: 'epic', color: '#6d28d9', icon: 'moon-stone',
            money: { min: 10, max: 20 }, draws: { min: 1, max: 1 },
            prizes: [{ item: 'awakening', min: 2, max: 2, weight: 1 }],
            pokemon: { chance: 0, source: 'types', types: ['ghost'] },
        });
        expect(created.status).toBe(201);
        expect(created.body.key).toBe('sobre-fantasma');
        expect(created.body.packs.find((p) => p.key === 'sobre-fantasma').odds).toEqual([{ item: 'awakening', chance: 1 }]);

        const sim = await admin().post('/packs/sobre-fantasma/simulate');
        expect(sim.body.contents).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'item', key: 'awakening', qty: 2 })]));
        expect((await User.findOne({ username: 'oak' })).items?.get('awakening')).toBeFalsy(); // probar no da nada

        expect((await admin().put('/packs/sobre-fantasma', { name: 'Sobre Fantasma', draws: { min: 0, max: 0 }, money: { min: 5, max: 5 } })).status).toBe(200);
        expect((await admin().post(`/users/${ash._id}/packs`, { pack: 'sobre-fantasma', count: 2 })).body.packs).toEqual({ 'sobre-fantasma': 2 });

        // Fuentes: el gimnasio da el nuevo; no se puede borrar mientras se use
        const sources = await admin().put('/packs/sources', { gym: 'sobre-fantasma' });
        expect(sources.body.sources.gym).toBe('sobre-fantasma');
        expect((await admin().put('/packs/sources', { gym: 'no-existe' })).status).toBe(400);
        expect((await admin().del('/packs/sobre-fantasma')).status).toBe(409);
        await admin().put('/packs/sources', { gym: 'oro' });
        expect((await admin().del('/packs/sobre-fantasma')).status).toBe(200);
        expect((await User.findById(ash._id)).packs).toEqual({});
    });

    test('las curas sueltas solo curan su estado', async () => {
        const mon = await createPokemon({ owner: ash });
        await createPokemon({ owner: ash });
        await Pokemon.updateOne({ _id: mon._id }, { status: 'burn' });
        await User.updateOne({ _id: ash._id }, { 'items.antidote': 1, 'items.burn-heal': 1 });
        expect((await as(cookie).post('/bag/use', { item: 'antidote', pokemonId: mon._id })).status).toBe(409);
        expect((await as(cookie).post('/bag/use', { item: 'burn-heal', pokemonId: mon._id })).body.pokemon.status).toBeNull();
    });
});

describe('pokemon de cualquier sitio', () => {
    test('solo de las generaciones de la región del jugador', async () => {
        const PokemonTemplate = (await import('../src/models/templates/pokemon.js')).default;
        const Zone = (await import('../src/models/templates/zone.js')).default;
        const { pickPackSpecies } = await import('../src/packs.js');
        await PokemonTemplate.create({ id: '19', name: 'rattata', types: ['normal'] });
        await PokemonTemplate.create({ id: '161', name: 'sentret', types: ['normal'] });
        await Zone.create({ name: 'Kanto', generations: [1] });
        const picks = new Set();
        for (const r of [0, 0.5, 0.99]) picks.add(await pickPackSpecies({ pokemon: { source: 'any' } }, {}, () => r));
        expect([...picks]).toEqual(['rattata']);
        await Zone.create({ name: 'Senda', generations: [2], region: 'brumaria' });
        // En Auria, solo de la 1ª aunque haya zonas de otras regiones; en Brumaria, de la 2ª
        expect(await pickPackSpecies({ pokemon: { source: 'any' } }, {}, () => 0.99)).toBe('rattata');
        expect(await pickPackSpecies({ pokemon: { source: 'any' } }, { region: 'brumaria' }, () => 0.99)).toBe('sentret');
    });
});

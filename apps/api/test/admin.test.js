import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, createUser, createType, login, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import Battle from '../src/models/battle.js';
import Gym from '../src/models/gym.js';
import Zone from '../src/models/templates/zone.js';
import Habitat from '../src/models/templates/habitat.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import { resetSettingsCache, getSettings } from '../src/settings.js';
import { wildLevelFor, highLevelIn, setRandom } from '../src/battle/service.js';

let adminCookie, oak;

beforeEach(async () => {
    oak = await createUser({ username: 'oak', role: 'admin' });
    adminCookie = await login('oak');
    await Habitat.create({ name: 'grassland', pokemon_species: [{ name: 'rattata' }, { name: 'pidgey' }] });
    for (const [id, name] of [[16, 'pidgey'], [19, 'rattata'], [74, 'geodude'], [95, 'onix']]) {
        await PokemonTemplate.create({ id: String(id), name, types: ['normal'] });
    }
});

afterEach(() => {
    resetSettingsCache();
    setRandom(null);
});

const as = (cookie) => ({
    get: (url) => api().get('/api/admin' + url).set('Cookie', cookie),
    post: (url, body) => api().post('/api/admin' + url).set('Cookie', cookie).send(body),
    put: (url, body) => api().put('/api/admin' + url).set('Cookie', cookie).send(body),
    patch: (url, body) => api().patch('/api/admin' + url).set('Cookie', cookie).send(body),
    del: (url) => api().delete('/api/admin' + url).set('Cookie', cookie),
});
const admin = () => as(adminCookie);

describe('acceso', () => {
    test('solo administradores; quitar el rol corta el acceso aunque la sesión siga abierta', async () => {
        const { cookie } = await userWithSession();
        expect((await as(cookie).get('/stats')).status).toBe(403);
        expect((await admin().get('/stats')).status).toBe(200);

        await User.updateOne({ _id: oak._id }, { role: 'user' });
        expect((await admin().get('/stats')).status).toBe(403);
    });
});

describe('zonas', () => {
    test('crear, validar, renombrar (mueve a los jugadores) y borrar', async () => {
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', order: 1 });
        const res = await admin().post('/zones', { name: 'Gruta', species: ['Geodude', 'onix'], requiredBadges: 1, wildLevel: { min: 12, max: 18 } });
        expect(res.status).toBe(201);
        const gruta = res.body.find((z) => z.name === 'Gruta');
        expect(gruta).toMatchObject({ species: ['geodude', 'onix'], requiredBadges: 1, order: 2, wildLevel: { min: 12, max: 18 } });

        expect((await admin().post('/zones', { name: 'gruta', habitat: 'grassland' })).status).toBe(409);
        expect((await admin().post('/zones', { name: 'Otra', species: ['mewtwo'] })).status).toBe(400);
        expect((await admin().post('/zones', { name: 'Otra', habitat: 'grassland', wildLevel: { min: 20, max: 10 } })).status).toBe(400);
        expect((await admin().post('/zones', { name: 'Otra' })).status).toBe(400);

        const ash = await createUser({ username: 'ash', zone: 'Gruta' });
        const renamed = await admin().put(`/zones/${gruta._id}`, { name: 'Gruta Cristalina' });
        expect(renamed.status).toBe(200);
        expect((await User.findById(ash._id)).zone).toBe('Gruta Cristalina');

        const llanuras = renamed.body.find((z) => z.name === 'Llanuras Doradas');
        expect((await admin().del(`/zones/${llanuras._id}`)).status).toBe(409); // es la zona inicial
        expect((await admin().del(`/zones/${gruta._id}`)).status).toBe(200);
        expect((await User.findById(ash._id)).zone).toBe('Llanuras Doradas');
    });

    test('orden: las zonas antiguas sin `order` cuentan como 0 y se pueden reordenar', async () => {
        // Insertadas a mano, como las de antes de existir el campo
        await Zone.collection.insertMany([{ name: 'A', habitat: 'grassland' }, { name: 'B', habitat: 'grassland' }, { name: 'C', habitat: 'grassland' }]);
        const b = await Zone.findOne({ name: 'B' });
        await b.save(); // guardarla le pone order: 0
        const names = async () => (await admin().get('/zones')).body.map((z) => z.name);
        expect(await names()).toEqual(['A', 'B', 'C']);

        const ids = (await admin().get('/zones')).body.map((z) => z._id);
        await admin().put('/zones/order', { ids: [ids[2], ids[0], ids[1]] });
        expect(await names()).toEqual(['C', 'A', 'B']);
    });

    test('generaciones, rareza y entrenadores de la zona', async () => {
        const res = await admin().post('/zones', {
            name: 'Ruta', habitat: 'grassland', generations: [1, 2], rarity: { pidgey: 'rare' },
            trainers: [{ title: 'Ornitóloga', name: 'Irene', species: ['pidgey'] }],
        });
        expect(res.status).toBe(201);
        const ruta = res.body.find((z) => z.name === 'Ruta');
        expect(ruta).toMatchObject({ generations: [1, 2], rarity: { pidgey: 'rare' }, trainers: [{ title: 'Ornitóloga', name: 'Irene', species: ['pidgey'] }] });
        expect(ruta.spawn.find((e) => e.name === 'pidgey')).toMatchObject({ rarity: 'rare', generation: 1 });
        // De día y de noche por separado (o que no salga)
        const edited = await admin().put(`/zones/${ruta._id}`, { timeRarity: { day: { rattata: 'none' }, night: { pidgey: 'very-rare' } } });
        const spawn = edited.body.find((z) => z.name === 'Ruta').spawn;
        expect(spawn.find((e) => e.name === 'rattata')).toMatchObject({ dayRarity: 'none', day: 0 });
        expect(spawn.find((e) => e.name === 'pidgey')).toMatchObject({ dayRarity: 'rare', nightRarity: 'very-rare' });
        expect((await admin().put(`/zones/${ruta._id}`, { timeRarity: { night: { pidgey: 'mythic' } } })).status).toBe(400);

        expect((await admin().post('/zones', { name: 'X', habitat: 'grassland', generations: [9] })).status).toBe(400);
        expect((await admin().post('/zones', { name: 'X', habitat: 'grassland', generations: [] })).status).toBe(400);
        expect((await admin().post('/zones', { name: 'X', habitat: 'grassland', rarity: { pidgey: 'epic' } })).status).toBe(400);
        expect((await admin().post('/zones', { name: 'X', habitat: 'grassland', trainers: [{ name: 'Sin pokemon', species: [] }] })).status).toBe(400);
        // Las zonas antiguas (sin generaciones) son de la 1ª
        const old = await Zone.collection.insertOne({ name: 'Vieja', habitat: 'grassland' });
        const list = (await admin().get('/zones')).body;
        expect(list.find((z) => String(z._id) === String(old.insertedId)).generations).toEqual([1]);
    });

        test('renombrar la zona inicial actualiza los ajustes', async () => {
        const zone = await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland' });
        await admin().put(`/zones/${zone._id}`, { name: 'Pradera' });
        expect(getSettings().startZone).toBe('Pradera');
    });

    test('requisitos de medallas y nivel: al cambiar de zona y en la lista del jugador', async () => {
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland' });
        await Zone.create({ name: 'Cima', habitat: 'grassland', requiredBadges: 1, requiredLevel: 25 });
        const { cookie } = await userWithSession();

        const zones = (await api().get('/api/zone').set('Cookie', cookie)).body;
        expect(zones.find((z) => z.name === 'Cima').lockedReason).toMatch(/nivel máximo 25/);
        expect(zones.find((z) => z.name === 'Llanuras Doradas').lockedReason).toBeNull();

        await User.updateOne({ username: 'ash' }, { maxLevel: 25 });
        const noBadge = await api().put('/api/user/zone').set('Cookie', cookie).send({ zone: 'Cima' });
        expect(noBadge.status).toBe(403);
        expect(noBadge.body.error).toMatch(/medalla/);

        await User.updateOne({ username: 'ash' }, { $push: { badges: { name: 'Roca' } } });
        expect((await api().put('/api/user/zone').set('Cookie', cookie).send({ zone: 'Cima' })).status).toBe(200);
    });

    test('nivel de los salvajes: rango fijo de la zona o según el equipo', () => {
        setRandom(() => 0.999);
        expect(wildLevelFor({ wildLevel: { min: 12, max: 18 } }, [{ level: 5 }])).toBe(18);
        expect(wildLevelFor({ wildLevel: { min: 30, max: null } }, [{ level: 5 }])).toBe(30);
        // Sin rango: de (nivel del gimnasio de la zona − 15) a tu nivel máximo, sin pasar de tu pokemon más alto, por igual
        expect(wildLevelFor({ wildLevel: { min: null, max: null } }, [{ level: 7 }])).toBe(7);
        expect(wildLevelFor(null, [{ level: 5 }, { level: 30 }], { story: 20, cap: 100 })).toBe(30);
        expect(wildLevelFor(null, [{ level: 40 }], { story: 20, cap: 100 })).toBe(40);
        expect(wildLevelFor(null, [{ level: 100 }], { story: 92, cap: 100 })).toBe(100);
        expect(wildLevelFor(null, [{ level: 50 }], { story: 20, cap: 42 })).toBe(42);
        setRandom(() => 0);
        expect(wildLevelFor({ wildLevel: { min: 12, max: 18 } }, [{ level: 5 }])).toBe(12);
        expect(wildLevelFor(null, [{ level: 100 }], { story: 92, cap: 100 })).toBe(77);
        expect(wildLevelFor(null, [{ level: 5 }], { story: 20, cap: 20 })).toBe(5);
        // Un equipo flojo en una zona avanzada: no le pasan por encima
        expect(wildLevelFor(null, [{ level: 10 }], { story: 40, cap: 40 })).toBe(10);
        // Los entrenadores, cargados hacia arriba: con 0,5 y 0,9 se queda el 0,9
        const rolls = [0.5, 0.9];
        setRandom(() => rolls.shift());
        expect(highLevelIn({ min: 77, max: 100 })).toBe(77 + Math.floor(0.9 * 24));
        // Por igual: con 0,5, a mitad del rango (77 a 100)
        setRandom(() => 0.5);
        expect(wildLevelFor(null, [{ level: 100 }], { story: 92, cap: 100 })).toBe(77 + Math.floor(0.5 * 24));
        setRandom(() => 0);
    });
});

describe('gimnasios', () => {
    test('crear unido a una zona, una zona solo tiene un gimnasio, editar y borrar', async () => {
        await createType('rock');
        const zone = await Zone.create({ name: 'Gruta', habitat: 'grassland' });
        const body = {
            name: 'Gimnasio Roca', maxLevel: 15, types: ['rock'], zone: String(zone._id),
            trainers: [{ name: 'Brock', pokemons: [{ id: 74, level: 12 }, { id: 95, level: 14 }] }],
        };
        const res = await admin().post('/gyms', body);
        expect(res.status).toBe(201);
        const gym = res.body[0];
        expect(gym).toMatchObject({ name: 'Gimnasio Roca', types: ['rock'], zone: { name: 'Gruta' } });
        expect(gym.trainers[0].pokemons).toEqual([{ id: 74, name: 'geodude', level: 12 }, { id: 95, name: 'onix', level: 14 }]);
        expect(String((await Zone.findById(zone._id)).gym)).toBe(String(gym._id));

        const otro = await admin().post('/gyms', { ...body, name: 'Otro' });
        expect(otro.status).toBe(409);
        expect(await Gym.countDocuments({ name: 'Otro' })).toBe(0);

        expect((await admin().post('/gyms', { name: 'Malo', trainers: [{ name: 'X', pokemons: [{ id: 999, level: 5 }] }] })).status).toBe(400);
        expect((await admin().post('/gyms', { name: 'Vacio', trainers: [{ name: 'X', pokemons: [] }] })).status).toBe(400);

        const edited = await admin().put(`/gyms/${gym._id}`, { ...body, maxLevel: 20, zone: null });
        expect(edited.body.find((g) => g._id === gym._id)).toMatchObject({ maxLevel: 20, zone: null });
        expect((await Zone.findById(zone._id)).gym).toBeUndefined();

        expect((await admin().del(`/gyms/${gym._id}`)).status).toBe(200);
        expect(await Gym.countDocuments({ name: 'Gimnasio Roca' })).toBe(0);
    });
});

describe('usuarios', () => {
    test('editar dinero, objetos, rol y medallas; no puede quitarse el rol a sí mismo', async () => {
        const ash = await createUser({ username: 'ash', badges: [{ name: 'Roca' }, { name: 'Cascada' }] });
        const badgeId = String(ash.badges[0]._id);
        const res = await admin().patch(`/users/${ash._id}`, { money: 5000, items: { 'ultra-ball': 3, potion: 0 }, role: 'admin', removeBadges: [badgeId] });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ money: 5000, items: { 'ultra-ball': 3 }, role: 'admin' });
        expect(res.body.badges.map((b) => b.name)).toEqual(['Cascada']);

        expect((await admin().patch(`/users/${ash._id}`, { items: { 'bola-inexistente': 1 } })).status).toBe(400);
        expect((await admin().patch(`/users/${ash._id}`, { maxLevel: 500 })).status).toBe(400);
        expect((await admin().patch(`/users/${oak._id}`, { role: 'user' })).status).toBe(409);
    });

    test('curar, cerrar combate atascado, liberar y borrar', async () => {
        const ash = await createUser({ username: 'ash' });
        const a = await createPokemon({ owner: ash, hp: 1 });
        const b = await createPokemon({ owner: ash, saved: true });
        const enemy = await createPokemon();
        await Battle.create({ user: ash._id, kind: 'wild', enemyTeam: [enemy._id] });

        const healed = await admin().post(`/users/${ash._id}/heal`);
        expect(healed.body.team[0].hp).toBe(healed.body.team[0].maxHp);
        expect(healed.body.activeBattle).toBeTruthy();

        const ended = await admin().post(`/users/${ash._id}/end-battle`);
        expect(ended.body.activeBattle).toBeNull();
        expect(await Pokemon.exists({ _id: enemy._id })).toBeNull();

        expect((await admin().del(`/users/${ash._id}/pokemons/${a._id}`)).status).toBe(409); // único del equipo
        const released = await admin().del(`/users/${ash._id}/pokemons/${b._id}`);
        expect(released.body.pc).toHaveLength(0);

        expect((await admin().del(`/users/${oak._id}`)).status).toBe(409);
        expect((await admin().del(`/users/${ash._id}`)).status).toBe(200);
        expect(await User.exists({ _id: ash._id })).toBeNull();
        expect(await Pokemon.countDocuments({ owner: ash._id })).toBe(0);
    });
});

describe('ajustes', () => {
    test('precios y objetos a la venta en la tienda', async () => {
        const res = await admin().put('/settings', { shop: { potion: { price: 50 }, 'ultra-ball': { enabled: false } } });
        expect(res.status).toBe(200);
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { money: 100 });

        const catalog = (await api().get('/api/shop').set('Cookie', cookie)).body;
        expect(catalog.find((i) => i.key === 'potion').price).toBe(50);
        expect(catalog.some((i) => i.key === 'ultra-ball')).toBe(false);

        expect((await api().post('/api/shop/buy').set('Cookie', cookie).send({ item: 'potion', quantity: 2 })).status).toBe(200);
        expect((await User.findById(user._id)).money).toBe(0);
        expect((await api().post('/api/shop/buy').set('Cookie', cookie).send({ item: 'ultra-ball' })).status).toBe(409);
    });

    test('valores iniciales de los usuarios nuevos y validación', async () => {
        await Zone.create({ name: 'Pradera', habitat: 'grassland' });
        const res = await admin().put('/settings', { startingMoney: 50, startingItems: { 'great-ball': 2 }, startZone: 'Pradera', startingMaxLevel: 15 });
        expect(res.status).toBe(200);
        await api().post('/api/user/register').send({ username: 'misty', password: 'starmie123', passwordConfirm: 'starmie123' });
        const misty = await User.findOne({ username: 'misty' });
        expect(misty).toMatchObject({ money: 50, zone: 'Pradera', maxLevel: 15 });
        expect(Object.fromEntries(misty.items)).toEqual({ 'great-ball': 2 });

        expect((await admin().put('/settings', { startZone: 'Atlantis' })).status).toBe(400);
        expect((await admin().put('/settings', { multipliers: { xp: 0 } })).status).toBe(400);
        expect((await admin().put('/settings', { startingItems: { 'bola-inexistente': 1 } })).status).toBe(400);
    });
});

describe('resumen y mantenimiento', () => {
    test('avisos de configuración y limpieza de pokemon huérfanos', async () => {
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland' });
        await Gym.create({ name: 'Vacío', maxLevel: 10, trainers: [] });
        const stats = (await admin().get('/stats')).body;
        expect(stats.warnings.map((w) => w.text).join('\n')).toMatch(/Vacío no tiene entrenadores/);

        const orphan = await createPokemon();
        const inBattle = await createPokemon();
        const ash = await createUser({ username: 'ash' });
        await Battle.create({ user: ash._id, kind: 'wild', enemyTeam: [inBattle._id] });
        expect((await admin().get('/maintenance')).body.orphans).toBe(1);

        const res = await admin().post('/maintenance/cleanup');
        expect(res.body.deletedPokemons).toBe(1);
        expect(await Pokemon.exists({ _id: orphan._id })).toBeNull();
        expect(await Pokemon.exists({ _id: inBattle._id })).toBeTruthy();
    });
});

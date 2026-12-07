import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createMove, createPokemon, createUser, login, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import Habitat from '../src/models/templates/habitat.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import Move from '../src/models/templates/move.js';
import { resetSettingsCache } from '../src/settings.js';

/** Objetos creados en el panel, vista previa de las zonas, fichas de movimientos y especies. */

let adminCookie, ash, ashCookie;
const as = (cookie, base = '/api') => ({
    get: (url) => api().get(base + url).set('Cookie', cookie),
    post: (url, body) => api().post(base + url).set('Cookie', cookie).send(body),
    put: (url, body) => api().put(base + url).set('Cookie', cookie).send(body),
    del: (url) => api().delete(base + url).set('Cookie', cookie),
});
const admin = () => as(adminCookie, '/api/admin');

beforeEach(async () => {
    await createUser({ username: 'oak', role: 'admin' });
    adminCookie = await login('oak');
    ({ user: ash, cookie: ashCookie } = await userWithSession());
});
afterEach(() => resetSettingsCache());

describe('objetos propios', () => {
    test('se crean con su efecto, icono y precio; se compran, se usan y se borran', async () => {
        expect((await admin().post('/items', { name: 'Mal', kind: 'evolve', icon: 'potion', price: 10 })).status).toBe(400);
        expect((await admin().post('/items', { name: 'Mal', kind: 'heal', icon: '../../etc', price: 10 })).status).toBe(400);
        const created = await admin().post('/items', { name: 'Elixir Total', kind: 'heal', amount: 0, cures: true, icon: 'full-restore', price: 900 });
        expect(created.status).toBe(201);
        const key = created.body.key;
        expect(key).toBe('custom-elixir-total');
        expect(created.body.items.find((i) => i.key === key)).toMatchObject({
            name: 'Elixir Total', kind: 'heal', icon: 'full-restore', price: 900, enabled: true, custom: true,
            description: 'Cura todos los PS y cualquier estado alterado.',
        });
        // Mismo nombre: otra clave
        expect((await admin().post('/items', { name: 'Elixir Total', kind: 'cure', icon: 'full-heal', price: 100 })).body.key).toBe('custom-elixir-total-2');

        // En la tienda, y se compra y se usa
        expect((await as(ashCookie).get('/shop')).body.map((i) => i.key)).toContain(key);
        await User.updateOne({ _id: ash._id }, { money: 5000 });
        expect((await as(ashCookie).post('/shop/buy', { item: key, quantity: 2 })).body.items[key]).toBe(2);
        const mon = await createPokemon({ owner: ash, hp: 3 });
        await Pokemon.updateOne({ _id: mon._id }, { status: 'poison' });
        const used = await as(ashCookie).post('/bag/use', { item: key, pokemonId: mon._id });
        expect(used.status).toBe(200);
        expect(used.body.pokemon).toMatchObject({ hp: mon.maxHp, status: null });
        expect(used.body.event).toMatchObject({ cured: true, amount: mon.maxHp - 3 });

        // Editar: deja de venderse, pero sigue en el catálogo completo (la mochila)
        expect((await admin().put(`/items/${key}`, { name: 'Elixir Total', kind: 'heal', amount: 100, icon: 'max-potion', price: 1200, enabled: false })).status).toBe(200);
        expect((await as(ashCookie).get('/shop')).body.map((i) => i.key)).not.toContain(key);
        expect((await as(ashCookie).get('/shop/items')).body.find((i) => i.key === key)).toMatchObject({ amount: 100, enabled: false, icon: 'max-potion' });
        // Los del juego no se editan ni se borran aquí
        expect((await admin().put('/items/potion', { name: 'x', kind: 'heal', icon: 'potion', price: 1 })).status).toBe(404);
        expect((await admin().del('/items/potion')).status).toBe(404);

        expect((await admin().del(`/items/${key}`)).status).toBe(200);
        expect((await as(ashCookie).get('/shop/items')).body.map((i) => i.key)).not.toContain(key);
        expect((await as(ashCookie).post('/bag/use', { item: key, pokemonId: mon._id })).status).toBe(400);
    });

    test('caramelo: sube niveles sin pasar del máximo del entrenador', async () => {
        const { body } = await admin().post('/items', { name: 'Caramelo', kind: 'level', levels: 3, icon: 'rare-candy', price: 1000 });
        await User.updateOne({ _id: ash._id }, { maxLevel: 7, [`items.${body.key}`]: 2 });
        const mon = await createPokemon({ owner: ash, level: 5 });
        const used = await as(ashCookie).post('/bag/use', { item: body.key, pokemonId: mon._id });
        expect(used.status).toBe(200);
        expect(used.body.event.events.filter((e) => e.type === 'level-up').map((e) => e.level)).toEqual([6, 7]);
        expect((await Pokemon.findById(mon._id)).level).toBe(7);
        expect((await as(ashCookie).post('/bag/use', { item: body.key, pokemonId: mon._id })).status).toBe(409);
        expect((await User.findById(ash._id)).items.get(body.key)).toBe(1);
    });
});

describe('vista previa de las zonas', () => {
    test('probabilidades de día y de noche sin guardar', async () => {
        await Habitat.create({ name: 'cave', pokemon_species: [{ name: 'zubat' }, { name: 'geodude' }, { name: 'sneasel' }] });
        for (const [id, name, types] of [[41, 'zubat', ['poison', 'flying']], [74, 'geodude', ['rock']], [215, 'sneasel', ['dark', 'ice']]]) {
            await PokemonTemplate.create({ id: String(id), name, types });
        }
        const only1 = (await admin().post('/zones/preview', { habitat: 'cave', generations: [1] })).body;
        expect(only1.spawn.map((e) => e.name)).toEqual(['zubat', 'geodude']);
        expect(['day', 'night']).toContain(only1.now);

        const both = (await admin().post('/zones/preview', { habitat: 'cave', generations: [1, 2], rarity: { geodude: 'rare' } })).body.spawn;
        const sneasel = both.find((e) => e.name === 'sneasel');
        expect(sneasel.night).toBeGreaterThan(sneasel.day); // siniestro: más de noche
        expect(both.find((e) => e.name === 'geodude').rarity).toBe('rare');
        for (const time of ['day', 'night']) expect(both.reduce((sum, e) => sum + e[time], 0)).toBeCloseTo(1);
        // Lista propia
        expect((await admin().post('/zones/preview', { species: ['geodude'], generations: [1] })).body.spawn.map((e) => e.name)).toEqual(['geodude']);
    });
});

describe('fichas de movimientos y especies', () => {
    test('datos, descripción guardada y efectos en castellano', async () => {
        await createMove({ name: 'growl', power: 0, es: 'Gruñido' });
        await Move.updateOne({ name: 'growl' }, {
            damage_class: { name: 'status' }, target: { name: 'all-opponents' }, description_es: 'Gruñe con dulzura.',
            stat_changes: [{ stat: { name: 'attack' }, change: -1 }],
            meta: { category: { name: 'net-good-stats' }, ailment: { name: 'none' }, ailment_chance: 0, stat_chance: 0 },
        });
        const res = await as(ashCookie).get('/game/moves/growl');
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ label: 'Gruñido', damageClass: 'status', description: 'Gruñe con dulzura.', effects: ['Baja el ataque del rival 1 nivel.'] });
        expect((await as(ashCookie).get('/game/moves/no-existe')).status).toBe(404);
    });

    test('los textos de "este movimiento no se puede usar" (juegos nuevos) no se usan como descripción', async () => {
        const { pickDescription } = await import('../src/battle/moveInfo.js');
        const es = (flavor_text) => ({ language: { name: 'es' }, flavor_text });
        expect(pickDescription([
            es('Lanza burbujas a los contrincantes y puede reducir su Velocidad.'),
            { language: { name: 'en' }, flavor_text: 'A spray of bubbles.' },
            es('Este movimiento no se puede usar, por lo que sería mejor olvidarlo, aunque eso implique que no se pueda recordar posteriormente.'),
        ])).toBe('Lanza burbujas a los contrincantes y puede reducir su Velocidad.');
        // Uno guardado con ese texto se vuelve a pedir (sin red, queda vacío en vez del texto malo)
        await createMove({ name: 'bubble', es: 'Burbuja' });
        await Move.updateOne({ name: 'bubble' }, { description_es: 'Este movimiento no se puede usar, por lo que sería mejor olvidarlo.' });
        expect((await as(ashCookie).get('/game/moves/bubble')).body.description).toBe('');
    });

    test('configuración: especies y generaciones', async () => {
        const { body } = await as(ashCookie).get('/game/config');
        expect(body.maxPokemon).toBe(386);
        expect(body.generations.map((g) => [g.first, g.last])).toEqual([[1, 151], [152, 251], [252, 386]]);
        // Para abrir la Pokédex por la región en la que se juega
        expect(body.generations.map((g) => g.region)).toEqual(['auria', 'brumaria', 'coralia']);
    });

    test('el resumen del panel cuenta las especies por generación y avisa si faltan', async () => {
        await PokemonTemplate.create({ id: '1', name: 'bulbasaur', types: ['grass'] });
        await PokemonTemplate.create({ id: '152', name: 'chikorita', types: ['grass'] });
        const { body } = await admin().get('/stats');
        expect(body.species).toMatchObject({ max: 386, downloaded: 2 });
        expect(body.species.generations.map((g) => [g.number, g.downloaded])).toEqual([[1, 1], [2, 1], [3, 0]]);
        expect(body.warnings.some((w) => w.section === 'species' && /Faltan 384/.test(w.text))).toBe(true);
    });
});

describe('orden de los movimientos', () => {
    test('se reordenan los mismos movimientos; otro jugador o una lista distinta no', async () => {
        const moves = [await createMove({ name: 'tackle' }), await createMove({ name: 'growl', power: 0 }), await createMove({ name: 'ember' })];
        const mon = await createPokemon({ owner: ash, moves });
        const ok = await as(ashCookie).put(`/user/pokemons/${mon._id}/moves`, { order: ['ember', 'tackle', 'growl'] });
        expect(ok.status).toBe(200);
        const after = await Pokemon.findById(mon._id).populate('activeMoves');
        expect(after.activeMoves.map((m) => m.name)).toEqual(['ember', 'tackle', 'growl']);

        expect((await as(ashCookie).put(`/user/pokemons/${mon._id}/moves`, { order: ['ember', 'tackle'] })).status).toBe(400);
        expect((await as(ashCookie).put(`/user/pokemons/${mon._id}/moves`, { order: ['ember', 'tackle', 'surf'] })).status).toBe(400);
        expect((await as(ashCookie).put(`/user/pokemons/${mon._id}/moves`, { order: ['ember', 'ember', 'growl'] })).status).toBe(400);
        await createUser({ username: 'gary' });
        expect((await as(await login('gary')).put(`/user/pokemons/${mon._id}/moves`, { order: ['tackle', 'growl', 'ember'] })).status).toBe(404);
    });
});

describe('imágenes de las zonas', () => {
    const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
    test('el panel sube PNG/JPG/WebP (por su contenido) y se sirven; se guardan día y noche en la zona', async () => {
        const up = await api().post('/api/admin/uploads').set('Cookie', adminCookie).set('Content-Type', 'image/png').send(PNG);
        expect(up.status).toBe(201);
        expect(up.body.url).toMatch(/^\/api\/uploads\/[a-z0-9]+-[a-f0-9]{16}\.png$/);
        const served = await api().get(up.body.url);
        expect(served.status).toBe(200);
        expect(served.headers['content-type']).toMatch(/image\/png/);
        expect(Buffer.compare(served.body, PNG)).toBe(0);

        // Un "PNG" que no lo es, otro tipo, o sin ser admin: no
        const fake = await api().post('/api/admin/uploads').set('Cookie', adminCookie).set('Content-Type', 'image/png').send(Buffer.from('<svg onload=alert(1)>aaaaaaaaaaaa'));
        expect(fake.status).toBe(400);
        expect((await api().post('/api/admin/uploads').set('Cookie', ashCookie).set('Content-Type', 'image/png').send(PNG)).status).toBe(403);
        for (const url of ['/api/uploads/../package.json', '/api/uploads/%2e%2e/package.json', '/api/uploads/..%2fpackage.json']) {
            const res = await api().get(url);
            expect([400, 403, 404]).toContain(res.status);
            expect(res.text).not.toMatch(/"dependencies"/);
        }
        expect((await api().get('/api/uploads/no-existe.png')).status).toBe(404);

        await Habitat.create({ name: 'grassland', pokemon_species: [{ name: 'rattata' }] });
        const zone = await admin().post('/zones', { name: 'Noche', habitat: 'grassland', image: up.body.url, nightImage: up.body.url });
        expect(zone.body.find((z) => z.name === 'Noche')).toMatchObject({ image: up.body.url, nightImage: up.body.url });
        expect((await admin().post('/zones', { name: 'Mala', habitat: 'grassland', nightImage: 'javascript:alert(1)' })).status).toBe(400);
    });
});

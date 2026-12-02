import { describe, test, expect, beforeEach } from '@jest/globals';
import { api, createMove, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';

/** MT (se gastan), MO (no se gastan) y Escama corazón (recordar movimientos). */

let ash, cookie;
const post = (url, body) => api().post('/api' + url).set('Cookie', cookie).send(body);
const get = (url) => api().get('/api' + url).set('Cookie', cookie);

beforeEach(async () => {
    ({ user: ash, cookie } = await userWithSession());
});

/** Pokemon con `known` movimientos activos que puede aprender `learnable` (por nivel o máquina). */
const monWith = async (known, learnable, level = 20) => {
    const moves = [];
    for (const name of known) moves.push(await createMove({ name }));
    const mon = await createPokemon({ owner: ash, level, moves });
    await Pokemon.updateOne({ _id: mon._id }, { moves: learnable });
    return mon;
};
const give = (items) => User.updateOne({ _id: ash._id }, { $set: Object.fromEntries(Object.entries(items).map(([k, v]) => [`items.${k}`, v])) });
const activeNames = async (id) => (await Pokemon.findById(id)).activeMoves.map((m) => m.name);

describe('MT y MO', () => {
    test('una MT enseña el movimiento si puede aprenderlo y se gasta', async () => {
        await createMove({ name: 'thunderbolt', power: 90 });
        const mon = await monWith(['tackle'], [{ name: 'thunderbolt', level: 0, method: 'machine' }]);
        await give({ 'tm-thunderbolt': 1 });
        const res = await post('/bag/use', { item: 'tm-thunderbolt', pokemonId: mon._id });
        expect(res.status).toBe(200);
        expect(res.body.event).toMatchObject({ type: 'learn', forgot: null });
        expect(await activeNames(mon._id)).toEqual(['tackle', 'thunderbolt']);
        expect(res.body.bag.items['tm-thunderbolt']).toBe(0);
    });

    test('no se puede usar en un pokemon que no lo aprende', async () => {
        const mon = await monWith(['tackle'], []);
        await give({ 'tm-thunderbolt': 1 });
        expect((await post('/bag/use', { item: 'tm-thunderbolt', pokemonId: mon._id })).status).toBe(409);
    });

    test('con cuatro movimientos hay que elegir cuál olvida; la MO no se gasta', async () => {
        await createMove({ name: 'surf', power: 90 });
        const mon = await monWith(['tackle', 'growl', 'scratch', 'leer'], [{ name: 'surf', level: 0, method: 'machine' }]);
        await give({ 'hm-surf': 1 });
        expect((await post('/bag/use', { item: 'hm-surf', pokemonId: mon._id })).status).toBe(409);
        const res = await post('/bag/use', { item: 'hm-surf', pokemonId: mon._id, forget: 'growl' });
        expect(res.status).toBe(200);
        expect(await activeNames(mon._id)).toEqual(['tackle', 'surf', 'scratch', 'leer']);
        expect(res.body.bag.items['hm-surf']).toBe(1);
    });
});

describe('Escama corazón', () => {
    test('lista y recuerda movimientos de nivel igual o inferior, y se gasta', async () => {
        await createMove({ name: 'vine-whip', power: 45 });
        const mon = await monWith(['tackle'], [
            { name: 'tackle', level: 1, method: 'level-up' },
            { name: 'vine-whip', level: 10, method: 'level-up' },
            { name: 'solar-beam', level: 40, method: 'level-up' },
            { name: 'cut', level: 0, method: 'machine' },
        ]);
        const list = await get(`/bag/relearn/${mon._id}`);
        expect(list.body.map((m) => m.name)).toEqual(['vine-whip']);

        await give({ 'heart-scale': 1 });
        expect((await post('/bag/use', { item: 'heart-scale', pokemonId: mon._id, move: 'solar-beam' })).status).toBe(409);
        const res = await post('/bag/use', { item: 'heart-scale', pokemonId: mon._id, move: 'vine-whip' });
        expect(res.status).toBe(200);
        expect(await activeNames(mon._id)).toEqual(['tackle', 'vine-whip']);
        expect(res.body.bag.items['heart-scale']).toBe(0);
    });
});

describe('objetos equipados', () => {
    test('equipar desde la mochila (el anterior vuelve), quitar, y la ficha trae la habilidad', async () => {
        const mon = await monWith(['tackle'], []);
        await Pokemon.updateOne({ _id: mon._id }, { ability: 'overgrow' });
        await give({ leftovers: 1, 'sitrus-berry': 1 });
        let res = await post('/bag/use', { item: 'leftovers', pokemonId: mon._id });
        expect(res.status).toBe(200);
        expect(res.body.event).toMatchObject({ type: 'equip', itemName: 'Restos', previous: null });
        expect(res.body.bag.items.leftovers).toBe(0);
        res = await post('/bag/use', { item: 'sitrus-berry', pokemonId: mon._id });
        expect(res.body.event.previous).toBe('Restos');
        expect(res.body.bag.items.leftovers).toBe(1);
        expect(res.body.pokemon).toMatchObject({ heldItem: 'sitrus-berry', abilityInfo: { name: 'overgrow', label: 'Espesura', active: true } });

        const removed = await api().delete(`/api/user/pokemons/${mon._id}/held`).set('Cookie', cookie);
        expect(removed.status).toBe(200);
        expect(removed.body.items['sitrus-berry']).toBe(1);
        expect((await Pokemon.findById(mon._id)).heldItem).toBeNull();
    });
});

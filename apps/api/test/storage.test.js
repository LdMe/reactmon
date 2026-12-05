import { describe, test, expect } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import { pcCapacity, nextBoxPrice } from '../src/storage.js';

const badges = (n) => Array.from({ length: n }, (_, i) => ({ name: `g${i}`, zone: 'z' }));

describe('capacidad del PC', () => {
    test('crece con las medallas hasta el máximo gratis y las cajas compradas van aparte', () => {
        expect(pcCapacity({ badges: [] })).toBe(60);
        expect(pcCapacity({ badges: badges(2) })).toBe(90);
        expect(pcCapacity({ badges: badges(20) })).toBe(180);
        expect(pcCapacity({ badges: badges(20), pcBoxes: 2 })).toBe(240);
    });

    test('cada caja cuesta el doble que la anterior y hay un máximo', () => {
        expect(nextBoxPrice({ pcBoxes: 0 })).toBe(2000);
        expect(nextBoxPrice({ pcBoxes: 2 })).toBe(8000);
        expect(nextBoxPrice({ pcBoxes: 4 })).toBeNull();
    });

    test('comprar una caja cobra y amplía el PC', async () => {
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { money: 2500 });
        const res = await api().post('/api/user/pc/boxes').set('Cookie', cookie);
        expect(res.status).toBe(200);
        expect(res.body.pc.capacity).toBe(90);
        expect(res.body.pc.nextBoxPrice).toBe(4000);
        expect(res.body.money).toBe(500);

        const poor = await api().post('/api/user/pc/boxes').set('Cookie', cookie);
        expect(poor.status).toBe(409);
        expect((await User.findById(user._id)).pcBoxes).toBe(1);
    });

    test('con el PC lleno no se puede guardar otro', async () => {
        const { user, cookie } = await userWithSession();
        const a = await createPokemon({ owner: user });
        await createPokemon({ owner: user });
        const filler = await Promise.all(Array.from({ length: 60 }, () => createPokemon({ owner: user, saved: true })));
        expect(filler).toHaveLength(60);
        const res = await api().post('/api/user/pokemons/pc').set('Cookie', cookie).send({ pokemon: String(a._id) });
        expect(res.body.error).toMatch(/lleno/);
    });
});

describe('listado del PC', () => {
    test('ligero por defecto (sin la lista de movimientos que puede aprender); completo con ?full=1', async () => {
        const { user, cookie } = await userWithSession();
        await createPokemon({ owner: user });
        const stored = await createPokemon({ owner: user, saved: true });
        await Pokemon.updateOne({ _id: stored._id }, { moves: [{ name: 'tackle', level: 1, method: 'level-up' }], evolutions: [{ name: 'rattata' }, { name: 'raticate' }] });

        const light = await api().get('/api/user/pokemons/pc').set('Cookie', cookie);
        expect(light.body[0].moves).toBeUndefined();
        expect(light.body[0].evolutions).toBeUndefined();
        expect(light.body[0]).toMatchObject({ canEvolve: true, legendary: false });
        expect(light.body[0].activeMoves[0].name).toBe('tackle');

        const full = await api().get('/api/user/pokemons/pc?full=1').set('Cookie', cookie);
        expect(full.body[0].moves).toHaveLength(1);
    });
});

describe('objetos de los pokemon del PC', () => {
    test('se puede quitar el objeto a uno del PC sin pasarlo al equipo', async () => {
        const { user, cookie } = await userWithSession();
        await createPokemon({ owner: user });
        const stored = await createPokemon({ owner: user, saved: true });
        await Pokemon.updateOne({ _id: stored._id }, { heldItem: 'leftovers' });
        const res = await api().delete(`/api/user/pokemons/${stored._id}/held`).set('Cookie', cookie);
        expect(res.status).toBe(200);
        expect(res.body.items.leftovers).toBe(1);
        expect((await Pokemon.findById(stored._id)).heldItem).toBeNull();
        expect((await User.findById(user._id)).savedPokemons.map(String)).toEqual([String(stored._id)]);
    });
});

describe('favoritos y soltar varios', () => {
    test('un favorito no se puede soltar', async () => {
        const { user, cookie } = await userWithSession();
        await createPokemon({ owner: user });
        const fav = await createPokemon({ owner: user, saved: true });
        const marked = await api().put(`/api/user/pokemons/${fav._id}/favorite`).set('Cookie', cookie).send({ favorite: true });
        expect(marked.body.favorite).toBe(true);

        const res = await api().delete(`/api/user/pokemons/${fav._id}`).set('Cookie', cookie);
        expect(res.body.error).toMatch(/favoritos/);
        expect(await Pokemon.findById(fav._id)).not.toBeNull();
    });

    test('no se puede marcar un pokemon de otro', async () => {
        const { user } = await userWithSession();
        const { cookie } = await userWithSession({ username: 'gary' });
        const theirs = await createPokemon({ owner: user, saved: true });
        const res = await api().put(`/api/user/pokemons/${theirs._id}/favorite`).set('Cookie', cookie).send({ favorite: true });
        expect(res.status).toBe(404);
    });

    test('soltar varios: suelta los del PC, se salta favoritos y los del equipo, y devuelve los objetos', async () => {
        const { user, cookie } = await userWithSession();
        const lead = await createPokemon({ owner: user });
        await createPokemon({ owner: user });
        const a = await createPokemon({ owner: user, saved: true });
        const b = await createPokemon({ owner: user, saved: true });
        const fav = await createPokemon({ owner: user, saved: true });
        await Pokemon.updateOne({ _id: fav._id }, { favorite: true });
        await Pokemon.updateOne({ _id: b._id }, { heldItem: 'leftovers' });

        const res = await api().post('/api/user/pokemons/pc/release').set('Cookie', cookie)
            .send({ ids: [a._id, b._id, fav._id, lead._id] });
        expect(res.status).toBe(200);
        expect(res.body.released).toBe(2);
        expect(res.body.skipped).toBe(2);
        const fresh = await User.findById(user._id);
        expect(fresh.savedPokemons.map(String)).toEqual([String(fav._id)]);
        expect(fresh.pokemons).toHaveLength(2);
        expect(fresh.items.get('leftovers')).toBe(1);
        expect(await Pokemon.findById(a._id)).toBeNull();
    });
});

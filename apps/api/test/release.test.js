import { describe, test, expect } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';

describe('soltar pokemon', () => {
    test('se puede soltar uno del PC sin sacarlo antes al equipo', async () => {
        const { user, cookie } = await userWithSession();
        await createPokemon({ owner: user });
        const stored = await createPokemon({ owner: user, saved: true, name: 'zubat', id: 41 });

        const res = await api().delete(`/api/user/pokemons/${stored._id}`).set('Cookie', cookie);
        expect(res.status).toBe(200);
        const fresh = await User.findById(user._id);
        expect(fresh.savedPokemons).toHaveLength(0);
        expect(fresh.pokemons).toHaveLength(1);
        expect(await Pokemon.findById(stored._id)).toBeNull();
    });

    test('el objeto equipado vuelve a la mochila', async () => {
        const { user, cookie } = await userWithSession();
        await createPokemon({ owner: user });
        const stored = await createPokemon({ owner: user, saved: true });
        await Pokemon.updateOne({ _id: stored._id }, { heldItem: 'leftovers' });

        await api().delete(`/api/user/pokemons/${stored._id}`).set('Cookie', cookie);
        const fresh = await User.findById(user._id);
        expect(fresh.items.get('leftovers')).toBe(1);
    });

    test('no se puede soltar el último del equipo', async () => {
        const { user, cookie } = await userWithSession();
        const only = await createPokemon({ owner: user });
        const res = await api().delete(`/api/user/pokemons/${only._id}`).set('Cookie', cookie);
        expect(res.body.error).toMatch(/último/);
        expect(await Pokemon.findById(only._id)).not.toBeNull();
    });

    test('no se pueden soltar pokemon de otro', async () => {
        const { user } = await userWithSession();
        const { cookie } = await userWithSession({ username: 'gary' });
        const theirs = await createPokemon({ owner: user, saved: true });
        const res = await api().delete(`/api/user/pokemons/${theirs._id}`).set('Cookie', cookie);
        expect(res.body.error).toBeTruthy();
        expect(await Pokemon.findById(theirs._id)).not.toBeNull();
    });
});

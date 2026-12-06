import { describe, test, expect } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import { registerCaught } from '../src/pokedex.js';

describe('evoluciones en la Pokédex', () => {
    test('la especie nueva se apunta como vista y capturada', () => {
        const user = { capturedPokemons: [25], seenPokemons: [25, 19] };
        registerCaught(user, [26, undefined]);
        expect(user.capturedPokemons).toEqual([25, 26]);
        expect(user.seenPokemons).toEqual([25, 19, 26]);
        // Sin cambios no se toca (Mongoose no lo vuelve a guardar)
        const before = user.capturedPokemons;
        registerCaught(user, [26]);
        expect(user.capturedPokemons).toBe(before);
    });

    test('al cargar el equipo y el PC se apuntan las especies que faltaran (evoluciones de antes)', async () => {
        const { user, cookie } = await userWithSession();
        await createPokemon({ owner: user, name: 'raichu', id: 26 });
        await createPokemon({ owner: user, saved: true, name: 'raticate', id: 20 });
        await User.updateOne({ _id: user._id }, { capturedPokemons: [25], seenPokemons: [25] });

        await api().get('/api/user/pokemons').set('Cookie', cookie);
        await api().get('/api/user/pokemons/pc').set('Cookie', cookie);
        const fresh = await User.findById(user._id);
        expect(fresh.capturedPokemons.map(Number).sort((a, b) => a - b)).toEqual([20, 25, 26]);
        expect(fresh.seenPokemons.map(Number).sort((a, b) => a - b)).toEqual([20, 25, 26]);
    });
});

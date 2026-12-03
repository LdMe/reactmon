import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { api, createMove, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import Battle from '../src/models/battle.js';
import evolutionController from '../src/controllers/pokemon/evolutionController.js';

/** Decidir un movimiento en mitad de un combate y a quién le sirve un objeto evolutivo. */

let ash, cookie;
const post = (url, body) => api().post('/api' + url).set('Cookie', cookie).send(body);
const get = (url) => api().get('/api' + url).set('Cookie', cookie);

beforeEach(async () => {
    ({ user: ash, cookie } = await userWithSession());
});
afterEach(() => jest.restoreAllMocks());

describe('Movimiento pendiente', () => {
    test('se puede decidir en mitad de un combate, y los PP del olvidado se borran', async () => {
        const moves = [];
        for (const name of ['tackle', 'growl', 'scratch', 'leer']) moves.push(await createMove({ name }));
        await createMove({ name: 'bite', power: 60 });
        const mon = await createPokemon({ owner: ash, level: 20, moves });
        await Pokemon.updateOne({ _id: mon._id }, { pendingMoves: ['bite'], movePp: { growl: 3 } });
        await User.updateOne({ _id: ash._id }, { pokemons: [mon._id] });
        const enemy = await createPokemon({ level: 5 });
        await Battle.create({ user: ash._id, kind: 'wild', enemyTeam: [enemy._id] });

        const res = await post(`/user/pokemons/${mon._id}/learn`, { move: 'bite', forget: 'growl' });
        expect(res.status).toBe(200);
        const after = await Pokemon.findById(mon._id);
        expect(after.activeMoves.map((m) => m.name)).toEqual(['tackle', 'bite', 'scratch', 'leer']);
        expect(after.pendingMoves).toEqual([]);
        expect(after.movePp.get('growl')).toBeUndefined();
    });
});

describe('Objetos evolutivos', () => {
    test('dice en qué evolucionaría cada pokemon del equipo', async () => {
        const vulpix = await createPokemon({ owner: ash, name: 'vulpix', id: 37 });
        const rattata = await createPokemon({ owner: ash });
        await User.updateOne({ _id: ash._id }, { pokemons: [vulpix._id, rattata._id] });
        jest.spyOn(evolutionController, 'getEvolutions').mockImplementation(async (p) => (p.name === 'vulpix'
            ? [{ name: 'vulpix', from: null }, { name: 'ninetales', from: 'vulpix', trigger: 'use-item', item: { name: 'fire-stone' } }]
            : [{ name: 'rattata', from: null }, { name: 'raticate', from: 'rattata', trigger: 'level-up', level: 20 }]));

        const res = await get('/bag/evolve-targets/fire-stone');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ [String(vulpix._id)]: 'ninetales', [String(rattata._id)]: null });
        expect((await get('/bag/evolve-targets/potion')).status).toBe(400);
    });
});

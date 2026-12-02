import { describe, test, expect, afterEach, jest } from '@jest/globals';
import { getMoveData } from '../src/controllers/pokemon/moveController.js';
import speciesController from '../src/controllers/pokemon/speciesController.js';
import { findOrCreate } from '../src/controllers/pokemon/utils.js';
import { api, userWithSession } from './helpers/factories.js';
import Move from '../src/models/templates/move.js';
import Type from '../src/models/templates/type.js';
import SpeciesTemplate from '../src/models/templates/species.js';

/**
 * Varias peticiones a la vez que necesitan el mismo dato de PokeAPI (los tres iniciales aprenden
 * Placaje): se crea una sola vez y todas reciben el mismo documento, sin error de clave duplicada.
 */

const realFetch = global.fetch;
afterEach(() => { global.fetch = realFetch; });

/** PokeAPI simulada, con retraso para que las peticiones se solapen. */
const fakePokeApi = (responses) => {
    global.fetch = jest.fn(async (url) => {
        await new Promise((r) => setTimeout(r, 30));
        const key = Object.keys(responses).find((k) => String(url).endsWith(k));
        return { json: async () => structuredClone(responses[key]) };
    });
};
const emptyRelations = { double_damage_to: [], half_damage_to: [], no_damage_to: [], double_damage_from: [], half_damage_from: [], no_damage_from: [] };

describe('datos de PokeAPI pedidos a la vez', () => {
    test('el mismo movimiento pedido tres veces a la vez se crea una sola vez', async () => {
        fakePokeApi({
            '/move/tackle': { name: 'tackle', power: 40, accuracy: 100, pp: 35, priority: 0, damage_class: { name: 'physical' }, type: { name: 'normal', url: '' }, meta: null },
            '/type/normal': { name: 'normal', damage_relations: emptyRelations },
        });
        const results = await Promise.all([1, 2, 3].map(() => getMoveData({ name: 'tackle' })));
        expect(results.every(Boolean)).toBe(true);
        expect(new Set(results.map((m) => String(m._id))).size).toBe(1);
        expect(await Move.countDocuments({ name: 'tackle' })).toBe(1);
        expect(await Type.countDocuments({ name: 'normal' })).toBe(1);
    });

    test('la especie se guarda (antes no se esperaba) y se devuelve con su _id', async () => {
        fakePokeApi({ '/pokemon-species/1': { id: 1, name: 'bulbasaur', habitat: { name: 'grassland' }, capture_rate: 45 } });
        const results = await Promise.all([1, 2].map(() => speciesController.getSpecies(1)));
        expect(results[0]._id).toBeDefined();
        expect(String(results[0]._id)).toBe(String(results[1]._id));
        expect(await SpeciesTemplate.countDocuments({ id: 1 })).toBe(1);
    });

    test('si otro proceso lo guardó antes (clave duplicada), se devuelve el que ya existe', async () => {
        // El índice único tiene que existir ya (en una BD recién creada se construye en segundo plano)
        await Move.init();
        await createExisting();
        let tries = 0;
        const doc = await findOrCreate('move:growl',
            () => (tries++ === 0 ? null : Move.findOne({ name: 'growl' })),
            () => Move.create({ name: 'growl' }));
        expect(doc.name).toBe('growl');
        expect(await Move.countDocuments({ name: 'growl' })).toBe(1);
    });
});

const createExisting = () => Move.create({ name: 'growl' });

describe('ficha de un movimiento que aún no está guardado (MT que nadie ha aprendido)', () => {
    test('se descarga de PokeAPI y se devuelve; uno que no existe da 404', async () => {
        fakePokeApi({
            '/move/thunderbolt': { name: 'thunderbolt', power: 90, accuracy: 100, pp: 15, priority: 0, damage_class: { name: 'special' }, type: { name: 'electric', url: '' }, meta: null, names: [{ language: { name: 'es' }, name: 'Rayo' }], flavor_text_entries: [] },
            '/type/electric': { name: 'electric', damage_relations: emptyRelations },
            '/move/no-existe': { detail: 'Not found' },
        });
        const { cookie } = await userWithSession();
        const res = await api().get('/api/game/moves/thunderbolt').set('Cookie', cookie);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ name: 'thunderbolt', label: 'Rayo', power: 90, type: 'electric' });
        expect(await Move.countDocuments({ name: 'thunderbolt' })).toBe(1);
        expect((await api().get('/api/game/moves/no-existe').set('Cookie', cookie)).status).toBe(404);
    });
});

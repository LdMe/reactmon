import { describe, test, expect, beforeEach } from '@jest/globals';
import { api, userWithSession } from './helpers/factories.js';
import Zone from '../src/models/templates/zone.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import User from '../src/models/user.js';
import { markSeenAt } from '../src/pokedex.js';

const NOON = new Date('2026-06-01T12:00:00+02:00');
const MIDNIGHT = new Date('2026-06-01T23:30:00+02:00');

beforeEach(async () => {
    for (const [id, name] of [[16, 'pidgey'], [92, 'gastly']]) {
        await PokemonTemplate.create({ id: String(id), name, types: ['normal'] });
        await SpeciesTemplate.create({ id, name, capture_rate: 255 });
    }
});

describe('dónde se ha visto cada especie', () => {
    test('se apunta la zona y el momento del día, sin repetir', () => {
        const user = {};
        markSeenAt(user, { id: 16 }, 'Llanuras', NOON);
        markSeenAt(user, { id: 16 }, 'Llanuras', NOON);
        markSeenAt(user, { id: 16 }, 'Llanuras', MIDNIGHT);
        markSeenAt(user, { id: 16 }, 'Bosque', NOON);
        expect(user.seenAt).toEqual({ 16: { Llanuras: ['day', 'night'], Bosque: ['day'] } });
    });

    test('solo enseña las zonas vistas y dice si sigue saliendo ahí', async () => {
        await Zone.create({ name: 'Llanuras', order: 1, pokemon_species: [{ name: 'pidgey' }] });
        await Zone.create({ name: 'Bosque', order: 2, pokemon_species: [{ name: 'gastly' }] });
        await Zone.create({ name: 'Cueva', order: 3, pokemon_species: [{ name: 'pidgey' }] });
        const { user, cookie } = await userWithSession();
        // Visto en Llanuras (sale) y en Bosque (ya no sale: un evento o el panel lo quitó); en Cueva no lo ha visto
        await User.updateOne({ _id: user._id }, { seenAt: { 16: { Bosque: ['night'], Llanuras: ['day'] } } });

        const res = await api().get('/api/game/pokedex/16/locations').set('Cookie', cookie);
        expect(res.status).toBe(200);
        expect(res.body).toEqual([
            { zone: 'Llanuras', order: 1, seen: ['day'], available: true, times: ['day', 'night'] },
            { zone: 'Bosque', order: 2, seen: ['night'], available: false, times: [] },
        ]);

        const none = await api().get('/api/game/pokedex/92/locations').set('Cookie', cookie);
        expect(none.body).toEqual([]);
    });
});

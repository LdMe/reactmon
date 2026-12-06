import { describe, test, expect } from '@jest/globals';
import { api, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Zone from '../src/models/templates/zone.js';
import Gym from '../src/models/gym.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import { timeFor, takeNextWild } from '../src/testMode.js';
import { timeOfDay } from '../src/config/pokemon.js';

const admin = () => userWithSession({ role: 'admin' });

describe('modo prueba del admin', () => {
    test('la hora forzada solo vale para admins', () => {
        expect(timeFor({ role: 'admin', debug: { time: 'night' } })).toBe('night');
        expect(timeFor({ role: 'user', debug: { time: 'night' } })).toBe(timeOfDay());
        expect(timeFor({ role: 'admin', debug: { time: null } })).toBe(timeOfDay());
    });

    test('el próximo salvaje se usa una vez', () => {
        const user = { role: 'admin', debug: { nextWild: { species: 'pidgey', shiny: true } }, markModified() {} };
        expect(takeNextWild(user)).toEqual({ species: 'pidgey', shiny: true });
        expect(takeNextWild(user)).toBeNull();
        expect(takeNextWild({ role: 'user', debug: { nextWild: { species: 'pidgey' } }, markModified() {} })).toBeNull();
    });

    test('un jugador normal no puede usarlo', async () => {
        const { cookie } = await userWithSession();
        expect((await api().put('/api/admin/testing/time').set('Cookie', cookie).send({ time: 'night' })).status).toBe(403);
    });

    test('hora, próximo salvaje, medallas, aspectos y recursos', async () => {
        const { user, cookie } = await admin();
        const time = await api().put('/api/admin/testing/time').set('Cookie', cookie).send({ time: 'night' });
        expect(time.status).toBe(200);
        expect(time.body.time).toBe('night');

        await PokemonTemplate.create({ id: '16', name: 'pidgey', types: ['normal'] });
        const next = await api().put('/api/admin/testing/next-wild').set('Cookie', cookie).send({ species: 'Pidgey', shiny: true });
        expect(next.body.nextWild).toEqual({ species: 'pidgey', shiny: true });
        expect((await api().put('/api/admin/testing/next-wild').set('Cookie', cookie).send({ species: 'nada' })).status).toBe(400);

        const gym = await Gym.create({ name: 'Gimnasio Uno' });
        const league = await Gym.create({ name: 'Liga', league: true });
        await Zone.create({ name: 'Llanuras', region: 'auria', gym: gym._id });
        await Zone.create({ name: 'Meseta', region: 'auria', gym: league._id });
        await api().post('/api/admin/testing/region').set('Cookie', cookie).send({ champion: true });
        let fresh = await User.findById(user._id);
        expect(fresh.badges.map((b) => b.name)).toEqual(['Gimnasio Uno']);
        expect(fresh.champions).toEqual(['auria']);

        await api().post('/api/admin/testing/styles').set('Cookie', cookie);
        await api().post('/api/admin/testing/resources').set('Cookie', cookie).send({ money: 1000, items: 5 });
        fresh = await User.findById(user._id);
        expect(fresh.wardrobe.length).toBeGreaterThan(10);
        expect(fresh.items.get('poke-ball')).toBeGreaterThanOrEqual(5);
        expect(fresh.money).toBeGreaterThanOrEqual(1000);

        expect((await api().post('/api/admin/testing/weaken').set('Cookie', cookie)).status).toBe(409);
        expect((await api().post('/api/admin/testing/hatch').set('Cookie', cookie)).status).toBe(409);
    });
});

import { describe, test, expect } from '@jest/globals';
import { api, userWithSession, createPokemon, createMove } from './helpers/factories.js';
import Pokemon from '../src/models/pokemon.js';
import { setTestPokemonGenerator } from '../src/testing.js';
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
        expect(next.body.nextWild).toEqual({ species: 'pidgey', shiny: true, level: null, moves: [] });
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

    test('pokemon a medida: especie, nivel, shiny, sexo, objeto y movimientos', async () => {
        const { user, cookie } = await admin();
        await PokemonTemplate.create({ id: '25', name: 'pikachu', types: ['electric'] });
        const thunder = await createMove({ name: 'thunder-wave', power: 0, es: 'Onda Trueno' });
        let options = null;
        setTestPokemonGenerator(async (name, opts) => { options = opts; return createPokemon({ name, id: 25, level: opts.level }); });
        try {
            const res = await api().post('/api/admin/testing/pokemon').set('Cookie', cookie)
                .send({ species: 'Pikachu', level: 150, shiny: true, gender: 'female', heldItem: 'leftovers', moves: ['onda trueno', ''] });
            expect(res.status).toBe(200);
            expect(res.body.added).toMatchObject({ name: 'pikachu', level: 100, where: 'team' });
            expect(options).toMatchObject({ exact: true, shinyChance: 1, activeMoves: [{ name: thunder.name }] });
            const fresh = await User.findById(user._id);
            const mine = await Pokemon.findById(fresh.pokemons.at(-1));
            expect(mine).toMatchObject({ gender: 'female', heldItem: 'leftovers' });
            expect(String(mine.owner)).toBe(String(user._id));
            expect((await api().post('/api/admin/testing/pokemon').set('Cookie', cookie).send({ species: 'pikachu', heldItem: 'nada' })).status).toBe(400);
        } finally {
            setTestPokemonGenerator(null);
        }
    });

    test('editar un pokemon del equipo y curar el equipo', async () => {
        const { user, cookie } = await admin();
        const mine = await createPokemon({ owner: user, level: 5, hp: 1 });
        await createMove({ name: 'scratch', es: 'Arañazo' });
        const team = await api().get('/api/admin/testing/team').set('Cookie', cookie);
        expect(team.body[0]).toMatchObject({ name: 'rattata', level: 5, moves: [{ name: 'tackle' }] });

        const res = await api().patch(`/api/admin/testing/pokemon/${mine._id}`).set('Cookie', cookie)
            .send({ level: 40, moves: ['Arañazo', 'tackle'], heldItem: 'leftovers', gender: 'male' });
        expect(res.status).toBe(200);
        const edited = await Pokemon.findById(mine._id).populate('activeMoves');
        expect(edited.level).toBe(40);
        expect(edited.hp).toBe(edited.maxHp);
        expect(edited.maxHp).toBeGreaterThan(mine.maxHp);
        expect(edited.activeMoves.map((m) => m.name)).toEqual(['scratch', 'tackle']);
        expect(edited).toMatchObject({ heldItem: 'leftovers', gender: 'male' });
        expect((await api().patch(`/api/admin/testing/pokemon/${mine._id}`).set('Cookie', cookie).send({ moves: [] })).status).toBe(400);

        await Pokemon.updateOne({ _id: mine._id }, { $set: { hp: 1, status: 'burn' } });
        await api().post('/api/admin/testing/heal').set('Cookie', cookie);
        const healed = await Pokemon.findById(mine._id);
        expect(healed.hp).toBe(healed.maxHp);
        expect(healed.status).toBeNull();
    });
});

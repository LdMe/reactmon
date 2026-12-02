import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import { setGenerators, setRandom } from '../src/battle/service.js';
import { todayKey, trackMissions, generateMissions } from '../src/missions.js';

let cookie, user;
const get = () => api().get('/api/missions').set('Cookie', cookie);

beforeEach(async () => {
    ({ user, cookie } = await userWithSession());
});
afterEach(() => {
    setGenerators(null);
    setRandom(null);
});

describe('misiones diarias', () => {
    test('tres misiones distintas al día; al día siguiente, nuevas', async () => {
        const res = await get();
        expect(res.status).toBe(200);
        expect(res.body.date).toBe(todayKey());
        expect(res.body.missions).toHaveLength(3);
        expect(new Set(res.body.missions.map((m) => m.kind)).size).toBe(3);
        expect(res.body.missions[0].title).toEqual(expect.any(String));
        // Mismo día: las mismas
        expect((await get()).body.missions.map((m) => m.id)).toEqual(res.body.missions.map((m) => m.id));
        await User.updateOne({ _id: user._id }, { $set: { 'missions.date': '2000-01-01' } });
        expect((await get()).body.date).toBe(todayKey());
    });

    test('los combates las hacen avanzar y la recompensa se cobra una vez', async () => {
        const doc = await User.findById(user._id);
        doc.missions = { date: todayKey(), list: [
            { id: 'a', kind: 'defeat-type', type: 'water', goal: 1, progress: 0, reward: { money: 500, items: { 'ultra-ball': 2 } }, claimed: false },
            { id: 'b', kind: 'win-battles', goal: 2, progress: 0, reward: { money: 100 }, claimed: false },
        ] };
        await doc.save();

        // Combate real: rival de agua con 1 PS
        await createPokemon({ owner: user, level: 10, baseStat: 80 });
        setGenerators({ random: (level) => createPokemon({ level, hp: 1, name: 'psyduck', id: 54 }).then(async (p) => { p.types = [{ name: 'water' }]; return p.save(); }) });
        setRandom(() => 0.5);
        const start = await api().post('/api/battle/wild').set('Cookie', cookie);
        const turn = await api().post(`/api/battle/${start.body.battle._id}/action`).set('Cookie', cookie).send({ type: 'move', moveIndex: 0 });
        expect(turn.body.events).toContainEqual(expect.objectContaining({ type: 'mission', title: 'Derrota 1 pokemon de tipo agua' }));

        const list = (await get()).body.missions;
        expect(list.find((m) => m.id === 'a')).toMatchObject({ progress: 1, done: true });
        expect(list.find((m) => m.id === 'b')).toMatchObject({ progress: 1, done: false });

        const before = (await User.findById(user._id)).money;
        expect((await api().post('/api/missions/b/claim').set('Cookie', cookie)).status).toBe(409);
        const claimed = await api().post('/api/missions/a/claim').set('Cookie', cookie);
        expect(claimed.status).toBe(200);
        const after = await User.findById(user._id);
        expect(after.money).toBe(before + 500);
        expect(after.items.get('ultra-ball')).toBe(2);
        expect((await api().post('/api/missions/a/claim').set('Cookie', cookie)).status).toBe(409);
    });

    test('capturar cuenta para las de captura (con tipo)', () => {
        const u = { maxLevel: 10, missions: { date: todayKey(), list: [{ id: 'c', kind: 'capture-type', type: 'grass', goal: 1, progress: 0, reward: { money: 1 } }] } };
        expect(trackMissions(u, [{ what: 'capture', types: ['fire'] }])).toEqual([]);
        expect(trackMissions(u, [{ what: 'capture', types: ['grass', 'poison'] }])).toEqual(['Captura un pokemon de tipo planta']);
    });

    test('las recompensas crecen con el nivel del jugador', () => {
        const low = generateMissions({ maxLevel: 10 }, () => 0.1);
        const high = generateMissions({ maxLevel: 50 }, () => 0.1);
        expect(high[0].reward.money).toBeGreaterThan(low[0].reward.money * 3);
    });
});

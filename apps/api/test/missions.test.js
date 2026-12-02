import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, createUser, login, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import { setGenerators, setRandom } from '../src/battle/service.js';
import { todayKey, trackMissions, generateMission, happeningsFromEvents } from '../src/missions.js';
import { resetSettingsCache } from '../src/settings.js';

let cookie, user;
const get = () => api().get('/api/missions').set('Cookie', cookie);
const post = (url, body) => api().post('/api/missions' + url).set('Cookie', cookie).send(body);
const state = (list, extra = {}) => ({ v: 2, date: todayKey(), list, offered: list.length, completed: 0, rerollsUsed: 0, seq: list.length, ...extra });

beforeEach(async () => {
    ({ user, cookie } = await userWithSession());
});
afterEach(() => {
    setGenerators(null);
    setRandom(null);
    resetSettingsCache();
});

describe('misiones diarias', () => {
    test('tres activas y distintas; al día siguiente (o con el formato antiguo), nuevas', async () => {
        const res = await get();
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ date: todayKey(), completed: 0, dailyMax: 30, remaining: 27, rerollsLeft: 3 });
        expect(res.body.missions).toHaveLength(3);
        expect(new Set(res.body.missions.map((m) => m.kind)).size).toBe(3);
        expect(res.body.missions[0].title).toEqual(expect.any(String));
        // Los desactivados por defecto (gimnasio, estadio) no salen
        expect(res.body.missions.map((m) => m.kind)).not.toEqual(expect.arrayContaining(['win-gym']));
        expect((await get()).body.missions.map((m) => m.id)).toEqual(res.body.missions.map((m) => m.id));
        await User.updateOne({ _id: user._id }, { $set: { 'missions.date': '2000-01-01' } });
        expect((await get()).body.date).toBe(todayKey());
        // Formato antiguo (sin v: 2): se cambia por el nuevo
        await User.updateOne({ _id: user._id }, { $set: { missions: { date: todayKey(), list: [{ id: 'x', kind: 'capture', goal: 1, progress: 0, reward: { money: 1 }, claimed: false }] } } });
        expect((await get()).body.missions).toHaveLength(3);
    });

    test('los combates las hacen avanzar; al cobrar una desaparece y sale otra', async () => {
        const doc = await User.findById(user._id);
        doc.missions = state([
            { id: 'a', kind: 'defeat-type', type: 'water', goal: 1, progress: 0, reward: { money: 500, items: { 'ultra-ball': 2 } } },
            { id: 'b', kind: 'win-battles', goal: 2, progress: 0, reward: { money: 100 } },
            { id: 'c', kind: 'level-up', goal: 50, progress: 0, reward: { money: 100 } },
        ]);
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
        expect((await post('/b/claim')).status).toBe(409);
        const claimed = await post('/a/claim');
        expect(claimed.status).toBe(200);
        expect(claimed.body.missions.map((m) => m.id)).not.toContain('a');
        expect(claimed.body.missions).toHaveLength(3); // ha salido otra
        expect(claimed.body).toMatchObject({ completed: 1, remaining: 26 });
        const after = await User.findById(user._id);
        expect(after.money).toBe(before + 500);
        expect(after.items.get('ultra-ball')).toBe(2);
        expect((await post('/a/claim')).status).toBe(404);
    });

    test('máximo diario: cuando se acaban, no salen más', async () => {
        const doc = await User.findById(user._id);
        doc.missions = state([{ id: 'a', kind: 'capture', goal: 1, progress: 1, reward: { money: 10 } }], { offered: 30 });
        await doc.save();
        const res = await post('/a/claim');
        expect(res.body).toMatchObject({ missions: [], remaining: 0, completed: 1 });
    });

    test('descartes: cambian una sin completar por otra; con límite diario', async () => {
        const first = (await get()).body;
        const target = first.missions[0];
        const res = await post(`/${target.id}/reroll`);
        expect(res.status).toBe(200);
        expect(res.body.missions.map((m) => m.id)).not.toContain(target.id);
        expect(res.body.missions).toHaveLength(3);
        expect(res.body).toMatchObject({ rerollsLeft: 2, remaining: first.remaining }); // no gasta del máximo
        await post(`/${res.body.missions[0].id}/reroll`);
        const third = await post(`/${(await get()).body.missions[0].id}/reroll`);
        expect(third.body.rerollsLeft).toBe(0);
        expect((await post(`/${third.body.missions[0].id}/reroll`)).status).toBe(409);
        // Una completada no se descarta
        const doc = await User.findById(user._id);
        doc.missions.list[0].progress = doc.missions.list[0].goal;
        doc.markModified('missions');
        await doc.save();
        expect((await post(`/${doc.missions.list[0].id}/reroll`)).body.error).toMatch(/c[óo]brala/);
    });

    test('capturar cuenta para las de captura (con tipo y con zona); la racha de la Torre es absoluta', () => {
        const u = { maxLevel: 10, missions: state([
            { id: 'c', kind: 'capture-type', type: 'grass', goal: 1, progress: 0, reward: { money: 1 } },
            { id: 'z', kind: 'capture-zone', zone: 'Bosque', goal: 2, progress: 0, reward: { money: 1 } },
            { id: 't', kind: 'tower-streak', goal: 4, progress: 0, reward: { money: 1 } },
        ]) };
        expect(trackMissions(u, [{ what: 'capture', types: ['fire'], zone: 'Costa' }])).toEqual([]);
        expect(trackMissions(u, [{ what: 'capture', types: ['grass', 'poison'], zone: 'Bosque' }])).toEqual(['Captura un pokemon de tipo planta']);
        expect(u.missions.list[1].progress).toBe(1);
        trackMissions(u, [{ what: 'tower', streak: 2 }]);
        trackMissions(u, [{ what: 'tower', streak: 1 }]);
        expect(u.missions.list[2].progress).toBe(2);
        expect(trackMissions(u, [{ what: 'tower', streak: 4 }])).toEqual(['Llega a una racha de 4 en la Torre']);
    });

    test('niveles, evoluciones y huevos salen de los eventos', () => {
        expect(happeningsFromEvents([{ type: 'level-up' }, { type: 'level-up' }, { type: 'evolve' }, { type: 'hatch' }, { type: 'badge' }])).toEqual([
            { what: 'level-up', count: 2 }, { what: 'evolve', count: 1 }, { what: 'hatch', count: 1 }, { what: 'gym' },
        ]);
    });

    test('la recompensa es un sobre, mejor cuanto más misiones se han completado hoy; el objetivo también crece', () => {
        const early = generateMission({ maxLevel: 10 }, { random: () => 0.1 });
        expect(early.reward).toEqual({ pack: 'basico' });
        expect(generateMission({ maxLevel: 10 }, { random: () => 0.1, level: 6 }).reward).toEqual({ pack: 'plata' });
        const late = generateMission({ maxLevel: 10 }, { random: () => 0.1, level: 18 });
        expect(late.reward).toEqual({ pack: 'oro' });
        expect(late.kind).toBe(early.kind);
        expect(late.goal).toBeGreaterThan(early.goal);
    });
});

describe('misiones en el panel', () => {
    test('se ven los tipos; se activan, desactivan y cambian sus números', async () => {
        await createUser({ username: 'oak', role: 'admin' });
        const admin = await login('oak');
        const res = await api().get('/api/admin/missions').set('Cookie', admin);
        expect(res.body).toMatchObject({ dailyMax: 30, active: 3, rerolls: 3 });
        expect(res.body.kindList.find((k) => k.key === 'win-gym')).toMatchObject({ enabled: false, label: 'Ganar un gimnasio' });
        expect(res.body.kindList.find((k) => k.key === 'capture').example).toBe('Captura 3 pokemon');

        // Solo capturas, 2 a la vez, 5 al día
        const kinds = Object.fromEntries(res.body.kindList.map((k) => [k.key, { ...k, enabled: k.key === 'capture' }]));
        const saved = await api().put('/api/admin/missions').set('Cookie', admin).send({ dailyMax: 5, active: 2, rerolls: 0, kinds });
        expect(saved.status).toBe(200);
        await User.updateOne({ _id: user._id }, { $set: { missions: null } });
        const mine = (await get()).body;
        expect(mine.missions.map((m) => m.kind)).toEqual(['capture', 'capture']);
        expect(mine).toMatchObject({ dailyMax: 5, rerollsLeft: 0 });

        const none = Object.fromEntries(res.body.kindList.map((k) => [k.key, { ...k, enabled: false }]));
        expect((await api().put('/api/admin/missions').set('Cookie', admin).send({ kinds: none })).status).toBe(400);
        expect((await api().put('/api/admin/missions').set('Cookie', admin).send({ kinds: { capture: { min: 5, max: 2 } } })).status).toBe(400);
    });
});

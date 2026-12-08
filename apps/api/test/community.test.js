import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Zone from '../src/models/templates/zone.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import { setGenerators, setRandom } from '../src/battle/service.js';
import { photoScore, weekKey, previousWeek, themeOf, submitPhoto, claimContest, albumView, PhotoContest, ALBUM_LIMIT } from '../src/photos.js';
import { GOALS, goalOf, amountFor, trackCommunity, communityView, claimCommunity, MIN_SHARE, REWARD } from '../src/community.js';
import { BoardPost, boardView, noteBoardPost } from '../src/board.js';
import { allItems } from '../src/items.js';
import { TYPE_LABELS } from '../src/missions.js';

/** Fotos y concurso de Lía, metas de la comunidad y tablón de rumores entre jugadores. */

const MONDAY = new Date('2026-12-07T12:00:00Z');
const photo = (id, types, score, rest = {}) => ({ id, species: 'squirtle', speciesId: 7, types, score, notes: [], ...rest });

describe('fotos', () => {
    test('la puntuación suma la rareza y lo especial del momento', () => {
        const plain = photoScore({ rarity: 'common', level: 5 }, () => 0);
        expect(plain).toEqual({ score: 10, notes: ['Común'] });
        const best = photoScore({ rarity: 'very-rare', shiny: true, asleep: true, fullHp: true, night: true, level: 60, withCompanion: true }, () => 0.99);
        expect(best.score).toBe(70 + 100 + 15 + 10 + 5 + 10 + 10 + 15);
        expect(best.notes).toEqual(['Muy raro', '¡Shiny!', 'Durmiendo', 'Sin un rasguño', 'De noche', 'Ejemplar enorme', 'Con tu compañero', 'Buen encuadre']);
    });

    test('semanas de lunes a domingo y un tema por semana', () => {
        expect(weekKey(MONDAY)).toBe('2026-12-07');
        expect(weekKey(new Date('2026-12-13T20:00:00Z'))).toBe('2026-12-07');
        expect(previousWeek('2026-12-07')).toBe('2026-11-30');
        expect(TYPE_LABELS[themeOf('2026-12-07')]).toBeDefined();
        expect(themeOf('2026-12-07')).not.toBe(themeOf('2026-11-30'));
    });
});

describe('concurso de fotos', () => {
    test('presentar una foto del tema (cambiándola si ya había otra) y premios por puesto la semana siguiente', async () => {
        const week = weekKey(MONDAY);
        const theme = themeOf(week);
        const { user: ana } = await userWithSession({ username: 'ana' });
        const { user: bea } = await userWithSession({ username: 'bea' });
        ana.album = [photo('a1', [theme], 30), photo('a2', [theme], 80), photo('a3', ['none'], 200)];
        bea.album = [photo('b1', [theme], 50)];
        await expect(submitPhoto(ana, 'a3', MONDAY)).rejects.toThrow(/tipo/);
        await submitPhoto(ana, 'a1', MONDAY);
        await submitPhoto(ana, 'a2', MONDAY);
        await submitPhoto(bea, 'b1', MONDAY);
        const view = await albumView(ana, MONDAY);
        expect(view.contest).toMatchObject({ week, count: 2, mine: { photoId: 'a2', score: 80, rank: 1 } });
        expect(view.contest.entries.map((e) => e.username)).toEqual(['ana', 'bea']);

        const next = new Date(MONDAY.getTime() + 7 * 24 * 3600 * 1000);
        expect((await albumView(ana, next)).previous).toMatchObject({ rank: 1, claimed: false, prize: { money: 10000 } });
        const before = ana.money;
        expect(await claimContest(ana, next)).toMatchObject({ rank: 1 });
        expect(ana.money).toBe(before + 10000);
        await expect(claimContest(ana, next)).rejects.toThrow(/Ya has recogido/);
        expect((await claimContest(bea, next)).rank).toBe(2);
        const { user: eva } = await userWithSession({ username: 'eva' });
        await expect(claimContest(eva, next)).rejects.toThrow(/No participaste/);
        expect(await PhotoContest.countDocuments()).toBe(1);
    });
});

describe('metas de la comunidad', () => {
    test('retos que existen y qué suma a cada uno', () => {
        for (const g of GOALS) if (g.type) expect(TYPE_LABELS[g.type]).toBeDefined();
        for (const { item } of REWARD.items) expect(allItems()[item]).toBeDefined();
        const water = GOALS.find((g) => g.id === 'capture-water');
        expect(amountFor(water, { what: 'capture', types: ['water'] })).toBe(1);
        expect(amountFor(water, { what: 'capture', types: ['fire'] })).toBe(0);
        expect(amountFor(GOALS.find((g) => g.id === 'trainers'), { what: 'win', kind: 'wild' })).toBe(0);
    });

    test('entre todos se llega al objetivo y quien aportó lo bastante recoge el premio', async () => {
        const goal = goalOf(weekKey(MONDAY));
        const happening = { what: goal.what, types: goal.type ? [goal.type] : [], kind: goal.kind };
        const { user: ana } = await userWithSession({ username: 'ana' });
        const { user: bea } = await userWithSession({ username: 'bea' });
        await trackCommunity(ana, [{ ...happening, count: goal.target - 1 }], MONDAY);
        await trackCommunity(bea, [{ what: 'nada' }], MONDAY);
        await trackCommunity(bea, [happening], MONDAY);
        const view = await communityView(ana, MONDAY);
        expect(view.current).toMatchObject({ reached: true, progress: goal.target, players: 2, mine: goal.target - 1, claimable: true });
        expect(view.current.top[0]).toEqual({ username: 'ana', amount: goal.target - 1 });
        // bea solo aportó 1: no llega al mínimo
        await expect(claimCommunity(bea, view.current.week, MONDAY)).rejects.toThrow(new RegExp(String(MIN_SHARE)));
        await claimCommunity(ana, view.current.week, MONDAY);
        await expect(claimCommunity(ana, view.current.week, MONDAY)).rejects.toThrow(/Ya has recogido/);
        // La semana siguiente aún se puede recoger; la otra, ya no
        const later = new Date(MONDAY.getTime() + 14 * 24 * 3600 * 1000);
        await expect(claimCommunity(ana, view.current.week, later)).rejects.toThrow(/terminado/);
    });
});

describe('tablón de rumores', () => {
    test('se ven los avisos de otros en las regiones a las que puedes ir y se apuntan en el Diario', async () => {
        const { user: ana } = await userWithSession({ username: 'ana' });
        const { user: bea } = await userWithSession({ username: 'bea' });
        const post = (user, zone, region, speciesId = 123) => BoardPost.create({ user: user._id, username: user.username, species: 'scyther', speciesId, zone, region, time: 'day', rarity: 'rare' });
        const mine = await post(ana, 'Bosque Susurrante', 'auria');
        const theirs = await post(bea, 'Bosque Susurrante', 'auria');
        await post(bea, 'Bosque de Bambú', 'brumaria');
        const board = await boardView(ana);
        expect(board.map((p) => p.id)).toEqual([String(theirs._id)]);
        expect(board[0]).toMatchObject({ username: 'bea', text: 'Ha capturado un Scyther en Bosque Susurrante de día.', noted: false });
        await expect(noteBoardPost(ana, String(mine._id))).rejects.toThrow(/tuyo/);

        const rumor = await noteBoardPost(ana, String(theirs._id));
        expect(rumor).toMatchObject({ species: 'scyther', zone: 'Bosque Susurrante', time: 'day', from: 'bea', found: null });
        expect((await boardView(ana))[0].noted).toBe(true);
        await expect(noteBoardPost(ana, String(theirs._id))).rejects.toThrow(/Ya lo tienes/);
    });
});

describe('en combate', () => {
    beforeEach(() => {
        setGenerators({ random: (level) => createPokemon({ name: 'scyther', id: 123, level, types: [{ name: 'bug' }] }) });
        setRandom(() => 0.5);
    });
    afterEach(() => {
        setGenerators(null);
        setRandom(null);
    });

    test('foto al salvaje (una por combate); capturar uno raro lo cuelga en el tablón', async () => {
        const { user, cookie } = await userWithSession({ username: 'ana' });
        await createPokemon({ owner: user, level: 20 });
        await PokemonTemplate.create({ id: '123', name: 'scyther', types: ['bug', 'flying'] });
        await Zone.create({ name: 'Bosque Susurrante', habitat: 'forest', pokemon_species: ['scyther'], rarity: { scyther: 'rare' } });
        await User.updateOne({ _id: user._id }, { $set: { zone: 'Bosque Susurrante', items: { 'master-ball': 1 } } });
        const post = (path, body) => api().post(path).set('Cookie', cookie).send(body);

        const start = await post('/api/battle/wild');
        expect(start.body.battle.photo).toBe(false);
        const id = start.body.battle._id;
        const shot = await post(`/api/battle/${id}/photo`);
        expect(shot.body.error).toBeUndefined();
        expect(shot.body.photo).toMatchObject({ species: 'scyther', zone: 'Bosque Susurrante' });
        expect((await post(`/api/battle/${id}/photo`)).status).toBe(409);
        const album = (await api().get('/api/game/album').set('Cookie', cookie)).body;
        expect(album).toMatchObject({ limit: ALBUM_LIMIT, album: [{ id: shot.body.photo.id }] });

        const caught = await post(`/api/battle/${id}/action`, { type: 'capture', ball: 'master-ball' });
        expect(caught.body.battle.status).toBe('captured');
        const posts = await BoardPost.find({}).lean();
        expect(posts).toHaveLength(1);
        expect(posts[0]).toMatchObject({ username: 'ana', species: 'scyther', zone: 'Bosque Susurrante', region: 'auria' });
    });
});

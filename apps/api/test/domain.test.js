import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, createType, createUser, login } from './helpers/factories.js';
import { setGenerators, setRandom } from '../src/battle/service.js';
import Pokemon from '../src/models/pokemon.js';
import User from '../src/models/user.js';
import Zone from '../src/models/templates/zone.js';
import Gym from '../src/models/gym.js';
import Battle from '../src/models/battle.js';
import GymDomain from '../src/models/gymDomain.js';
import { DOMAIN, defenseReward, winReward } from '../src/domain.js';

let gym, misty, ash, mistyCookie, ashCookie;
const as = (cookie) => ({
    get: (path) => api().get(path).set('Cookie', cookie),
    post: (path, body) => api().post(path).set('Cookie', cookie).send(body),
});

const badge = (g) => ({ gym: g._id, name: g.name, zone: 'Pradera', region: 'auria' });

beforeEach(async () => {
    setRandom(() => 0.5); // sin fallos ni críticos
    setGenerators({});
    const normal = await createType('normal');
    gym = await Gym.create({ name: 'Gimnasio Pradera', maxLevel: 20, types: [normal._id], trainers: [{ name: 'Toni', pokemons: [{ id: '19', level: 5 }] }] });
    await Zone.create({ name: 'Pradera', habitat: 'grassland', gym: gym._id });
    misty = await createUser({ username: 'misty', zone: 'Pradera', badges: [badge(gym)] });
    ash = await createUser({ username: 'ash', zone: 'Pradera', badges: [badge(gym)] });
    mistyCookie = await login('misty');
    ashCookie = await login('ash');
});

afterEach(() => {
    setRandom(null);
    setGenerators(null);
});

/** Misty deja dos pokemon (uno del equipo y otro del PC) y se queda uno en el equipo. */
const mistyDefends = async ({ level = 5, baseStat = 20, stakes = 'none' } = {}) => {
    const a = await createPokemon({ owner: misty, level, baseStat, name: 'staryu', id: 120 });
    const b = await createPokemon({ owner: misty, saved: true, level, baseStat, name: 'goldeen', id: 118 });
    await createPokemon({ owner: misty, level: 5, name: 'psyduck', id: 54 });
    const res = await as(mistyCookie).post(`/api/domain/${gym._id}/place`, {
        pokemonIds: [a._id, b._id], stakes: stakes === 'all' ? [a._id, b._id] : stakes === 'one' ? [a._id] : [], personality: 'agresivo',
    });
    expect(res.status).toBe(200);
    return [a, b];
};

/** Lucha hasta el final: ataca y, si cae uno, saca al siguiente que pueda. */
const fight = async (cookie, battle) => {
    let body = { battle };
    for (let i = 0; i < 60 && body.battle.status === 'active'; i += 1) {
        const action = body.battle.pending === 'replace'
            ? { type: 'switch', pokemonId: body.battle.team.find((p, j) => j > 0 && p.hp > 0)._id }
            : { type: 'move', moveIndex: 0 };
        const res = await as(cookie).post(`/api/battle/${body.battle._id}/action`, action);
        expect(res.status).toBe(200);
        body = { battle: res.body.battle, events: [...(body.events || []), ...res.body.events] };
    }
    return body;
};

const strongAsh = async () => [
    await createPokemon({ owner: ash, level: 15, baseStat: 200, name: 'pikachu', id: 25 }),
    await createPokemon({ owner: ash, level: 12, baseStat: 200, name: 'pidgey', id: 16 }),
];
const weakAsh = async () => [
    await createPokemon({ owner: ash, level: 2, baseStat: 5, name: 'caterpie', id: 10 }),
    await createPokemon({ owner: ash, level: 15, baseStat: 5, name: 'weedle', id: 13 }),
];

describe('defender un gimnasio', () => {
    test('sin la medalla no se puede', async () => {
        await User.updateOne({ _id: misty._id }, { $set: { badges: [] } });
        const p = await createPokemon({ owner: misty });
        await createPokemon({ owner: misty });
        const res = await as(mistyCookie).post(`/api/domain/${gym._id}/place`, { pokemonIds: [p._id] });
        expect(res.status).toBe(403);
        expect(res.body.error).toMatch(/medalla/);
    });

    test('los defensores salen del equipo y del PC y el gimnasio aparece ocupado', async () => {
        const [a, b] = await mistyDefends({ stakes: 'one' });
        const fresh = await User.findById(misty._id);
        expect(fresh.pokemons.map(String)).not.toContain(String(a._id));
        expect(fresh.savedPokemons.map(String)).not.toContain(String(b._id));
        expect(fresh.pokemons).toHaveLength(1);

        const overview = await as(ashCookie).get('/api/domain');
        expect(overview.body.gyms[0]).toMatchObject({ name: 'Gimnasio Pradera', status: 'held', holder: 'misty', defenders: 2, stakes: 1, zone: 'Pradera', eligible: true });
        const detail = await as(ashCookie).get(`/api/domain/${gym._id}`);
        expect(detail.body.status).toBe('held');
        expect(detail.body.holder).toMatchObject({ username: 'misty', personality: 'agresivo', personalityLabel: 'Agresivo' });
        expect(detail.body.defenders.map((p) => [p.name, p.staked])).toEqual([['staryu', true], ['goldeen', false]]);
        // Premio por defensa con un apostado: +50 %
        expect(detail.body.rewards.defense).toBe(Math.round(defenseReward(gym) * 1.5 * DOMAIN.typeBonus));
        expect(detail.body.me.canChallenge).toBe(true);
        expect(detail.body.me.canClaim).toBe(false);

        const mine = await as(mistyCookie).get('/api/domain');
        expect(mine.body.mine).toHaveLength(1);
    });

    test('reglas: nivel máximo, tipo del gimnasio, alguien en el equipo y favoritos sin apostar', async () => {
        // El gimnasio está escrito a nivel 20: en el juego, 25 (ver la curva en regions.js)
        const high = await createPokemon({ owner: misty, level: 26 });
        const ok = await createPokemon({ owner: misty, level: 10 });
        const place = (body) => as(mistyCookie).post(`/api/domain/${gym._id}/place`, body);
        expect((await place({ pokemonIds: [high._id] })).body.error).toMatch(/nivel máximo/);
        // Sin quedarse a nadie en el equipo
        await Pokemon.updateOne({ _id: high._id }, { $set: { level: 10 } });
        expect((await place({ pokemonIds: [high._id, ok._id] })).body.error).toMatch(/al menos un pokemon en el equipo/);
        // Favorito apostado
        await Pokemon.updateOne({ _id: ok._id }, { $set: { favorite: true } });
        expect((await place({ pokemonIds: [ok._id], stakes: [ok._id] })).body.error).toMatch(/favorito/);
        // Ninguno del tipo del gimnasio
        await Pokemon.updateOne({ _id: ok._id }, { $set: { types: [{ name: 'water' }] } });
        expect((await place({ pokemonIds: [ok._id] })).body.error).toMatch(/tipo normal/);
        // Más de 3
        expect((await place({ pokemonIds: [1, 2, 3, 4].map(() => ok._id).concat([high._id, 'a', 'b', 'c']) })).status).toBe(400);
    });

    test('hay que estar en la zona del gimnasio para ocuparlo', async () => {
        await User.updateOne({ _id: misty._id }, { $set: { zone: 'Otra' } });
        const p = await createPokemon({ owner: misty });
        await createPokemon({ owner: misty });
        const res = await as(mistyCookie).post(`/api/domain/${gym._id}/place`, { pokemonIds: [p._id] });
        expect(res.status).toBe(403);
        expect(res.body.error).toMatch(/zona/);
    });

    test('nadie puede ocupar un gimnasio con defensor; el dueño puede retirarse y vuelven a casa', async () => {
        const [a, b] = await mistyDefends();
        const p = await createPokemon({ owner: ash });
        await createPokemon({ owner: ash });
        const taken = await as(ashCookie).post(`/api/domain/${gym._id}/place`, { pokemonIds: [p._id] });
        expect(taken.status).toBe(409);

        const res = await as(mistyCookie).post(`/api/domain/${gym._id}/withdraw`);
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('free');
        const fresh = await User.findById(misty._id);
        expect([...fresh.pokemons, ...fresh.savedPokemons].map(String)).toEqual(expect.arrayContaining([String(a._id), String(b._id)]));
        expect((await Pokemon.findById(a._id)).gymRestUntil).toBeNull();
        expect((await as(ashCookie).post(`/api/domain/${gym._id}/place`, { pokemonIds: [p._id] })).status).toBe(200);
    });

    test(`como mucho ${DOMAIN.maxGyms} gimnasios por jugador`, async () => {
        const normal = gym.types[0];
        const gyms = [];
        for (let i = 0; i < DOMAIN.maxGyms + 1; i += 1) {
            const g = await Gym.create({ name: `G${i}`, maxLevel: 20, types: [normal._id], trainers: [] });
            await Zone.create({ name: `Z${i}`, habitat: 'grassland', gym: g._id });
            gyms.push(g);
        }
        await User.updateOne({ _id: misty._id }, { $set: { badges: gyms.map(badge) } });
        await createPokemon({ owner: misty });
        for (const [i, g] of gyms.entries()) {
            await User.updateOne({ _id: misty._id }, { $set: { zone: `Z${i}` } });
            const p = await createPokemon({ owner: misty });
            const res = await as(mistyCookie).post(`/api/domain/${g._id}/place`, { pokemonIds: [p._id] });
            expect(res.status).toBe(i < DOMAIN.maxGyms ? 200 : 409);
        }
    });
});

describe('retar al defensor', () => {
    test('el equipo del retador no puede pasar del nivel máximo', async () => {
        await mistyDefends();
        await createPokemon({ owner: ash, level: 30 });
        const res = await as(ashCookie).post(`/api/battle/domain/${gym._id}`);
        expect(res.status).toBe(409);
        expect(res.body.error).toMatch(/nivel 25/);
    });

    test('gana el retador: cobra, los defensores vuelven a descansar y el gimnasio queda reservado para él', async () => {
        const [a, b] = await mistyDefends();
        const [pika] = await strongAsh();
        const start = await as(ashCookie).post(`/api/battle/domain/${gym._id}`);
        expect(start.status).toBe(200);
        const { battle } = start.body;
        expect(battle.kind).toBe('domain');
        expect(battle.domain).toMatchObject({ gym: 'Gimnasio Pradera', defender: 'misty', stake: null });
        expect(battle.trainer).toMatchObject({ name: 'misty', personality: 'Agresivo' });
        // Luchan copias con la vida llena, no los suyos
        expect(String(battle.enemy._id)).not.toBe(String(a._id));
        expect(battle.enemy.hp).toBe(battle.enemy.maxHp);
        // Mientras dura el reto el gimnasio no cambia
        expect((await as(mistyCookie).post(`/api/domain/${gym._id}/withdraw`)).status).toBe(409);

        const money = (await User.findById(ash._id)).money;
        const end = await fight(ashCookie, battle);
        expect(end.battle.status).toBe('won');
        expect(end.events).toContainEqual(expect.objectContaining({ type: 'domain-won', gym: 'Gimnasio Pradera', reserved: true }));
        // Sin dinero por cada pokemon debilitado: solo el premio del reto
        expect((await User.findById(ash._id)).money).toBe(money + winReward(gym));
        expect(await Pokemon.countDocuments({ owner: null })).toBe(0);

        const mistyNow = await User.findById(misty._id);
        expect([...mistyNow.pokemons, ...mistyNow.savedPokemons].map(String)).toEqual(expect.arrayContaining([String(a._id), String(b._id)]));
        expect((await Pokemon.findById(a._id)).gymRestUntil.getTime()).toBeGreaterThan(Date.now() + DOMAIN.restMs - 60000);
        const news = await as(mistyCookie).get('/api/domain');
        expect(news.body.news[0]).toMatchObject({ type: 'lost', by: 'ash', gymName: 'Gimnasio Pradera' });
        expect(news.body.unread).toBe(1);
        await as(mistyCookie).post('/api/domain/news/seen');
        expect((await as(mistyCookie).get('/api/domain')).body.unread).toBe(0);

        // Los de Misty descansan; mientras, el gimnasio es de Ash (reservado)
        const retry = await as(mistyCookie).post(`/api/domain/${gym._id}/place`, { pokemonIds: [a._id] });
        expect(retry.status).toBe(409);
        expect(retry.body.error).toMatch(/eligiendo defensores/);
        const detail = await as(ashCookie).get(`/api/domain/${gym._id}`);
        expect(detail.body.status).toBe('mine');
        expect(detail.body.me.canClaim).toBe(true);
        const p2 = await createPokemon({ owner: ash, level: 10 });
        expect((await as(ashCookie).post(`/api/domain/${gym._id}/place`, { pokemonIds: [p2._id] })).status).toBe(200);
        expect((await GymDomain.findOne({ gym: gym._id })).username).toBe('ash');
        expect(pika).toBeTruthy();
    });

    test('pierde el retador: el defensor cobra, el retador espera y la misma pareja cobra una vez al día', async () => {
        await mistyDefends({ level: 15, baseStat: 150 });
        await weakAsh();
        const before = (await User.findById(misty._id)).money;
        const start = await as(ashCookie).post(`/api/battle/domain/${gym._id}`);
        const end = await fight(ashCookie, start.body.battle);
        expect(end.battle.status).toBe('lost');
        expect(end.events).toContainEqual(expect.objectContaining({ type: 'domain-defended', defender: 'misty' }));
        const pay = defenseReward(gym, { allType: true });
        expect((await User.findById(misty._id)).money).toBe(before + pay);
        expect((await GymDomain.findOne({ gym: gym._id })).defenses).toBe(1);
        const news = (await as(mistyCookie).get('/api/domain')).body;
        expect(news.news[0]).toMatchObject({ type: 'defended', by: 'ash', money: pay });
        expect(news.stats.defenses).toBe(1);

        // Espera antes de volver a retar
        await as(ashCookie).post('/api/user/heal');
        await Pokemon.updateMany({ owner: ash._id }, { $set: { hp: 100 } });
        const again = await as(ashCookie).post(`/api/battle/domain/${gym._id}`);
        expect(again.status).toBe(409);
        expect(again.body.error).toMatch(/esperar/);

        // Sin espera: vuelve a perder, pero Misty ya no cobra por él hoy
        await User.updateOne({ _id: ash._id }, { $set: { 'domain.cooldowns': {} } });
        const second = await as(ashCookie).post(`/api/battle/domain/${gym._id}`);
        expect(second.status).toBe(200);
        await fight(ashCookie, second.body.battle);
        expect((await User.findById(misty._id)).money).toBe(before + pay);
        expect((await GymDomain.findOne({ gym: gym._id })).defenses).toBe(2);
    });
});

describe('retos apostados', () => {
    test('solo se apuesta lo que el defensor acepta y con un pokemon que valga lo suficiente', async () => {
        const [a, b] = await mistyDefends({ level: 10, stakes: 'one' });
        const [, pidgey] = await strongAsh();
        const small = await createPokemon({ owner: ash, level: 2, name: 'caterpie', id: 10 });
        const challenge = (stake) => as(ashCookie).post(`/api/battle/domain/${gym._id}`, { stake });
        expect((await challenge({ mine: pidgey._id, theirs: b._id })).body.error).toMatch(/no apuesta/);
        const low = await challenge({ mine: small._id, theirs: a._id });
        expect(low.status).toBe(409);
        expect(low.body.error).toMatch(/vale/);
        const pc = await createPokemon({ owner: ash, saved: true, level: 20 });
        expect((await challenge({ mine: pc._id, theirs: a._id })).body.error).toMatch(/equipo/);
    });

    test('gana el retador: se lleva el pokemon apostado y cobra el doble', async () => {
        const [a, b] = await mistyDefends({ stakes: 'one' });
        const [pika] = await strongAsh();
        const money = (await User.findById(ash._id)).money;
        const start = await as(ashCookie).post(`/api/battle/domain/${gym._id}`, { stake: { mine: pika._id, theirs: a._id } });
        expect(start.status).toBe(200);
        expect(start.body.battle.domain.stake).toEqual({ mine: 'pikachu', theirs: 'staryu' });
        const end = await fight(ashCookie, start.body.battle);
        expect(end.events).toContainEqual(expect.objectContaining({ type: 'domain-stake-won', pokemon: 'staryu' }));
        const won = await Pokemon.findById(a._id);
        expect(String(won.owner)).toBe(String(ash._id));
        expect(won.hp).toBe(won.maxHp);
        const ashNow = await User.findById(ash._id);
        expect([...ashNow.pokemons, ...ashNow.savedPokemons].map(String)).toContain(String(a._id));
        expect(ashNow.money).toBe(money + winReward(gym, { staked: true }));
        // El otro vuelve con Misty; el suyo apostado, no
        const mistyNow = await User.findById(misty._id);
        expect([...mistyNow.pokemons, ...mistyNow.savedPokemons].map(String)).toContain(String(b._id));
        expect([...mistyNow.pokemons, ...mistyNow.savedPokemons].map(String)).not.toContain(String(a._id));
        expect((await as(mistyCookie).get('/api/domain')).body.news[0]).toMatchObject({ type: 'lost', pokemon: 'staryu' });
    });

    test('pierde el retador: su pokemon apostado es del defensor', async () => {
        const [a] = await mistyDefends({ level: 15, baseStat: 150, stakes: 'one' });
        const [, weedle] = await weakAsh();
        const before = (await User.findById(misty._id)).money;
        const start = await as(ashCookie).post(`/api/battle/domain/${gym._id}`, { stake: { mine: weedle._id, theirs: a._id } });
        expect(start.status).toBe(200);
        const end = await fight(ashCookie, start.body.battle);
        expect(end.battle.status).toBe('lost');
        expect(end.events).toContainEqual(expect.objectContaining({ type: 'domain-stake-lost', pokemon: 'weedle' }));
        expect(String((await Pokemon.findById(weedle._id)).owner)).toBe(String(misty._id));
        const ashNow = await User.findById(ash._id);
        expect([...ashNow.pokemons, ...ashNow.savedPokemons].map(String)).not.toContain(String(weedle._id));
        const mistyNow = await User.findById(misty._id);
        expect([...mistyNow.pokemons, ...mistyNow.savedPokemons].map(String)).toContain(String(weedle._id));
        expect(mistyNow.money).toBe(before + defenseReward(gym, { stakes: 1, allType: true, staked: true }));
    });

    test('dejar caducar un reto apostado cuenta como perderlo', async () => {
        const [a] = await mistyDefends({ stakes: 'one' });
        const [pika] = await strongAsh();
        const start = await as(ashCookie).post(`/api/battle/domain/${gym._id}`, { stake: { mine: pika._id, theirs: a._id } });
        await Battle.updateOne({ _id: start.body.battle._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
        // Lo descubre cualquiera que mire el gimnasio
        const detail = await as(mistyCookie).get(`/api/domain/${gym._id}`);
        expect(detail.body.challenge).toBe(false);
        expect(String((await Pokemon.findById(pika._id)).owner)).toBe(String(misty._id));
        expect((await Battle.findById(start.body.battle._id)).status).toBe('abandoned');
        expect(await Pokemon.countDocuments({ owner: null })).toBe(0);
        const ashNow = await User.findById(ash._id);
        expect(ashNow.pokemons.map(String)).not.toContain(String(pika._id));
        // Y el retador ya puede empezar otros combates
        expect((await as(ashCookie).get('/api/battle/current')).body.battle).toBeNull();
    });
});

describe('Liga', () => {
    test('solo los campeones de la región la defienden, con cualquier tipo', async () => {
        const fire = await createType('fire');
        const league = await Gym.create({ name: 'Liga Auria', league: true, region: 'auria', maxLevel: 60, types: [fire._id], trainers: [] });
        // Liga escrita a 60: en el juego, 45
        const p = await createPokemon({ owner: misty, level: 45 });
        await createPokemon({ owner: misty });
        const place = () => as(mistyCookie).post(`/api/domain/${league._id}/place`, { pokemonIds: [p._id] });
        expect((await place()).body.error).toMatch(/campeones/);
        await User.updateOne({ _id: misty._id }, { $set: { champions: ['auria'] } });
        const res = await place();
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('mine');
    });
});

describe('reinicio de partida', () => {
    test('sus defensores desaparecen y el gimnasio queda libre', async () => {
        const [a] = await mistyDefends();
        expect((await api().put('/api/user/reset').set('Cookie', mistyCookie).send({})).status).toBe(200);
        expect(await Pokemon.findById(a._id)).toBeNull();
        expect((await GymDomain.findOne({ gym: gym._id })).owner).toBeNull();
    });
});

describe('guardianes', () => {
    test('el título de guardián lleva el gimnasio y se pierde al perderlo', async () => {
        expect((await api().put('/api/style').set('Cookie', mistyCookie).send({ title: 'guardian' })).status).toBe(409);
        await mistyDefends();
        const wardrobe = await as(mistyCookie).get('/api/style');
        expect(wardrobe.body.titles.find((t) => t.key === 'guardian')).toMatchObject({ owned: true, name: 'Guardián del Gimnasio Pradera' });
        expect((await api().put('/api/style').set('Cookie', mistyCookie).send({ title: 'guardian' })).status).toBe(200);
        const style = await as(ashCookie).get('/api/style/players?u=misty');
        expect(style.body.misty.title).toBe('Guardián del Gimnasio Pradera');

        // Ash le gana: Misty se queda sin título (sigue puesto, pero no se ve hasta que defienda otro)
        await strongAsh();
        const start = await as(ashCookie).post(`/api/battle/domain/${gym._id}`);
        await fight(ashCookie, start.body.battle);
        expect((await User.findById(misty._id)).guardian).toBeNull();
        expect((await as(ashCookie).get('/api/style/players?u=misty')).body.misty.title).toBeNull();
    });

    test('clasificación: gimnasios que defiende, retos defendidos, conquistas y récord de días', async () => {
        await mistyDefends({ level: 15, baseStat: 150 });
        await GymDomain.updateOne({ gym: gym._id }, { $set: { since: new Date(Date.now() - 3 * 86400000 - 1000) } });
        await weakAsh();
        const start = await as(ashCookie).post(`/api/battle/domain/${gym._id}`);
        await fight(ashCookie, start.body.battle);
        const res = await as(ashCookie).get('/api/leaderboard/guardians');
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(1);
        expect(res.body[0]).toMatchObject({ position: 1, username: 'misty', held: 1, gyms: ['Gimnasio Pradera'], defenses: 1, conquests: 0, longest: 3 });
    });
});

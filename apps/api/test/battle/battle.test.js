import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, createUser, userWithSession } from '../helpers/factories.js';
import { setGenerators, setRandom } from '../../src/battle/service.js';
import Pokemon from '../../src/models/pokemon.js';
import User from '../../src/models/user.js';
import Zone from '../../src/models/templates/zone.js';
import Gym from '../../src/models/gym.js';
import Battle from '../../src/models/battle.js';

/**
 * Rivales de prueba: sin PokeAPI. `enemySpec` decide cómo son los siguientes rivales
 * (se consumen en orden; el último se repite).
 */
let enemySpec = [];
const nextEnemy = () => (enemySpec.length > 1 ? enemySpec.shift() : enemySpec[0]) || {};
const fakeGenerators = {
    random: (level) => createPokemon({ level, ...nextEnemy() }),
    bySpecies: (id, level) => createPokemon({ id: Number(id), level, ...nextEnemy() }),
};

let ash, cookie;
const post = (path, body) => api().post(path).set('Cookie', cookie).send(body);
const act = (battleId, body) => post(`/api/battle/${battleId}/action`, body);

beforeEach(async () => {
    setGenerators(fakeGenerators);
    setRandom(() => 0.5); // sin fallos ni críticos; empates de velocidad los gana el rival
    enemySpec = [{ name: 'rattata', level: 3 }];
    ({ user: ash, cookie } = await userWithSession());
});

afterEach(() => {
    setGenerators(null);
    setRandom(null);
});

/** Equipo de ash: el primero más rápido y fuerte que los rivales por defecto. */
const team = async (...specs) => {
    const created = [];
    for (const spec of specs) created.push(await createPokemon({ owner: ash, baseStat: 80, level: 5, name: 'pikachu', id: 25, ...spec }));
    return created;
};

describe('salvaje', () => {
    test('empezar y retomar el mismo combate', async () => {
        await team({});
        const first = await post('/api/battle/wild');
        expect(first.status).toBe(200);
        expect(first.body.battle.enemy.name).toBe('rattata');
        expect(first.body.battle.moves[0]).toMatchObject({ name: 'tackle', ppLeft: 35 });

        const again = await post('/api/battle/wild');
        expect(again.body.resumed).toBe(true);
        expect(again.body.battle._id).toBe(first.body.battle._id);
    });

    test('cada acción resuelve el turno completo: no se puede atacar dos veces seguidas', async () => {
        const [mine] = await team({});
        enemySpec = [{ name: 'rattata', level: 5, baseStat: 200 }]; // aguanta varios golpes
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.status).toBe(200);
        expect(res.body.events.filter((e) => e.type === 'move').map((e) => e.side)).toEqual(['enemy', 'player']);
        expect(res.body.battle.moves[0].ppLeft).toBe(34);
        expect((await Pokemon.findById(mine._id)).hp).toBeLessThan(mine.hp);
    });

    test('ganar a un rival de más nivel sube un nivel y cierra el combate', async () => {
        const [mine] = await team({});
        enemySpec = [{ name: 'rattata', level: 8, hp: 1 }];
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const types = res.body.events.map((e) => e.type);
        expect(types).toContain('faint');
        expect(types).toContain('level-up');
        expect(types).toContain('won');
        expect(res.body.battle.status).toBe('won');
        expect((await Pokemon.findById(mine._id)).level).toBe(6);
        expect(await Pokemon.countDocuments({ owner: null })).toBe(0);

        const otra = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(otra.status).toBe(409);
    });

    test('ganar a un rival de menos nivel no da nivel', async () => {
        const [mine] = await team({});
        enemySpec = [{ name: 'rattata', level: 2, hp: 1 }];
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events.map((e) => e.type)).not.toContain('level-up');
        expect((await Pokemon.findById(mine._id)).level).toBe(5);
    });

    test('captura con éxito: el rival pasa al equipo', async () => {
        await team({});
        const { body } = await post('/api/battle/wild');
        setRandom(() => 0);
        const res = await act(body.battle._id, { type: 'capture' });
        expect(res.body.battle.status).toBe('captured');
        const user = await User.findById(ash._id);
        expect(user.pokemons).toHaveLength(2);
        expect(String((await Pokemon.findById(user.pokemons[1])).owner)).toBe(String(ash._id));
    });

    test('captura fallida: el pokemon escapa', async () => {
        await team({});
        const { body } = await post('/api/battle/wild');
        setRandom(() => 0.99);
        const res = await act(body.battle._id, { type: 'capture' });
        expect(res.body.events[0].type).toBe('escaped');
        expect(res.body.battle.status).toBe('fled');
        expect((await User.findById(ash._id)).pokemons).toHaveLength(1);
    });

    test('huir', async () => {
        await team({});
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'run' });
        expect(res.body.battle.status).toBe('fled');
    });

    test('elegir movimiento: índice no válido o sin PP', async () => {
        await team({});
        const { body } = await post('/api/battle/wild');
        expect((await act(body.battle._id, { type: 'move', moveIndex: 5 })).status).toBe(400);
        await Battle.updateOne({ _id: body.battle._id }, { $set: { pp: { [`${body.battle.team[0]._id}:tackle`]: 0 } } });
        // sin PP en ningún movimiento -> Forcejeo
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events.find((e) => e.side === 'player').move).toBe('struggle');
    });
});

describe('equipo durante el combate', () => {
    test('cambiar de pokemon gasta el turno', async () => {
        const [, second] = await team({}, { name: 'bulbasaur', id: 1 });
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) });
        expect(res.body.events.map((e) => `${e.type}:${e.side}`)).toEqual(['swap:player', 'move:enemy']);
        expect(res.body.battle.team[0].name).toBe('bulbasaur');
    });

    test('si cae el activo sale el siguiente vivo; si no queda ninguno se pierde', async () => {
        await team({ hp: 1, baseStat: 10 }, { name: 'bulbasaur', id: 1, hp: 1, baseStat: 10 });
        enemySpec = [{ name: 'raticate', level: 20, baseStat: 120 }];
        const { body } = await post('/api/battle/wild');

        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r1.body.events).toContainEqual(expect.objectContaining({ type: 'swap', forced: true, pokemon: 'bulbasaur' }));
        expect(r1.body.battle.status).toBe('active');

        const r2 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r2.body.events.at(-1)).toMatchObject({ type: 'lost' });
        expect(r2.body.battle.status).toBe('lost');
    });

    test('Iron Man: perder reinicia la partida', async () => {
        await User.updateOne({ _id: ash._id }, { ironMan: true });
        await team({ hp: 1, baseStat: 10 });
        enemySpec = [{ name: 'raticate', level: 20, baseStat: 120 }];
        const { body } = await post('/api/battle/wild');
        await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect((await User.findById(ash._id)).pokemons).toHaveLength(0);
    });

    test('no se puede curar, cambiar de zona ni tocar el PC en mitad de un combate', async () => {
        const [, second] = await team({}, { name: 'bulbasaur', id: 1 });
        await post('/api/battle/wild');
        expect((await api().put('/api/user/pokemons/heal').set('Cookie', cookie)).status).toBe(409);
        expect((await api().put('/api/user/zone').set('Cookie', cookie).send({ zone: 'Llanuras Doradas' })).status).toBe(409);
        expect((await post('/api/user/pokemons/pc', { pokemon: String(second._id) })).status).toBe(409);
        expect((await api().put('/api/user/pokemons/swap').set('Cookie', cookie)
            .send({ id1: String(second._id), id2: String(second._id) })).status).toBe(409);
    });

    test('combate de otro usuario: 404', async () => {
        await team({});
        const { body } = await post('/api/battle/wild');
        const gary = await userWithSession({ username: 'gary' });
        await createPokemon({ owner: gary.user });
        const res = await api().post(`/api/battle/${body.battle._id}/action`).set('Cookie', gary.cookie)
            .send({ type: 'move', moveIndex: 0 });
        expect(res.status).toBe(404);
    });
});

describe('entrenadores y gimnasio', () => {
    test('entrenador: no se puede huir; cada pokemon derrotado da nivel y sale el siguiente', async () => {
        const [mine] = await team({});
        enemySpec = [{ name: 'pidgey', level: 2, hp: 1 }];
        const { body } = await post('/api/battle/trainer');
        expect(body.battle.enemyTeam.length).toBeGreaterThanOrEqual(2);
        expect((await act(body.battle._id, { type: 'run' })).status).toBe(403);

        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const types = r1.body.events.map((e) => e.type);
        expect(types).toContain('level-up'); // de entrenador: aunque tenga menos nivel
        expect(types).toContain('enemy-switch');
        expect((await Pokemon.findById(mine._id)).level).toBe(6);
    });

    test('mientras hay un combate de entrenador no se puede empezar otro', async () => {
        await team({});
        await post('/api/battle/trainer');
        expect((await post('/api/battle/wild')).status).toBe(409);
    });

    test('gimnasio: varios entrenadores seguidos y al ganar sube el nivel máximo', async () => {
        await team({ level: 9 });
        const gym = await Gym.create({
            name: 'Pradera', maxLevel: 10, trainers: [
                { name: 'Toni', pokemons: [{ id: '19', name: 'rattata', level: 5 }] },
                { name: 'Cuca', pokemons: [{ id: '16', name: 'pidgey', level: 6 }] },
            ],
        });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', gym: gym._id });
        enemySpec = [{ hp: 1 }];

        const otro = await Gym.create({ name: 'Otro', maxLevel: 50, trainers: [] });
        expect((await post(`/api/battle/gym/${otro._id}`)).status).toBe(403);

        const { body } = await post(`/api/battle/gym/${gym._id}`);
        expect(body.battle.trainer).toMatchObject({ name: 'Toni', index: 0 });

        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r1.body.events).toContainEqual(expect.objectContaining({ type: 'next-trainer', trainer: 'Cuca' }));

        const r2 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r2.body.events.at(-1)).toMatchObject({ type: 'won', maxLevel: 20 });
        expect((await User.findById(ash._id)).maxLevel).toBe(20);
    });
});

describe('PvP provisional (/pokemon/attack)', () => {
    test('solo contra el equipo de otro jugador conectado', async () => {
        const [mine] = await team({});
        const gary = await createUser({ username: 'gary' });
        const garyPokemon = await createPokemon({ owner: gary });
        const send = () => post('/api/pokemon/attack', { pokemon1: String(mine._id), pokemon2: String(garyPokemon._id) });
        expect((await send()).status).toBe(403);
        await User.updateOne({ _id: gary._id }, { isConnected: true });
        expect((await send()).status).toBe(200);
    });
});

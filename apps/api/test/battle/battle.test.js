import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, createUser, userWithSession } from '../helpers/factories.js';
import { setGenerators, setRandom } from '../../src/battle/service.js';
import { captureChance } from '../../src/items.js';
import Pokemon from '../../src/models/pokemon.js';
import User from '../../src/models/user.js';
import Zone from '../../src/models/templates/zone.js';
import Gym from '../../src/models/gym.js';
import Battle from '../../src/models/battle.js';
import { createMove } from '../helpers/factories.js';
import { xpToNext, xpReward } from '../../src/battle/experience.js';
import { gymLevels } from '../../src/regions.js';

/**
 * Rivales de prueba: sin PokeAPI. `enemySpec` decide cómo son los siguientes rivales
 * (se consumen en orden; el último se repite).
 */
let enemySpec = [];
const nextEnemy = () => (enemySpec.length > 1 ? enemySpec.shift() : enemySpec[0]) || {};
const fakeGenerators = {
    random: (level) => createPokemon({ level, ...nextEnemy() }),
    bySpecies: (id, level) => createPokemon({ id: Number(id), level, ...nextEnemy() }),
    trainerSpecies: (name, level) => createPokemon({ level, ...nextEnemy(), name }),
    legend: (name, level) => createPokemon({ level, ...nextEnemy(), name }),
    towerSpecies: async (count) => Array.from({ length: count }, () => 'rattata'),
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
    test('ver en su zona la especie de un rumor lo confirma', async () => {
        await team({});
        const { zone } = await User.findById(ash._id);
        const rumor = (id, where) => ({ id: `r${id}${where}`, species: 'rattata', speciesId: id, zone: where, time: null, found: null });
        await User.updateOne({ _id: ash._id }, { rumors: [rumor(19, zone), rumor(19, 'Otra zona'), rumor(25, zone)] });
        const { body } = await post('/api/battle/wild');
        expect(body.battle.kind).toBe('wild');
        const { rumors } = await User.findById(ash._id);
        expect(rumors.map((r) => Boolean(r.found))).toEqual([true, false, false]);
    });

    test('empezar y retomar el mismo combate', async () => {
        await team({});
        const first = await post('/api/battle/wild');
        expect(first.status).toBe(200);
        expect(first.body.battle.enemy.name).toBe('rattata');
        expect(first.body.battle.moves[0]).toMatchObject({ name: 'tackle', ppLeft: 35 });
        expect(first.body.battle.team[0]).toMatchObject({ xp: 0, xpNext: 75 });

        const again = await post('/api/battle/wild');
        expect(again.body.resumed).toBe(true);
        expect(again.body.battle._id).toBe(first.body.battle._id);
    });

    test('la Pokédex apunta en qué zona se ha visto el salvaje', async () => {
        await team({});
        await post('/api/battle/wild');
        const fresh = await User.findById(ash._id);
        const zones = fresh.seenAt?.['19'];
        expect(Object.keys(zones || {})).toEqual([fresh.zone]);
        expect(zones[fresh.zone]).toHaveLength(1);
    });

    test('atrapado no puede huir; el estado temporal se guarda entre turnos y se ve en el combate', async () => {
        const [mine] = await team({});
        const { body } = await post('/api/battle/wild');
        await Battle.updateOne({ _id: body.battle._id }, { $set: { volatiles: { [String(mine._id)]: { trap: { turns: 3, move: 'Atadura' } } } } });
        const run = await act(body.battle._id, { type: 'run' });
        expect(run.status).toBe(409);
        expect(run.body.error).toMatch(/atrapado/);
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events.some((e) => e.type === 'trap-damage' && e.side === 'player')).toBe(true);
        expect(res.body.battle.effects.player.trap).toBe(true);
        const saved = await Battle.findById(body.battle._id);
        expect(saved.volatiles[String(mine._id)].trap.turns).toBe(2);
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

    test('con el equipo lleno, lo capturado va al PC; con equipo y PC llenos, no se puede', async () => {
        const mine = await team({}, {}, {}, {}, {}, {});
        let { body } = await post('/api/battle/wild');
        setRandom(() => 0);
        const res = await act(body.battle._id, { type: 'capture' });
        expect(res.status).toBe(200);
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'captured', where: 'pc' }));
        let user = await User.findById(ash._id);
        expect(user.pokemons).toHaveLength(6);
        expect(user.savedPokemons).toHaveLength(1);

        // PC lleno (60 sin medallas): no se puede capturar y no se gasta la ball
        user.savedPokemons = Array(60).fill(mine[0]._id);
        await user.save();
        ({ body } = await post('/api/battle/wild'));
        const balls = user.items.get('poke-ball');
        const full = await act(body.battle._id, { type: 'capture' });
        expect(full.status).toBe(409);
        expect(full.body.error).toMatch(/equipo y el PC llenos/);
        expect((await User.findById(ash._id)).items.get('poke-ball')).toBe(balls);
    });

    test('captura fallida: se escapa de la ball y el combate sigue', async () => {
        await team({});
        const { body } = await post('/api/battle/wild');
        setRandom(() => 0.99);
        const res = await act(body.battle._id, { type: 'capture' });
        expect(res.body.events.map((e) => e.type).slice(0, 3)).toEqual(['throw', 'break-free', 'move']);
        expect(res.body.battle.status).toBe('active');
        const user = await User.findById(ash._id);
        expect(user.pokemons).toHaveLength(1);
        expect(user.items.get('poke-ball')).toBe(4);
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
        expect(res.body.events.find((e) => e.side === 'player').moveLabel).toBe('Forcejeo');
    });
});

describe('equipo durante el combate', () => {
    test('cambiar de pokemon gasta el turno', async () => {
        const [first, second] = await team({}, { name: 'bulbasaur', id: 1 });
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) });
        expect(res.body.events.map((e) => `${e.type}:${e.side}`)).toEqual(['swap:player', 'move:enemy']);
        expect(res.body.battle.team[0].name).toBe('bulbasaur');
        // El golpe del rival es para el que entra; el que sale se queda como estaba
        const hit = res.body.events.find((e) => e.type === 'move' && e.side === 'enemy');
        const [out, inn] = await Promise.all([Pokemon.findById(first._id), Pokemon.findById(second._id)]);
        expect(out.hp).toBe(out.maxHp);
        expect(inn.hp).toBe(inn.maxHp - hit.damage);
        expect(hit.targetHp).toBe(inn.hp);
        expect(hit.damage).toBeLessThan(inn.maxHp / 2);
        // La pantalla pinta al que entra con su vida de antes del golpe (no la del final del turno)
        expect(res.body.events[0]).toMatchObject({ type: 'swap', id: String(second._id), hp: inn.maxHp, maxHp: inn.maxHp });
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

    test('si cae el activo y pueden salir varios, el jugador elige cuál (sin gastar turno)', async () => {
        const [, second, third] = await team({ hp: 1, baseStat: 10 }, { name: 'bulbasaur', id: 1 }, { name: 'squirtle', id: 7 });
        enemySpec = [{ name: 'raticate', level: 20, baseStat: 120 }];
        const { body } = await post('/api/battle/wild');
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r1.body.events.at(-1)).toMatchObject({ type: 'choose-next' });
        expect(r1.body.battle.pending).toBe('replace');
        // Hasta elegir, no se puede hacer otra cosa
        expect((await act(body.battle._id, { type: 'move', moveIndex: 0 })).status).toBe(409);
        expect((await act(body.battle._id, { type: 'switch' })).status).toBe(400);
        expect((await act(body.battle._id, { type: 'switch', pokemonId: String(r1.body.battle.team[0]._id) })).status).toBe(400);

        const r2 = await act(body.battle._id, { type: 'switch', pokemonId: String(third._id) });
        expect(r2.body.events.map((e) => e.type)).toEqual(['swap']); // el rival no ataca
        expect(r2.body.battle.team[0].name).toBe('squirtle');
        expect(r2.body.battle.pending).toBeNull();
        expect((await Pokemon.findById(second._id)).hp).toBeGreaterThan(0);
    });

    test('al caer un pokemon del entrenador puede cambiar sin gastar turno, o seguir', async () => {
        const [, second] = await team({}, { name: 'bulbasaur', id: 1 });
        enemySpec = [{ name: 'pidgey', level: 5, hp: 1 }];
        const { body } = await post('/api/battle/trainer');
        expect(body.battle.enemyTeam.length).toBeGreaterThanOrEqual(2);
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r1.body.events).toContainEqual({ type: 'switch-offer' });
        expect(r1.body.battle.pending).toBe('free-switch');
        const r2 = await act(body.battle._id, { type: 'switch', pokemonId: String(second._id) });
        expect(r2.body.events.map((e) => e.type)).toEqual(['swap']);
        expect(r2.body.battle.team[0].name).toBe('bulbasaur');
        // Ya no hay cambio gratis pendiente
        expect((await act(body.battle._id, { type: 'switch', pokemonId: String(second._id) })).status).toBe(409);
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
    test('entrenador: no se puede huir; cada pokemon derrotado da experiencia y sale el siguiente', async () => {
        const [mine] = await team({});
        enemySpec = [{ name: 'pidgey', level: 5, hp: 1 }];
        const { body } = await post('/api/battle/trainer');
        expect(body.battle.enemyTeam.length).toBeGreaterThanOrEqual(2);
        expect((await act(body.battle._id, { type: 'run' })).status).toBe(403);

        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const types = r1.body.events.map((e) => e.type);
        expect(types).toContain('xp');
        expect(types).toContain('level-up'); // 5·12·1,5 = 90 >= 75
        expect(types).toContain('enemy-switch');
        expect((await Pokemon.findById(mine._id)).level).toBe(6);
    });

    test('entrenador de la zona: su nombre y pokemon de su lista', async () => {
        await team({});
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', trainers: [{ title: 'Pescador', name: 'Ramón', species: ['magikarp', 'goldeen'] }] });
        const { body } = await post('/api/battle/trainer');
        expect(body.battle.trainer.name).toBe('Pescador Ramón');
        expect(['magikarp', 'goldeen']).toContain(body.battle.enemy.name);
    });

    test('sin entrenadores en la zona sale uno genérico con nombre', async () => {
        await team({});
        const { body } = await post('/api/battle/trainer');
        expect(body.battle.trainer.name).toMatch(/^[A-ZÁÉÍÓÚ][a-záéíóúñ]+ [A-ZÁÉÍÓÚ]/);
    });

    test('la experiencia se reparte entre los que han luchado contra el rival', async () => {
        const [first, second, bench] = await team({}, { name: 'eevee', id: 133 }, { name: 'ditto', id: 132 });
        enemySpec = [{ name: 'pidgey', level: 5, hp: 500, baseStat: 10 }];
        const { body } = await post('/api/battle/wild');
        // el primero ataca un turno, sale el segundo y luego debilita al rival
        await act(body.battle._id, { type: 'move', moveIndex: 0 });
        await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) });
        await Pokemon.updateOne({ _id: body.battle.enemy._id }, { $set: { hp: 1 } });
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const xp = res.body.events.filter((e) => e.type === 'xp');
        // 5·12·1 = 60 para cada uno a su nivel, dividido entre los dos
        expect(xp.map((e) => [e.pokemon, e.amount]).sort()).toEqual([['eevee', 30], ['pikachu', 30]]);
        expect(xp.some((e) => e.pokemon === 'ditto')).toBe(false);
        expect((await Pokemon.findById(bench._id)).xp).toBe(0);
        expect((await Pokemon.findById(first._id)).xp).toBe(30);
    });

    test('con niveles distintos se reparte a partes iguales (antes el de menos nivel se llevaba mucho más)', async () => {
        const [, low] = await team({ level: 20 }, { name: 'eevee', id: 133, level: 5 });
        enemySpec = [{ name: 'pidgey', level: 10, hp: 1, baseStat: 10 }];
        await User.updateOne({ _id: ash._id }, { maxLevel: 50 });
        const { body } = await post('/api/battle/wild');
        // Pikachu (nivel 20) empieza, entra Eevee (nivel 5) y vuelve Pikachu, que lo debilita: los dos han luchado
        await act(body.battle._id, { type: 'swap', pokemonId: String(low._id) });
        const pikachu = (await User.findById(ash._id)).pokemons[1];
        const res = await act(body.battle._id, { type: 'swap', pokemonId: String(pikachu) });
        expect(res.body.battle.status).toBe('active');
        const fin = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const xp = fin.body.events.filter((e) => e.type === 'xp');
        // Lo debilita Pikachu (nivel 20): 10·12·0,5 = 60, la mitad para cada uno. Antes Eevee se llevaba 120
        expect(xp.map((e) => [e.pokemon, e.amount]).sort()).toEqual([['eevee', 30], ['pikachu', 30]]);
    });

    test('Repartir Exp.: la mitad para quien ha luchado y la otra mitad para quien lo lleva sin luchar', async () => {
        const [, holder] = await team({}, { name: 'eevee', id: 133 });
        await Pokemon.updateOne({ _id: holder._id }, { heldItem: 'exp-share' });
        enemySpec = [{ name: 'pidgey', level: 5, hp: 1, baseStat: 10 }];
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const xp = res.body.events.filter((e) => e.type === 'xp');
        expect(xp.map((e) => [e.pokemon, e.amount, Boolean(e.share)]).sort()).toEqual([['eevee', 30, true], ['pikachu', 30, false]]);
    });

    test('Repartir Exp.: si lo llevan varios, se reparten su mitad', async () => {
        const [, eevee, rattata] = await team({}, { name: 'eevee', id: 133 }, { name: 'rattata', id: 19 });
        await Pokemon.updateMany({ _id: { $in: [eevee._id, rattata._id] } }, { heldItem: 'exp-share' });
        enemySpec = [{ name: 'pidgey', level: 5, hp: 1, baseStat: 10 }];
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const xp = res.body.events.filter((e) => e.type === 'xp');
        expect(xp.map((e) => [e.pokemon, e.amount, Boolean(e.share)]).sort()).toEqual([['eevee', 15, true], ['pikachu', 30, false], ['rattata', 15, true]]);
    });

    test('mientras hay un combate de entrenador no se puede empezar otro', async () => {
        await team({});
        await post('/api/battle/trainer');
        expect((await post('/api/battle/wild')).status).toBe(409);
    });

    test('gimnasio: varios entrenadores seguidos y al ganar sube el nivel máximo', async () => {
        // (el líder lleva su estrella al nivel del combate: 20)
        await team({ level: 30 });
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

        // Cada entrenador llega con su frase de entrada (la de su tipo: genérico)
        expect(body.battle.trainer.intro).toBeTruthy();
        expect(body.battle.trainer.sprite).toBe('acetrainer');

        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r1.body.events).toContainEqual(expect.objectContaining({ type: 'next-trainer', trainer: 'Cuca' }));
        // Toni dice su frase al perder; entra Cuca con la suya
        expect(r1.body.events).toContainEqual(expect.objectContaining({ type: 'leader-says', leader: 'Toni' }));
        expect(r1.body.events).toContainEqual(expect.objectContaining({ type: 'trainer-intro', trainer: 'Cuca' }));

        const r2 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        // Sin levelBonus, el de Ajustes (10): escrito 10 + 10 = 20, que en el juego es 25 (ver la curva)
        expect(r2.body.events.at(-1)).toMatchObject({ type: 'won', maxLevel: 25 });
        expect((await User.findById(ash._id)).maxLevel).toBe(25);
    });
});

describe('frases de los entrenadores', () => {
    test('al empezar, al perder y al ganar, del tipo del entrenador', async () => {
        const { TRAINER_TYPES } = await import('../../content/trainerLines.js');
        await team({});
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', trainers: [{ title: 'Pescador', name: 'Tomás', species: ['magikarp'] }] });
        enemySpec = [{ hp: 1 }];
        const { body } = await post('/api/battle/trainer');
        expect(body.battle.trainer).toMatchObject({ name: 'Pescador Tomás', sprite: 'fisherman' });
        // setRandom(0,5): la frase del medio de cada lista
        expect(body.battle.trainer.intro).toBe(TRAINER_TYPES.pescador.intro[5]);
        // Puede llevar varios pokemon: hasta que acabe el combate
        const events = [];
        for (let i = 0; i < 8 && events.at(-1)?.type !== 'won'; i++) events.push(...(await act(body.battle._id, { type: 'move', moveIndex: 0 })).body.events);
        expect(events.at(-1)).toMatchObject({ type: 'won' });
        expect(events).toContainEqual(expect.objectContaining({ type: 'leader-says', leader: 'Pescador Tomás', text: TRAINER_TYPES.pescador.lose[5], sprite: 'fisherman' }));
    });

    test('sin nombre en la zona, sale uno de la lista de su título', async () => {
        const { defaultNames } = await import('../../content/trainerLines.js');
        await team({});
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', trainers: [{ title: 'Montañera', name: '', species: ['geodude'] }] });
        const { body } = await post('/api/battle/trainer');
        const [, ...rest] = body.battle.trainer.name.split(' ');
        expect(body.battle.trainer.name.startsWith('Montañera ')).toBe(true);
        expect(defaultNames('Montañera')).toContain(rest.join(' '));
    });

    test('si gana el entrenador, dice su frase de victoria', async () => {
        const { TRAINER_TYPES } = await import('../../content/trainerLines.js');
        await team({ hp: 1, baseStat: 5 });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', trainers: [{ title: 'Karateka', name: 'Kai', species: ['machop'] }] });
        enemySpec = [{ baseStat: 200, level: 30 }];
        const { body } = await post('/api/battle/trainer');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'leader-says', text: TRAINER_TYPES.karateka.win[5] }));
        expect(res.body.events.at(-1)).toMatchObject({ type: 'lost' });
    });
});

describe('experiencia', () => {
    test('fórmulas', () => {
        expect(xpToNext(5)).toBe(75);
        expect(xpToNext(50)).toBe(3000);
        expect(xpReward(5, 5, 'wild')).toBe(60);
        expect(xpReward(5, 5, 'trainer')).toBe(90);
        expect(xpReward(2, 10, 'wild')).toBe(12);   // ratio mínimo 0,5
        expect(xpReward(30, 5, 'wild')).toBe(720);  // ratio máximo 2
    });

    test('la experiencia sobrante se guarda; varios niveles de golpe', async () => {
        const [mine] = await team({});
        enemySpec = [{ name: 'raticate', level: 20, hp: 1, baseStat: 5 }];   // lento para que ataque yo primero · 20·12·2 = 480 -> 75+96+119+144 = 434: de nivel 5 a 9 y sobran 46
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events.filter((e) => e.type === 'level-up').map((e) => e.level)).toEqual([6, 7, 8, 9]);
        // Cada subida lleva lo que ha subido cada estadística y su valor
        const up = res.body.events.find((e) => e.type === 'level-up');
        expect(up.stats.map((x) => x.stat)).toEqual(['hp', 'attack', 'defense', 'spAttack', 'spDefense', 'speed']);
        expect(up.stats.every((x) => x.gain >= 0 && x.value > 0)).toBe(true);
        expect(up.stats.find((x) => x.stat === 'hp').gain).toBeGreaterThan(0);
        // La barra se anima tramo a tramo: se llena en cada nivel y al final queda en 46/171
        expect(res.body.events.find((e) => e.type === 'xp').bar).toEqual([
            { level: 5, from: 0, to: 75, next: 75 }, { level: 6, from: 0, to: 96, next: 96 },
            { level: 7, from: 0, to: 119, next: 119 }, { level: 8, from: 0, to: 144, next: 144 },
            { level: 9, from: 0, to: 46, next: 171 },
        ]);
        const after = await Pokemon.findById(mine._id);
        expect(after.level).toBe(9);
        expect(after.xp).toBe(46);
        expect(after.toJSON().xpNext).toBe(171);
    });

    test('no se pasa del nivel máximo del entrenador', async () => {
        const [mine] = await team({ level: 10 });
        await User.updateOne({ _id: ash._id }, { maxLevel: 10 });
        enemySpec = [{ name: 'raticate', level: 30, hp: 1, baseStat: 5 }];
        const { body } = await post('/api/battle/wild');
        await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const after = await Pokemon.findById(mine._id);
        expect(after.level).toBe(10);
        expect(after.xp).toBe(xpToNext(10));
    });

    test('con hueco, el movimiento nuevo se aprende y se dice', async () => {
        await createMove({ name: 'quick-attack', power: 40, es: 'Ataque Rápido' });
        const [mine] = await team({});
        await Pokemon.updateOne({ _id: mine._id }, { moves: [{ name: 'quick-attack', level: 6, method: 'level-up' }] });
        enemySpec = [{ name: 'raticate', level: 8, hp: 1 }];
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'learn', pokemon: 'pikachu', move: 'Ataque Rápido', auto: true }));
        expect(res.body.events.some((e) => e.type === 'learn-move')).toBe(false);
        const after = await Pokemon.findById(mine._id);
        expect(after.activeMoves).toHaveLength(2);
        expect(after.pendingMoves).toEqual([]);
    });

    test('con cuatro movimientos, el nuevo queda pendiente para elegir', async () => {
        const moves = [];
        for (const name of ['tackle', 'growl', 'tail-whip', 'scratch']) moves.push(await createMove({ name }));
        await createMove({ name: 'quick-attack', power: 40, es: 'Ataque Rápido' });
        const [mine] = await team({ moves });
        await Pokemon.updateOne({ _id: mine._id }, { moves: [{ name: 'quick-attack', level: 6, method: 'level-up' }] });
        enemySpec = [{ name: 'raticate', level: 8, hp: 1 }];
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'learn-move', move: 'quick-attack', moveLabel: 'Ataque Rápido' }));
        const after = await Pokemon.findById(mine._id);
        expect(after.pendingMoves).toEqual(['quick-attack']);
        expect(after.activeMoves).toHaveLength(4);
        // el equipo trae los datos del movimiento pendiente para mostrarlo en castellano
        expect(after.toJSON().pendingMoveData[0].names[0].name).toBe('Ataque Rápido');
    });

    test('elegir qué olvidar o no aprenderlo', async () => {
        const moves = [];
        for (const name of ['tackle', 'growl', 'tail-whip', 'scratch']) moves.push(await createMove({ name }));
        await createMove({ name: 'quick-attack', power: 40, es: 'Ataque Rápido' });
        await createMove({ name: 'bite', power: 60 });
        const [mine] = await team({ moves });
        await Pokemon.updateOne({ _id: mine._id }, { pendingMoves: ['quick-attack', 'bite'] });
        const learn = (body) => post(`/api/user/pokemons/${mine._id}/learn`, body);

        expect((await learn({ move: 'hyper-beam', forget: 'growl' })).status).toBe(400);
        expect((await learn({ move: 'quick-attack', forget: 'surf' })).status).toBe(400);

        const ok = await learn({ move: 'quick-attack', forget: 'growl' });
        expect(ok.status).toBe(200);
        expect(ok.body.activeMoves.map((m) => m.name)).toEqual(['tackle', 'quick-attack', 'tail-whip', 'scratch']);
        expect(ok.body.pendingMoves).toEqual(['bite']);

        const skip = await learn({ move: 'bite', forget: null });
        expect(skip.body.pendingMoves).toEqual([]);
        expect(skip.body.activeMoves).toHaveLength(4);

        const gary = await userWithSession({ username: 'gary' });
        const ajeno = await api().post(`/api/user/pokemons/${mine._id}/learn`).set('Cookie', gary.cookie).send({ move: 'bite' });
        expect(ajeno.status).toBe(404);
    });
});

describe('captura', () => {
    const full = { hp: 30, maxHp: 30 };
    const low = { hp: 1, maxHp: 30 };
    const pct = (o) => Math.round(captureChance(o) * 100);

    test('cuenta la especie: con la vida llena, un Pidgey cae a menudo y un Dratini casi nunca', () => {
        expect(pct({ ...full, rate: 255 })).toBe(44);
        expect(pct({ ...full, rate: 45 })).toBe(12);
        expect(pct({ ...full, rate: 3 })).toBe(2);
    });

    test('cuentan la vida que le queda, la ball y el estado', () => {
        // Dratini (45): Poké / Super / Ultra con la vida llena y con 1 PS
        expect([1, 1.5, 2].map((ball) => pct({ ...full, rate: 45, ball }))).toEqual([12, 16, 20]);
        expect([1, 1.5, 2].map((ball) => pct({ ...low, rate: 45, ball }))).toEqual([27, 36, 45]);
        // Dormido, el doble de a
        expect(pct({ ...low, rate: 45, ball: 2, status: 'sleep' })).toBe(76);
        // Legendario (3) con 1 PS, dormido y Ultra Ball: difícil, pero no imposible
        expect(pct({ ...low, rate: 3, ball: 2, status: 'sleep' })).toBe(10);
        // La Master Ball, siempre
        expect(captureChance({ ...full, rate: 3, ball: 255 })).toBe(1);
        // Los multiplicadores de los Ajustes y los eventos también
        expect(captureChance({ ...full, rate: 45, boost: 2 })).toBeGreaterThan(captureChance({ ...full, rate: 45 }));
    });
});

describe('objetos, dinero y medallas', () => {
    test('sin balls no se puede capturar; la Ultra Ball captura mejor', async () => {
        await team({});
        await User.updateOne({ _id: ash._id }, { items: { 'poke-ball': 0, 'ultra-ball': 1 } });
        const { body } = await post('/api/battle/wild');
        expect((await act(body.battle._id, { type: 'capture' })).status).toBe(409);
        expect((await act(body.battle._id, { type: 'capture', ball: 'potion' })).status).toBe(400);
        // Vida llena (sin especie en la BD: ratio 255): Poké Ball 0,44; Ultra Ball 0,74 -> 0,6 solo con la Ultra
        expect(captureChance({ hp: 10, maxHp: 10, ball: 1 })).toBeLessThan(0.6);
        setRandom(() => 0.6);
        const res = await act(body.battle._id, { type: 'capture', ball: 'ultra-ball' });
        expect(res.body.battle.status).toBe('captured');
    });

    test('poción en combate: cura y gasta el turno', async () => {
        const [mine] = await team({ hp: 5 });
        enemySpec = [{ name: 'rattata', level: 3, baseStat: 200 }];
        const { body } = await post('/api/battle/wild');
        const res = await act(body.battle._id, { type: 'item', item: 'potion' });
        // pikachu de prueba a nivel 5: 23 PS máximos, así que la poción solo cura 18
        expect(res.body.events[0]).toMatchObject({ type: 'item', item: 'potion', amount: 18, hp: 23 });
        expect(res.body.events[1]).toMatchObject({ type: 'move', side: 'enemy' });
        expect((await User.findById(ash._id)).items.get('potion')).toBe(2);
        expect((await Pokemon.findById(mine._id)).hp).toBeLessThan(23);
        expect((await act(body.battle._id, { type: 'item', item: 'revive' })).status).toBe(409);
    });

    test('ganar da dinero; el gimnasio da medalla (una sola vez) y bonus', async () => {
        await team({ level: 9 });
        enemySpec = [{ hp: 1, level: 5 }];
        const gym = await Gym.create({ name: 'Pradera', maxLevel: 10, trainers: [{ name: 'Toni', pokemons: [{ id: '19', level: 5 }] }] });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', gym: gym._id });
        for (let i = 0; i < 2; i++) {
            const { body } = await post(`/api/battle/gym/${gym._id}`);
            // La segunda vez es revancha: ya tiene la medalla
            expect(body.battle.gym.rematch).toBe(i === 1);
            const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
            const types = res.body.events.map((e) => e.type);
            expect(types).toContain('money');
            expect(types.includes('badge')).toBe(i === 0);
            // Ganar un gimnasio da el sobre dorado; la revancha (se puede repetir), el de plata
            expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'pack', pack: i === 0 ? 'oro' : 'plata' }));
            await api().put('/api/user/pokemons/heal').set('Cookie', cookie);
        }
        const user = await User.findById(ash._id);
        expect(user.packs).toEqual({ oro: 1, plata: 1 });
        expect(user.badges).toHaveLength(1);
        expect(user.badges[0]).toMatchObject({ name: 'Pradera', zone: 'Llanuras Doradas' });
        // Revancha: los rivales suben hasta su nivel máximo (25 tras la medalla, 10 más que el combate, a 15) y el
        // premio, el de nivel 10 + 10 (el dinero sigue lo escrito)
        expect(user.money).toBe(1000 + (5 * 30 + 10 * 100) + (5 * 30 + 20 * 100));
    });

    test('premios propios del gimnasio: solo la primera vez; diálogo del líder; nivel máximo configurable', async () => {
        await team({ level: 9 });
        enemySpec = [{ hp: 1, level: 5 }];
        const gym = await Gym.create({
            name: 'Pradera', maxLevel: 15, leader: 'Trigo', trainers: [{ name: 'Toni', pokemons: [{ id: '19', level: 5 }] }],
            dialogue: { before: '¡Bienvenido!', after: 'Te lo has ganado.' },
            rewards: { levelBonus: 5, items: [{ item: 'tm-dig', quantity: 1 }, { item: 'potion', quantity: 3 }] },
        });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', gym: gym._id });
        for (let i = 0; i < 2; i++) {
            const { body } = await post(`/api/battle/gym/${gym._id}`);
            expect(body.battle.gym).toMatchObject({ leader: 'Trigo', intro: '¡Bienvenido!' });
            const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
            const rewards = res.body.events.filter((e) => e.type === 'reward-item').map((e) => e.item);
            expect(rewards).toEqual(i === 0 ? ['tm-dig', 'potion'] : []);
            expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'leader-says', leader: 'Trigo', text: 'Te lo has ganado.' }));
            // Escrito 15 + 5 = 20: en el juego, de 15 (el inicial) a 25
            if (i === 0) expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'max-level', from: 15, to: 25 }));
            await api().put('/api/user/pokemons/heal').set('Cookie', cookie);
        }
        const user = await User.findById(ash._id);
        expect(user.maxLevel).toBe(25);
        expect(user.items.get('tm-dig')).toBe(1);
    });

    test('mesetas: hay gimnasios que no suben el nivel máximo, y se dice', async () => {
        // El 4.º gimnasio (escrito 25 + 5): lucha a 30 y no sube de 30
        await team({ level: 19 });
        await User.updateOne({ _id: ash._id }, { maxLevel: 30 });
        enemySpec = [{ hp: 1, level: 5 }];
        const gym = await Gym.create({ name: 'Pradera', maxLevel: 25, rewards: { levelBonus: 5 }, trainers: [{ name: 'Toni', pokemons: [{ id: '19', level: 5 }] }] });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', gym: gym._id });
        const info = await api().get('/api/gyms/zone').set('Cookie', cookie);
        expect(info.body).toMatchObject({ level: 30, levelCap: null });
        const { body } = await post(`/api/battle/gym/${gym._id}`);
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'max-level-kept', level: 30 }));
        expect(res.body.events.some((e) => e.type === 'max-level')).toBe(false);
        expect((await User.findById(ash._id)).maxLevel).toBe(30);
    });

    test('acto II: el gimnasio lucha en la franja del acto, da su nivel máximo y premios mejores', async () => {
        await team({ level: 50 });
        await User.updateOne({ _id: ash._id }, { maxLevel: 50, champions: ['auria'], startRegion: 'auria', region: 'brumaria' });
        enemySpec = [{ hp: 1 }];
        const gym = await Gym.create({
            name: 'Brisa', region: 'brumaria', maxLevel: 15, trainers: [{ name: 'Céfiro', pokemons: [{ id: '16', level: 8 }] }],
            rewards: { levelBonus: 5, items: [{ item: 'potion', quantity: 3 }] },
        });
        await Zone.create({ name: 'Arrozales', habitat: 'grassland', region: 'brumaria', gym: gym._id });
        await User.updateOne({ _id: ash._id }, { zone: 'Arrozales' });

        const { body } = await post(`/api/battle/gym/${gym._id}`);
        expect(body.battle.gym.rematch).toBe(false);
        const battle = await Battle.findById(body.battle._id);
        // Nivel 15 escrito → 50 en el acto II; el líder lleva su estrella justo a ese nivel
        expect(battle.levelBoost).toBe(35);
        expect((await Pokemon.findById(battle.enemyTeam[0])).level).toBe(50);
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'max-level', from: 50, to: 54 }));
        expect(res.body.events.filter((e) => e.type === 'reward-item').map((e) => e.item)).toEqual(['super-potion']);
        const user = await User.findById(ash._id);
        expect(user.badges[0]).toMatchObject({ name: 'Brisa', region: 'brumaria' });
    });

    test('Liga: hacen falta las medallas; al ganarla, campeón y salón de la fama', async () => {
        await team({ level: 20 });
        enemySpec = [{ hp: 1, level: 5 }];
        const gym = await Gym.create({ name: 'Pradera', maxLevel: 10, trainers: [{ name: 'Toni', pokemons: [{ id: '19', level: 5 }] }] });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', gym: gym._id });
        await Gym.create({ name: 'Liga Añil', league: true, maxLevel: 50, trainers: [{ name: 'Lance', pokemons: [{ id: '149', level: 50 }] }] });

        const closed = await post('/api/battle/league');
        expect(closed.status).toBe(403);
        expect(closed.body.error).toMatch(/1 medallas/);
        expect((await api().get('/api/battle/league').set('Cookie', cookie)).body).toMatchObject({ exists: true, required: 1, unlocked: false });

        await User.updateOne({ _id: ash._id }, { $push: { badges: { gym: gym._id, name: 'Pradera' } } });
        const { body } = await post('/api/battle/league');
        expect(body.battle.gym).toMatchObject({ name: 'Liga Añil', league: true });
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'champion', times: 1 }));
        const user = await User.findById(ash._id);
        expect(user.championships).toBe(1);
        expect(user.hallOfFame[0].team[0]).toMatchObject({ name: 'pikachu', level: 20 });
    });

    test('primera Liga fuera de Auria: campeón solo de esa región, máximo 50, y Auria pasa a ser el acto II', async () => {
        await team({ level: 20 });
        enemySpec = [{ hp: 1, level: 5 }];
        const gym = await Gym.create({ name: 'Brisa', maxLevel: 10, region: 'brumaria', trainers: [{ name: 'Céfiro', pokemons: [{ id: '16', level: 10 }] }] });
        await Zone.create({ name: 'Senda', habitat: 'grassland', region: 'brumaria', gym: gym._id });
        await Gym.create({ name: 'Liga Bruma', league: true, region: 'brumaria', maxLevel: 60, rewards: { levelBonus: 10 }, trainers: [{ name: 'Albor', pokemons: [{ id: '149', level: 60 }] }] });
        await User.updateOne({ _id: ash._id }, { $set: { zone: 'Senda', region: 'brumaria', startRegion: 'brumaria', maxLevel: 45, champions: [], championships: 0,
            badges: [{ gym: gym._id, name: 'Brisa', region: 'brumaria' }] } });

        const { body } = await post('/api/battle/league');
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'max-level', from: 45, to: 50 }));
        const user = await User.findById(ash._id);
        expect([...user.champions]).toEqual(['brumaria']);
        expect(user.championships).toBe(1);
        expect(user.maxLevel).toBe(50);
        expect(user.travel.visited).toEqual(['brumaria']);
        expect(gymLevels(user, { region: 'auria', maxLevel: 10, rewards: { levelBonus: 5 } }).level).toBe(50);
    });

    test('Torre: entrenadores seguidos, racha y récord; perder no reinicia a un Iron Man', async () => {
        const [mine] = await team({ level: 10 });
        await User.updateOne({ _id: ash._id }, { ironMan: true });
        enemySpec = [{ hp: 1, level: 10 }];
        const { body } = await post('/api/battle/tower');
        expect(body.battle).toMatchObject({ kind: 'tower', tower: { streak: 0 } });
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        // Tres rivales con 1 PS: el primero cae y sale el siguiente del mismo entrenador
        expect(r1.body.events.some((e) => e.type === 'enemy-switch')).toBe(true);
        await act(body.battle._id, { type: 'move', moveIndex: 0 });
        enemySpec = [{ level: 60, baseStat: 200 }];
        const r3 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r3.body.events).toContainEqual(expect.objectContaining({ type: 'next-trainer', streak: 1 }));
        // El siguiente entrenador es muy fuerte: el jugador acaba perdiendo
        await Pokemon.updateOne({ _id: mine._id }, { hp: 1 });
        const lost = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(lost.body.events).toContainEqual(expect.objectContaining({ type: 'tower-end', streak: 1, record: 1 }));
        expect(lost.body.events.find((e) => e.type === 'lost').ironMan).toBe(false);
        const user = await User.findById(ash._id);
        expect(user.towerRecord).toBe(1);
        expect(user.pokemons).toHaveLength(1); // no se ha reiniciado
    });

    test('tienda: comprar con dinero suficiente', async () => {
        const shop = await api().get('/api/shop').set('Cookie', cookie);
        expect(shop.body.find((i) => i.key === 'great-ball')).toMatchObject({ price: 600, kind: 'ball' });
        const ok = await post('/api/shop/buy', { item: 'great-ball', quantity: 1 });
        expect(ok.body).toMatchObject({ money: 400, items: { 'great-ball': 1, 'poke-ball': 5 } });
        expect((await post('/api/shop/buy', { item: 'great-ball', quantity: 1 })).status).toBe(409);
        expect((await post('/api/shop/buy', { item: 'bola-inexistente', quantity: 1 })).status).toBe(400);
        expect((await post('/api/shop/buy', { item: 'potion', quantity: -3 })).status).toBe(400);
    });

    test('mochila fuera de combate: curar, y piedras solo donde tienen efecto', async () => {
        const [mine] = await team({ hp: 1 });
        await Pokemon.updateOne({ _id: mine._id }, { status: 'poison', evolutions: [{ name: 'pikachu' }, { name: 'raichu', trigger: 'use-item', item: { name: 'thunder-stone' } }] });
        await User.updateOne({ _id: ash._id }, { money: 5000 });
        const use = (item) => post('/api/bag/use', { item, pokemonId: String(mine._id) });

        const potion = await use('potion');
        expect(potion.body.event).toMatchObject({ amount: 20, hp: 21 });
        expect(potion.body.bag.items.potion).toBe(2);
        expect((await use('full-heal')).status).toBe(409); // no tiene
        await post('/api/shop/buy', { item: 'full-heal', quantity: 1 });
        expect((await use('full-heal')).body.pokemon.status).toBeNull();

        await User.updateOne({ _id: ash._id }, { $set: { 'items.fire-stone': 1 } });
        const fire = await use('fire-stone');
        expect(fire.status).toBe(409);
        expect(fire.body.error).toMatch('no tiene efecto');
    });
});

describe('PP', () => {
    test('se gastan entre combates y se recuperan en el Centro Pokémon o con un Elixir', async () => {
        const [mine] = await team({});
        enemySpec = [{ name: 'rattata', level: 2, hp: 1 }];
        let { body } = await post('/api/battle/wild');
        await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect((await Pokemon.findById(mine._id)).movePp.get('tackle')).toBe(34);

        // Siguiente combate: siguen gastados
        ({ body } = await post('/api/battle/wild'));
        expect(body.battle.moves[0]).toMatchObject({ name: 'tackle', ppLeft: 34 });
        await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect((await Pokemon.findById(mine._id)).movePp.get('tackle')).toBe(33);

        // Elixir fuera de combate: +10 (sin pasar del máximo)
        await User.updateOne({ _id: ash._id }, { 'items.elixir': 1, 'items.max-elixir': 1 });
        await Pokemon.updateOne({ _id: mine._id }, { 'movePp.tackle': 5 });
        const used = await api().post('/api/bag/use').set('Cookie', cookie).send({ item: 'elixir', pokemonId: mine._id });
        expect(used.status).toBe(200);
        expect(used.body.event).toMatchObject({ pp: 10 });
        expect((await Pokemon.findById(mine._id)).movePp.get('tackle')).toBe(15);
        expect((await api().post('/api/bag/use').set('Cookie', cookie).send({ item: 'max-elixir', pokemonId: mine._id })).status).toBe(200);
        expect((await Pokemon.findById(mine._id)).movePp.get('tackle')).toBeUndefined(); // lleno
        await User.updateOne({ _id: ash._id }, { 'items.max-elixir': 1 });
        expect((await api().post('/api/bag/use').set('Cookie', cookie).send({ item: 'max-elixir', pokemonId: mine._id })).status).toBe(409);

        // Centro Pokémon: todo lleno
        await Pokemon.updateOne({ _id: mine._id }, { 'movePp.tackle': 1 });
        await api().put('/api/user/pokemons/heal').set('Cookie', cookie);
        expect((await Pokemon.findById(mine._id)).movePp.size).toBe(0);
    });

    test('un Elixir en combate cuenta para el combate en curso', async () => {
        const [mine] = await team({});
        enemySpec = [{ name: 'rattata', level: 2, baseStat: 200 }];
        await Pokemon.updateOne({ _id: mine._id }, { 'movePp.tackle': 3 });
        await User.updateOne({ _id: ash._id }, { 'items.max-elixir': 1 });
        const { body } = await post('/api/battle/wild');
        expect(body.battle.moves[0].ppLeft).toBe(3);
        await act(body.battle._id, { type: 'move', moveIndex: 0 });
        const res = await act(body.battle._id, { type: 'item', item: 'max-elixir', pokemonId: String(mine._id) });
        expect(res.status).toBe(200);
        expect(res.body.battle.moves[0].ppLeft).toBe(35);
    });
});

describe('rival', () => {
    const get = (path) => api().get(path).set('Cookie', cookie);
    const setRival = (extra = {}) => User.updateOne({ _id: ash._id }, { $set: { rival: { key: 'noa', starter: 'charmander', beaten: [] }, ...extra } });

    test('al elegir el inicial toca un rival con el inicial que tiene ventaja', async () => {
        const { ensureRival } = await import('../../src/rival.js');
        const user = { capturedPokemons: [] };
        ensureRival(user, 7, () => 0);
        expect(user.rival).toMatchObject({ key: 'alex', starter: 'bulbasaur', beaten: [] });
        // Cuentas antiguas: según el inicial que capturaron
        const old = { capturedPokemons: [4, 16] };
        expect(ensureRival(old, null, () => 0).starter).toBe('squirtle');
    });

    test('te espera en su zona; su equipo crece; al ganarle da premio una vez y no vuelve a salir', async () => {
        await team({ level: 30, baseStat: 200 });
        enemySpec = [{ hp: 1, level: 14 }];
        await setRival({ zone: 'Bosque Susurrante', badges: [{ name: 'Pradera' }] });
        const { body: view } = await get('/api/battle/rival');
        expect(view).toMatchObject({ name: 'Noa', beaten: 0, pending: { id: 'gen1-1', size: 2 } });
        expect(view.pending.intro).toContain('ash');

        const start = await post('/api/battle/rival');
        expect(start.body.battle.rival.intro).toBeTruthy();
        expect(start.body.battle.enemyTeam).toHaveLength(2);
        expect(start.body.battle.trainer.name).toBe('Noa');
        let res;
        for (let i = 0; i < 2; i++) res = await act(start.body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.battle.status).toBe('won');
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'money', amount: 800, rival: true }));
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'leader-says', leader: 'Noa' }));

        const after = await User.findById(ash._id);
        expect(after.rival.beaten).toEqual(['gen1-1']);
        expect((await get('/api/battle/rival')).body.pending).toBeNull();
        expect((await post('/api/battle/rival')).status).toBe(409);
    });

    test('nada más elegir el inicial te reta con el suyo, al mismo nivel, en cualquier zona', async () => {
        await team({ level: 5, baseStat: 200 });
        enemySpec = [{ hp: 1 }];
        await setRival({ zone: 'Llanuras Doradas', startRegion: 'auria' });
        await User.updateOne({ _id: ash._id }, { $set: { 'rival.firstPending': true } });
        const { body: view } = await get('/api/battle/rival');
        expect(view.pending).toMatchObject({ id: 'auria-0', size: 1, level: 5 });
        expect(view.total).toBe(15); // el primero no cuenta en la lista de encuentros
        const start = await post('/api/battle/rival');
        expect(start.body.battle.enemyTeam).toHaveLength(1);
        expect(start.body.battle.rival.intro).toMatch(/pokemon|combatir/i);
        const res = await act(start.body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.battle.status).toBe('won');
        const after = await User.findById(ash._id);
        expect(after.rival).toMatchObject({ firstPending: false, beaten: ['auria-0'] });
        expect((await get('/api/battle/rival')).body.pending).toBeNull();
    });

    test('perder el primer combate no tiene consecuencias: se curan y no vuelve a salir', async () => {
        const [mine] = await team({ level: 5, baseStat: 10, hp: 1 });
        enemySpec = [{ level: 5, baseStat: 200 }];
        await setRival({ startRegion: 'auria', ironMan: true });
        await User.updateOne({ _id: ash._id }, { $set: { 'rival.firstPending': true } });
        const start = await post('/api/battle/rival');
        const res = await act(start.body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.battle.status).toBe('lost');
        expect(res.body.events.at(-1)).toMatchObject({ type: 'lost', harmless: true, ironMan: false });
        const healed = await Pokemon.findById(mine._id);
        expect(healed.hp).toBe(healed.maxHp);
        const after = await User.findById(ash._id);
        expect(after.pokemons).toHaveLength(1); // modo Iron Man: no se reinicia la partida
        expect(after.rival).toMatchObject({ firstPending: false, beaten: ['auria-0'] });
    });

    test('sin rival en la zona no se puede retar', async () => {
        await team({});
        await setRival({ zone: 'Llanuras Doradas' });
        expect((await post('/api/battle/rival')).status).toBe(409);
    });
});

describe('explorar', () => {
    test('con un salvaje a medias, explorar lo abandona; con un entrenador a medias, no deja', async () => {
        await team({});
        enemySpec = [{ name: 'pidgey', level: 5 }];
        const wild = await post('/api/battle/wild');
        expect(wild.status).toBe(200);
        expect((await post('/api/battle/explore')).status).toBe(200);
        expect((await Battle.findById(wild.body.battle._id)).status).toBe('abandoned');

        enemySpec = [{ name: 'pidgey', level: 5 }, { name: 'pidgey', level: 5 }];
        expect((await post('/api/battle/trainer')).status).toBe(200);
        expect((await post('/api/battle/explore')).status).toBe(409);
    });

    test('a veces sale un evento: objetos (con máximo diario), curación o rastro; si no, combate', async () => {
        const { exploreStep } = await import('../../src/explore.js');
        const [mine] = await team({ hp: 3 });
        const user = await User.findById(ash._id);
        const teamDocs = [await Pokemon.findById(mine._id)];
        // 0.9 > probabilidad de evento: combate
        expect(await exploreStep(user, teamDocs, () => 0.9)).toEqual({ kind: 'battle' });
        // 0: evento; el primero de la lista con peso es encontrar un objeto
        const found = await exploreStep(user, teamDocs, () => 0);
        expect(found.event).toMatchObject({ type: 'find-item', item: 'potion', quantity: 1 });
        expect(user.items.get('potion')).toBe(4);
        // Con el máximo diario gastado ya no hay hallazgos: cura (está herido) o rastro
        user.explore = { date: new Date().toISOString().slice(0, 10), finds: 999 };
        const healed = await exploreStep(user, teamDocs, () => 0);
        expect(healed.event.type).toBe('healer');
        expect((await Pokemon.findById(mine._id)).hp).toBe(mine.maxHp);
    });

    test('el rastro hace más raros los siguientes salvajes de la zona y se gasta', async () => {
        const { useTrail, TRAIL_ENCOUNTERS } = await import('../../src/explore.js');
        const { spawnWeight } = await import('../../src/spawns.js');
        const user = { zone: 'Bosque', trail: { zone: 'Bosque', left: TRAIL_ENCOUNTERS } };
        for (let i = 0; i < TRAIL_ENCOUNTERS; i++) expect(useTrail(user)).toBe(true);
        expect(useTrail(user)).toBe(false);
        const rare = { name: 'scyther', rarity: 'rare', types: [] };
        expect(spawnWeight(rare, { trail: true })).toBe(spawnWeight(rare) * 4);
    });
});

describe('Equipo Ocaso', () => {
    const get = (path) => api().get(path).set('Cookie', cookie);
    const inForest = () => User.updateOne({ _id: ash._id }, { $set: { zone: 'Bosque Susurrante', badges: [{ name: 'Pradera' }] } });
    const winNext = async () => {
        const start = await post('/api/battle/villain');
        expect(start.status).toBe(200);
        let res;
        for (let i = 0; i < 6 && (!res || res.body.battle.status === 'active'); i++) res = await act(start.body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.battle.status).toBe('won');
        await api().put('/api/user/pokemons/heal').set('Cookie', cookie);
        return { start, res };
    };

    test('capítulo: tres combates en orden; el gimnasio está cerrado hasta terminarlo; premio al final', async () => {
        await team({ level: 30, baseStat: 200 });
        enemySpec = [{ hp: 1, level: 12 }];
        await inForest();
        const gym = await Gym.create({ name: 'Enramada', maxLevel: 15, trainers: [{ name: 'Hiedra', pokemons: [{ id: '12', level: 15 }] }] });
        await Zone.create({ name: 'Bosque Susurrante', habitat: 'forest', gym: gym._id });

        const view = (await get('/api/battle/villain')).body;
        expect(view.active).toMatchObject({ id: 'gen1-bosque', step: 1, steps: 3, trainer: 'Recluta de Ocaso', blocksGym: true });
        const closed = await post(`/api/battle/gym/${gym._id}`);
        expect(closed.status).toBe(409);
        expect(closed.body.error).toMatch(/cerrado/);
        expect((await get('/api/gyms/zone')).body.blocked).toMatch(/cerrado/);

        const first = await winNext();
        expect(first.start.body.battle.villain).toMatchObject({ step: 1, steps: 3 });
        expect(first.start.body.battle.villain.intro).toBeTruthy();
        expect(first.res.body.events).toContainEqual(expect.objectContaining({ type: 'villain-progress', done: 1, total: 3 }));
        await winNext();
        const last = await winNext();
        expect(last.start.body.battle.trainer.name).toBe('Grajo, administrador de Ocaso');
        expect(last.res.body.events).toContainEqual(expect.objectContaining({ type: 'story', title: 'Redes en el bosque' }));
        expect(last.res.body.events).toContainEqual(expect.objectContaining({ type: 'reward-item', item: 'tm-toxic' }));

        expect((await get('/api/battle/villain')).body.active).toBeNull();
        expect((await post('/api/battle/villain')).status).toBe(409);
        expect((await get('/api/gyms/zone')).body.blocked).toBeNull();
        expect((await post(`/api/battle/gym/${gym._id}`)).status).toBe(200);
    });

    test('sin las medallas necesarias o fuera de su zona no aparece', async () => {
        await team({});
        await User.updateOne({ _id: ash._id }, { $set: { zone: 'Bosque Susurrante', badges: [] } });
        expect((await get('/api/battle/villain')).body.active).toBeNull();
        await User.updateOne({ _id: ash._id }, { $set: { zone: 'Llanuras Doradas', badges: [{ name: 'x' }] } });
        expect((await get('/api/battle/villain')).body.active).toBeNull();
    });

    test('si te ganan, el paso no avanza y dicen su frase', async () => {
        await team({ level: 3, hp: 1 });
        enemySpec = [{ level: 30, baseStat: 200 }];
        await inForest();
        const start = await post('/api/battle/villain');
        const res = await act(start.body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.battle.status).toBe('lost');
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'leader-says', leader: 'Recluta de Ocaso' }));
        expect((await User.findById(ash._id)).villain).toBeFalsy();
    });
});

describe('leyendas', () => {
    const get = (path) => api().get(path).set('Cookie', cookie);
    const champion = (extra = {}) => User.updateOne({ _id: ash._id }, { $set: {
        championships: 1, badges: Array.from({ length: 8 }, (_, i) => ({ name: `M${i}` })), ...extra } });

    test('no aparecen hasta echar a Umbra del Santuario; después, las aves en su zona y pistas del resto', async () => {
        await team({});
        await champion({ zone: 'Bahía Coralina' });
        expect((await get('/api/battle/legends')).body).toMatchObject({ here: null, clues: [] });
        expect((await post('/api/battle/legendary')).status).toBe(409);

        await User.updateOne({ _id: ash._id }, { $set: { villain: { progress: { 'gen1-santuario': 3 } } } });
        const view = (await get('/api/battle/legends')).body;
        // Escrita a 60, como la Liga: en el acto I, 45
        expect(view.here).toMatchObject({ id: 'articuno', level: 45 });
        expect(view.clues.map((c) => c.zone)).toEqual(['Metrópolis Luminosa', 'Cañón Escarpado']);
    });

    test('combate salvaje especial: se puede capturar (cuesta más) y entonces deja de esperar', async () => {
        await team({ level: 60 });
        enemySpec = [{ name: 'articuno', id: 144, level: 60, hp: 1 }];
        await champion({ zone: 'Bahía Coralina', villain: { progress: { 'gen1-santuario': 3 } }, items: { 'master-ball': 1 } });
        const start = await post('/api/battle/legendary');
        expect(start.body.error).toBeUndefined();
        expect(start.status).toBe(200);
        expect(start.body.battle.kind).toBe('wild');
        expect(start.body.battle.legendary.intro).toMatch(/pájaro de cristal/);
        const res = await act(start.body.battle._id, { type: 'capture', ball: 'master-ball' });
        expect(res.body.battle.status).toBe('captured');
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'story', title: 'Leyenda' }));
        expect((await get('/api/battle/legends')).body.here).toBeNull();
    });

    test('Mewtwo espera en el Santuario cuando tienes las tres aves', async () => {
        await team({});
        await champion({ zone: 'Santuario Arcano', villain: { progress: { 'gen1-santuario': 3 } }, capturedPokemons: [144, 145, 146] });
        expect((await get('/api/battle/legends')).body.here).toMatchObject({ id: 'mewtwo', level: 50 });
    });
});

describe('diario del explorador: el final', () => {
    const get = (path) => api().get(path).set('Cookie', cookie);
    const allPages = async (extra = {}) => {
        const { PAGES } = await import('../../content/explorer.js');
        await User.updateOne({ _id: ash._id }, { $set: { champions: ['auria', 'brumaria', 'coralia'], championships: 3,
            explorer: { pages: PAGES.map((p) => ({ id: p.id, date: new Date(), seen: true })), stage: 0 }, ...extra } });
    };
    const winFinale = async () => {
        const start = await post('/api/battle/finale');
        expect(start.body.error).toBeUndefined();
        let res;
        for (let i = 0; i < 12 && (!res || res.body.battle.status === 'active'); i++) res = await act(start.body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.battle.status).toBe('won');
        await api().put('/api/user/pokemons/heal').set('Cookie', cookie);
        return { start, res };
    };

    test('sin todas las páginas no se puede zarpar', async () => {
        await team({});
        expect((await post('/api/battle/finale')).status).toBe(409);
        expect((await get('/api/game/journal')).body.story.finale).toBeNull();
    });

    test('Umbra, Ariadna y la leyenda, en orden; al capturarla, el final queda hecho con su premio y carta', async () => {
        await team({ level: 100, baseStat: 300 });
        enemySpec = [{ hp: 1, level: 90 }];
        await allPages({ items: { 'master-ball': 1 } });
        const journal = (await get('/api/game/journal')).body;
        expect(journal.story.finale).toMatchObject({ place: 'Isla Meridiana', stage: 0, steps: 3, done: false, current: { id: 'umbra', kind: 'battle' } });
        // Con las tres Ligas, acto III: niveles al final de la franja
        expect(journal.story.finale.current.level).toBe(100);
        // Brisa avisa de que puedes zarpar
        expect(journal.mail.map((m) => m.id)).toContain('explorer-boat');

        const umbra = await winFinale();
        expect(umbra.start.body.battle.kind).toBe('story');
        expect(umbra.start.body.battle.story).toMatchObject({ place: 'Isla Meridiana', title: 'La playa' });
        expect(umbra.start.body.battle.trainer.name).toBe('Umbra, jefe de Ocaso');
        expect(umbra.res.body.events).toContainEqual(expect.objectContaining({ type: 'story', title: 'La playa' }));

        const ariadna = await winFinale();
        expect(ariadna.start.body.battle.trainer).toMatchObject({ name: 'Ariadna, la exploradora', sprite: 'veteranf' });
        expect((await get('/api/game/journal')).body.story.finale.current).toMatchObject({ id: 'deoxys', kind: 'legend' });

        const legend = await post('/api/battle/finale');
        expect(legend.body.battle.kind).toBe('wild');
        expect(legend.body.battle.legendary.intro).toMatch(/estrella/);
        const res = await act(legend.body.battle._id, { type: 'capture', ball: 'master-ball' });
        expect(res.body.battle.status).toBe('captured');
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'story', title: 'La última página' }));
        expect(res.body.events).toContainEqual(expect.objectContaining({ type: 'reward-item', item: 'master-ball' }));

        const after = (await get('/api/game/journal')).body;
        expect(after.story.finale).toMatchObject({ done: true, current: null, epilogue: expect.stringMatching(/Deoxys/) });
        expect(after.mail.map((m) => m.id)).toContain('explorer-thanks');
        expect((await post('/api/battle/finale')).status).toBe(409);
    });

    test('si pierdes contra Umbra, el paso no avanza', async () => {
        await team({ level: 3, hp: 1 });
        enemySpec = [{ level: 90, baseStat: 300 }];
        await allPages();
        const start = await post('/api/battle/finale');
        const res = await act(start.body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.battle.status).toBe('lost');
        expect((await User.findById(ash._id)).explorer.stage).toBe(0);
    });
});

describe('empezar de cero', () => {
    test('borra los pokemon y el progreso, conserva la cuenta y deja cambiar el modo Ironman', async () => {
        const [mine] = await team({});
        await User.updateOne({ _id: ash._id }, { $set: { money: 99999, championships: 2, rival: { key: 'noa', starter: 'squirtle', beaten: ['gen1-1'] }, villain: { progress: { x: 1 } }, ironMan: true } });
        const res = await api().put('/api/user/reset').set('Cookie', cookie).send({ ironMan: false });
        expect(res.status).toBe(200);
        expect(res.body.ironMan).toBe(false);
        const user = await User.findById(ash._id);
        expect(user.pokemons).toHaveLength(0);
        expect(user.championships).toBe(0);
        expect(user.rival).toBeNull();
        expect(user.villain).toBeNull();
        expect(user.money).toBe(1000);
        expect(user.ironMan).toBe(false);
        expect(await Pokemon.findById(mine._id)).toBeNull();
        // Sin indicar el modo, se queda como estaba
        await api().put('/api/user/reset').set('Cookie', cookie).send({});
        expect((await User.findById(ash._id)).ironMan).toBe(false);
    });
});

describe('orden del equipo', () => {
    test('los cambios del combate son temporales: al acabar, el equipo vuelve a su orden (lo capturado, al final)', async () => {
        const [first, second, third] = await team({}, { name: 'eevee', id: 133 }, { name: 'ditto', id: 132 });
        const order = () => User.findById(ash._id).then((u) => u.pokemons.map(String));
        const original = [first, second, third].map((p) => String(p._id));
        // Huye tras cambiar dos veces
        let { body } = await post('/api/battle/wild');
        await act(body.battle._id, { type: 'swap', pokemonId: String(third._id) });
        expect((await order())[0]).toBe(String(third._id));
        const fled = await act(body.battle._id, { type: 'run' });
        expect(fled.body.battle.status).toBe('fled');
        expect(await order()).toEqual(original);
        // Captura tras cambiar: el nuevo, al final
        ({ body } = await post('/api/battle/wild'));
        await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) });
        setRandom(() => 0);
        const caught = await act(body.battle._id, { type: 'capture' });
        expect(caught.body.battle.status).toBe('captured');
        const after = await order();
        expect(after.slice(0, 3)).toEqual(original);
        expect(after).toHaveLength(4);
        // Abandonar uno a medias (al empezar otro) también lo deja como estaba
        setRandom(() => 0.5);
        ({ body } = await post('/api/battle/wild'));
        await act(body.battle._id, { type: 'swap', pokemonId: String(third._id) });
        await Battle.updateOne({ _id: body.battle._id }, { expiresAt: new Date(Date.now() - 1000) });
        await post('/api/battle/wild');
        expect((await order()).slice(0, 3)).toEqual(original);
    });
});

describe('experiencia de quien se retira', () => {
    const xpFor = (events, pokemon) => events.filter((e) => e.type === 'xp' && e.id === String(pokemon._id));

    test('cambiar de pokemon nada más empezar: el que se retira también cuenta (estuvo frente al rival)', async () => {
        const [first, second] = await team({}, { name: 'bulbasaur', id: 1 });
        enemySpec = [{ name: 'rattata', level: 3, hp: 1 }];
        const { body } = await post('/api/battle/trainer');
        await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) });
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(res.body.events.some((e) => e.type === 'faint' && e.side === 'enemy')).toBe(true);
        expect(xpFor(res.body.events, second).length).toBe(1);
        expect(xpFor(res.body.events, first).length).toBe(1);
    });

    test('cambio gratis tras debilitar a uno: el que se retira no se lleva la experiencia del siguiente', async () => {
        const [first, second] = await team({}, { name: 'bulbasaur', id: 1 });
        enemySpec = [{ name: 'rattata', level: 3, hp: 1 }];
        const { body } = await post('/api/battle/trainer');
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r1.body.battle.pending).toBe('free-switch');
        await act(body.battle._id, { type: 'switch', pokemonId: String(second._id) });
        const r2 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(xpFor(r2.body.events, second).length).toBe(1);
        expect(xpFor(r2.body.events, first)).toEqual([]);
    });
});

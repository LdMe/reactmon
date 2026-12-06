import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { createPokemon, createUser, createType } from '../helpers/factories.js';
import Move from '../../src/models/templates/move.js';
import Type from '../../src/models/templates/type.js';
import {
    createPvpBattle, submitPvpAction, viewFor, eventsFor, forfeitPvp, setPvpRandom, PVP_LEVEL,
} from '../../src/battle/pvp.js';
import Pokemon from '../../src/models/pokemon.js';
import { api } from '../helpers/factories.js';
import { login } from '../helpers/factories.js';
import User from '../../src/models/user.js';

let ash, gary;

beforeEach(async () => {
    setPvpRandom(() => 0.5);
    ash = await createUser({ username: 'ash' });
    gary = await createUser({ username: 'gary' });
});
afterEach(() => setPvpRandom(null));

const makeMove = async (name, { power = 0, damageClass = 'status' } = {}) => {
    const type = await Type.findOne({ name: 'normal' }) || await createType('normal');
    return await Move.findOne({ name }) || Move.create({ name, power, accuracy: 100, pp: 10, priority: 0, damage_class: { name: damageClass }, type: type._id, names: [] });
};
const move = (battle, username, moveIndex = 0) => submitPvpAction(username, battle._id, { type: 'move', moveIndex });

describe('PvP en el servidor', () => {
    test('copias a nivel 50 con la vida llena; los pokemon reales no cambian', async () => {
        const real = await createPokemon({ owner: ash, level: 7, hp: 3, name: 'pikachu', id: 25 });
        await createPokemon({ owner: gary, level: 60, name: 'onix', id: 95 });
        const battle = await createPvpBattle('ash', 'gary');
        const view = viewFor(battle, 'ash');
        expect(view.me.active).toMatchObject({ name: 'pikachu', level: PVP_LEVEL });
        expect(view.me.active.hp).toBe(view.me.active.maxHp);
        expect(view.rival.active.name).toBe('onix');
        expect(view.moves[0]).toMatchObject({ name: 'tackle', ppLeft: 35 });

        await move(battle, 'ash');
        await move(battle, 'gary');
        const after = await Pokemon.findById(real._id);
        expect(after.hp).toBe(3);
        expect(after.level).toBe(7);
    });

    test('nivel 50 iguala nivel y stats; en niveles reales cuentan el nivel y la calidad', async () => {
        const good = await createPokemon({ owner: ash, level: 7 });
        await Pokemon.updateOne({ _id: good._id }, { $set: { 'stats.$[].multiplier': 1.25 } });
        await createPokemon({ owner: gary, level: 60 });
        const statsOf = (battle, i) => battle.players[i].team[0].combatant.stats;

        const fair = await createPvpBattle('ash', 'gary');
        expect(statsOf(fair, 0)).toEqual(statsOf(fair, 1));

        await forfeitPvp('ash', fair._id);
        const real = await createPvpBattle('ash', 'gary', { mode: 'real' });
        expect(statsOf(real, 0).attack).toBeLessThan(statsOf(real, 1).attack);
        // Nivel 7 con stats ×1,25: floor(2 × 50 × 1,25 × 7 / 100) + 5
        expect(statsOf(real, 0).attack).toBe(Math.floor(2 * 50 * 1.25 * 7 / 100) + 5);
    });

    test('modo niveles reales: cada copia con su nivel y la vida llena', async () => {
        await createPokemon({ owner: ash, level: 7, hp: 3 });
        await createPokemon({ owner: gary, level: 60 });
        const battle = await createPvpBattle('ash', 'gary', { mode: 'real' });
        const view = viewFor(battle, 'ash');
        expect(view.mode).toBe('real');
        expect(view.me.active.level).toBe(7);
        expect(view.rival.active.level).toBe(60);
        expect(view.me.active.hp).toBe(view.me.active.maxHp);
        expect(view.rival.active.maxHp).toBeGreaterThan(view.me.active.maxHp);
        await expect(createPvpBattle('ash', 'gary', { mode: 'trampa' })).rejects.toThrow('Modo');
    });

    test('turnos simultáneos: hasta que eligen los dos no pasa nada', async () => {
        await createPokemon({ owner: ash, baseStat: 80 });
        await createPokemon({ owner: gary });
        const battle = await createPvpBattle('ash', 'gary');

        const first = await move(battle, 'ash');
        expect(first.resolved).toBe(false);
        expect(viewFor(first.battle, 'ash').waitingForRival).toBe(true);
        await expect(move(battle, 'ash')).rejects.toThrow('espera al rival');

        const second = await move(battle, 'gary');
        expect(second.resolved).toBe(true);
        // ash es más rápido: ataca primero. Cada uno lo ve desde su lado.
        const forAsh = eventsFor(second.battle, 'ash', second.events).filter((e) => e.type === 'move');
        const forGary = eventsFor(second.battle, 'gary', second.events).filter((e) => e.type === 'move');
        expect(forAsh.map((e) => e.side)).toEqual(['player', 'enemy']);
        expect(forGary.map((e) => e.side)).toEqual(['enemy', 'player']);
        expect(viewFor(second.battle, 'ash').moves[0].ppLeft).toBe(34);
    });

    test('el cambio va antes que los ataques y el rival golpea al que entra', async () => {
        await createPokemon({ owner: ash, name: 'pikachu' });
        await createPokemon({ owner: ash, name: 'bulbasaur', id: 1 });
        await createPokemon({ owner: gary });
        const battle = await createPvpBattle('ash', 'gary');
        await submitPvpAction('ash', battle._id, { type: 'swap', index: 1 });
        const r = await move(battle, 'gary');
        const events = eventsFor(r.battle, 'ash', r.events);
        expect(events.map((e) => `${e.type}:${e.side}`)).toEqual(['swap:player', 'move:enemy']);
        const view = viewFor(r.battle, 'ash');
        expect(view.me.active.name).toBe('bulbasaur');
        expect(view.me.active.hp).toBeLessThan(view.me.active.maxHp);
        expect(view.me.team[0].hp).toBe(view.me.team[0].maxHp);
    });

    test('quien se queda sin pokemon pierde; los dos lo ven desde su lado', async () => {
        await createPokemon({ owner: ash, baseStat: 200 });
        await createPokemon({ owner: gary, baseStat: 5 });
        let battle = await createPvpBattle('ash', 'gary');
        let result;
        for (let i = 0; i < 20; i++) {
            await move(battle, 'ash');
            result = await move(battle, 'gary');
            if (result.battle.status !== 'active') break;
        }
        expect(result.battle.winner).toBe('ash');
        expect(eventsFor(result.battle, 'ash', result.events).at(-1)).toMatchObject({ type: 'won', reason: 'fainted' });
        expect(eventsFor(result.battle, 'gary', result.events).at(-1)).toMatchObject({ type: 'lost' });
        await expect(move(battle, 'ash')).rejects.toThrow('terminado');
    });

    test('si cae el tuyo y pueden salir varios, eliges cuál; luego el rival puede cambiar sin gastar turno', async () => {
        await createPokemon({ owner: ash, baseStat: 200 });
        await createPokemon({ owner: ash, baseStat: 200, name: 'bulbasaur', id: 1 });
        await createPokemon({ owner: gary, baseStat: 5 });
        await createPokemon({ owner: gary, baseStat: 5, name: 'squirtle', id: 7 });
        await createPokemon({ owner: gary, baseStat: 5, name: 'charmander', id: 4 });
        const battle = await createPvpBattle('ash', 'gary');
        let result;
        for (let i = 0; i < 20; i++) {
            await move(battle, 'ash');
            result = await move(battle, 'gary');
            if (viewFor(result.battle, 'gary').choice) break;
        }
        const garyView = viewFor(result.battle, 'gary');
        expect(garyView.choice).toBe('replace');
        expect(viewFor(result.battle, 'ash').rivalChoosing).toBe(true);
        expect(eventsFor(result.battle, 'gary', result.events)).toContainEqual(expect.objectContaining({ type: 'choose-next', side: 'player' }));
        // Hasta que elige, no puede atacar
        await expect(move(battle, 'gary')).rejects.toThrow('Elige');
        await expect(submitPvpAction('gary', battle._id, { type: 'switch' })).rejects.toThrow('Elige');

        const chosen = await submitPvpAction('gary', battle._id, { type: 'switch', index: 2 });
        expect(chosen.resolved).toBe(true);
        expect(viewFor(chosen.battle, 'gary').me.active.name).toBe('charmander');
        // Ya ha salido: ash puede cambiar sin gastar turno
        expect(eventsFor(chosen.battle, 'ash', chosen.events)).toContainEqual({ type: 'switch-offer', side: 'player' });
        expect(viewFor(chosen.battle, 'ash').choice).toBe('free-switch');
        const shifted = await submitPvpAction('ash', battle._id, { type: 'switch', index: 1 });
        expect(eventsFor(shifted.battle, 'gary', shifted.events)).toEqual([expect.objectContaining({ type: 'swap', side: 'enemy', pokemon: 'bulbasaur' })]);
        expect(viewFor(shifted.battle, 'ash').choice).toBeNull();
        // El turno sigue con normalidad
        expect((await move(battle, 'ash')).resolved).toBe(false);
        expect((await move(battle, 'gary')).resolved).toBe(true);
    });

    test('rendirse termina el combate sin esperar al rival', async () => {
        await createPokemon({ owner: ash });
        await createPokemon({ owner: gary });
        const battle = await createPvpBattle('ash', 'gary');
        const r = await submitPvpAction('gary', battle._id, { type: 'surrender' });
        expect(r.resolved).toBe(true);
        expect(r.battle.winner).toBe('ash');
    });

    test('desconexión: pierde quien no vuelve', async () => {
        await createPokemon({ owner: ash });
        await createPokemon({ owner: gary });
        const battle = await createPvpBattle('ash', 'gary');
        const r = await forfeitPvp('ash', battle._id);
        expect(r.battle.winner).toBe('gary');
        expect(eventsFor(r.battle, 'gary', r.events).at(-1)).toMatchObject({ type: 'won', reason: 'disconnected' });
    });

    test('no se puede estar en dos PvP, ni luchar sin pokemon, ni contra uno mismo; un tercero no puede actuar', async () => {
        await createPokemon({ owner: ash });
        await createPokemon({ owner: gary });
        await createUser({ username: 'brock' });
        await expect(createPvpBattle('ash', 'ash')).rejects.toThrow();
        await expect(createPvpBattle('ash', 'brock')).rejects.toThrow('no tiene pokemons');
        const battle = await createPvpBattle('ash', 'gary');
        await expect(createPvpBattle('gary', 'ash')).rejects.toThrow('ya está en un combate');
        await expect(move(battle, 'brock')).rejects.toThrow('no encontrado');
    });

    test('GET /battle/current informa del PvP en curso', async () => {
        await createPokemon({ owner: ash });
        await createPokemon({ owner: gary });
        await createPvpBattle('ash', 'gary');
        const res = await api().get('/api/battle/current').set('Cookie', await login('ash'));
        expect(res.body.battle).toBeNull();
        expect(res.body.pvp.rival.username).toBe('gary');
    });

    test('/pokemon/attack ya no existe', async () => {
        const res = await api().post('/api/pokemon/attack').set('Cookie', await login('ash')).send({});
        expect(res.status).toBe(404);
    });
});

describe('clasificación', () => {
    test('ordena por medallas, capturas y victorias PvP, sin datos privados', async () => {
        await createPokemon({ owner: ash });
        await createPokemon({ owner: gary });
        await User.updateOne({ username: 'gary' }, { badges: [{ name: 'Pradera' }], capturedPokemons: [1, 4] });
        await User.updateOne({ username: 'ash' }, { capturedPokemons: [1, 4, 7] });
        const battle = await createPvpBattle('ash', 'gary');
        await submitPvpAction('gary', battle._id, { type: 'surrender' });

        const res = await api().get('/api/leaderboard').set('Cookie', await login('ash'));
        expect(res.body.map((r) => r.username)).toEqual(['gary', 'ash']);
        expect(res.body[1]).toMatchObject({ position: 2, badges: 0, captured: 3, pvpWins: 1 });
        expect(res.body[0].password).toBeUndefined();
        expect(Object.keys(res.body[0]).sort()).toEqual(['appearance', 'badges', 'captured', 'championships', 'ironMan', 'maxLevel', 'position', 'pvpWins', 'title', 'towerRecord', 'username']);
    });
});

describe('PvP: Relevo y Persecución', () => {
    test('Relevo: quien lo usa elige quién sale y le pasa las etapas', async () => {
        await createPokemon({ owner: ash, name: 'ninjask', id: 291, moves: [await makeMove('baton-pass')] });
        await createPokemon({ owner: ash, name: 'pikachu', id: 25 });
        await createPokemon({ owner: gary, name: 'onix', id: 95 });
        let battle = await createPvpBattle('ash', 'gary');
        battle.players[0].team[0].combatant.stages = { attack: 2 };
        battle.markModified('players');
        await battle.save();
        await move(battle, 'ash');
        const { events, battle: after } = await move(battle, 'gary');
        expect(events.map((e) => e.type)).toContain('baton-pass');
        expect(viewFor(after, 'ash').choice).toBe('replace');
        const swapped = await submitPvpAction('ash', battle._id, { type: 'switch', index: 1 });
        battle = swapped.battle;
        expect(battle.players[0].active).toBe(1);
        expect(battle.players[0].team[1].combatant.stages.attack).toBe(2);
    });

    test('Persecución golpea al que se retira antes del cambio', async () => {
        await createPokemon({ owner: ash, name: 'pikachu', id: 25 });
        await createPokemon({ owner: ash, name: 'bulbasaur', id: 1 });
        await createPokemon({ owner: gary, name: 'houndour', id: 228, moves: [await makeMove('pursuit', { power: 40, damageClass: 'physical' })] });
        const battle = await createPvpBattle('ash', 'gary');
        await submitPvpAction('ash', battle._id, { type: 'swap', index: 1 });
        const { events, battle: after } = await move(battle, 'gary');
        const kinds = events.map((e) => e.type);
        expect(kinds.indexOf('pursuit')).toBeLessThan(kinds.indexOf('swap'));
        const [outgoing, incoming] = after.players[0].team.map((copy) => copy.combatant);
        expect(outgoing.hp).toBeLessThan(outgoing.maxHp);
        expect(incoming.hp).toBe(incoming.maxHp);
    });
});

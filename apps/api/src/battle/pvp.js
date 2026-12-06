import Battle, { BATTLE_TTL_MS } from '../models/battle.js';
import User from '../models/user.js';
import { trackMissions, todayKey } from '../missions.js';
import { givePack, packSources } from '../packs.js';
import HttpError from '../utils/httpError.js';
import { getMaxHp } from '../controllers/pokemon/statsController.js';
import { resolveTurn, pickPlayerMove, isLocked, leaveBattle, moveRestrictions, batonPassOf } from './engine.js';
import { labelEvents, trapsByAbility } from './traits.js';
import { allItems } from '../items.js';
import { ensureGenders } from '../breeding.js';
import { toCombatant, loadPokemons, metronomePoolFor } from './snapshot.js';
import { abilityOf } from './traits.js';

/**
 * PvP del estadio, resuelto en el servidor con el mismo motor que los combates contra la máquina.
 *
 * - Cada jugador lucha con COPIAS de su equipo con la vida llena: los pokemon reales no se tocan.
 *   Quien reta elige el modo: 'level50' (todos a PVP_LEVEL y con las stats de la media de su especie,
 *   justo aunque los equipos tengan niveles y calidades distintos) o 'real' (cada pokemon con su nivel
 *   y sus stats: lo trabajado criando cuenta).
 * - Turnos simultáneos: cada jugador envía su acción; cuando están las dos se resuelve el turno.
 * - Los eventos se guardan con el índice del jugador (0 = quien retó) y se traducen a
 *   'player'/'enemy' según quién los mire.
 */

export const PVP_LEVEL = 50;
export const PVP_MODES = ['level50', 'real'];

let rng = Math.random;
export const setPvpRandom = (fn) => { rng = fn || Math.random; };

const other = (index) => 1 - index;

/** Copia de un pokemon para el PvP: datos para mostrarlo + combatiente del motor. */
const toPvpCopy = (pokemon, mode) => {
    // Nivel 50: mismo nivel para todos y multiplicadores a 1 (las stats de la media de la especie)
    const source = mode === 'real' ? pokemon : {
        _id: pokemon._id,
        name: pokemon.name,
        level: PVP_LEVEL,
        weight: pokemon.weight,
        types: pokemon.types,
        stats: (pokemon.stats || []).map((s) => ({ base_stat: s.base_stat, stat: s.stat, multiplier: 1 })),
        activeMoves: pokemon.activeMoves,
        heldItem: pokemon.heldItem,
        ability: abilityOf(pokemon),
    };
    const level = source.level;
    const maxHp = getMaxHp({ stats: JSON.parse(JSON.stringify(source.stats)), level });
    // Copia limpia: vida llena, sin estados alterados ni etapas
    const base = toCombatant(source, null);
    // PP llenos: el estadio no gasta los PP de los pokemon de verdad
    const combatant = { ...base, level, hp: maxHp, maxHp, status: null, sleepTurns: 0, moves: base.moves.map((m) => ({ ...m, ppLeft: m.pp })) };
    return {
        display: {
            name: pokemon.name,
            id: pokemon.id,
            sprites: pokemon.sprites,
            shiny: pokemon.shiny,
            types: pokemon.types,
        },
        combatant,
    };
};

const buildTeam = async (user, mode) => {
    const team = await loadPokemons(user.pokemons);
    if (team.length === 0) throw new HttpError(409, `${user.username} no tiene pokemons`);
    await ensureGenders(team); // Atracción

    return team.map((pokemon) => toPvpCopy(pokemon, mode));
};

export const getActivePvp = (username) =>
    Battle.findOne({ kind: 'pvp', status: 'active', 'players.username': username });

/** Empieza un PvP entre quien retó (índice 0) y quien aceptó (índice 1). */
export const createPvpBattle = async (challengerName, accepterName, { mode = 'level50' } = {}) => {
    if (!PVP_MODES.includes(mode)) throw new HttpError(400, 'Modo de combate no válido');
    if (challengerName === accepterName) throw new HttpError(400, 'No puedes luchar contra ti mismo');
    const [challenger, accepter] = await Promise.all([
        User.findOne({ username: challengerName }),
        User.findOne({ username: accepterName }),
    ]);
    if (!challenger || !accepter) throw new HttpError(404, 'Usuario no encontrado');
    for (const name of [challengerName, accepterName]) {
        if (await getActivePvp(name)) throw new HttpError(409, `${name} ya está en un combate`);
    }
    const players = await Promise.all([challenger, accepter].map(async (user) => ({
        user: user._id,
        username: user.username,
        appearance: user.appearance || null,
        team: await buildTeam(user, mode),
        active: 0,
        pending: null,
    })));
    return Battle.create({ user: challenger._id, kind: 'pvp', pvpMode: mode, players });
};

const playerIndex = (battle, username) => {
    const index = battle.players.findIndex((p) => p.username === username);
    if (index === -1) throw new HttpError(404, 'Combate no encontrado');
    return index;
};

const activeOf = (player) => player.team[player.active];
/** Pokemon que entra en un cambio: su posición en el equipo y su vida en ese momento (para la pantalla). */
const entering = (player) => {
    const { combatant } = activeOf(player);
    return { index: player.active, hp: combatant.hp, maxHp: combatant.maxHp, status: combatant.status || null };
};

const firstAlive = (player) => player.team.findIndex((p) => p.combatant.hp > 0);

/** Lo que ve `username`: su equipo completo con movimientos y PP; del rival, solo lo visible. */
export const viewFor = (battle, username) => {
    const me = playerIndex(battle, username);
    const show = (player, i, copy) => ({
        ...copy.display,
        _id: `${battle._id}-${i}-${copy.display.id}`,
        index: i,
        status: copy.combatant.status || null,
        level: copy.combatant.level,
        hp: copy.combatant.hp,
        maxHp: copy.combatant.maxHp,
    });
    const side = (index) => {
        const player = battle.players[index];
        return {
            username: player.username,
            appearance: player.appearance || null,
            active: show(player, player.active, activeOf(player)),
            team: player.team.map((copy, i) => show(player, i, copy)),
        };
    };
    const mine = battle.players[me];
    return {
        _id: battle._id,
        kind: 'pvp',
        mode: battle.pvpMode || 'level50',
        status: battle.status,
        winner: battle.winner || null,
        turn: battle.turn,
        me: side(me),
        rival: side(other(me)),
        moves: activeOf(mine).combatant.moves.map(({ name, label, type, power, accuracy, pp, ppLeft, damageClass }) =>
            ({ name, label, type, power, accuracy, pp, ppLeft, damageClass })),
        waitingForRival: Boolean(mine.pending) && !battle.players[other(me)].pending,
        // Cambio sin gastar turno: 'replace' (ha caído el tuyo: elige cuál sale) o 'free-switch' (ha caído el del rival)
        choice: battle.status === 'active' ? mine.choice || null : null,
        rivalChoosing: battle.status === 'active' && battle.players[other(me)].choice === 'replace',
        locked: isLocked(activeOf(mine).combatant),
        // Movimientos que no puede elegir ahora (Anulación, Mofa, Tormento, Otra vez): { nombre: motivo }
        restrictions: moveRestrictions(activeOf(mine).combatant),
        field: battle.field ? { ...battle.field, player: battle.field[me === 0 ? 'player' : 'enemy'], enemy: battle.field[me === 0 ? 'enemy' : 'player'] } : null,
    };
};

/** Traduce los eventos (con índice de jugador) al punto de vista de `username`. */
export const eventsFor = (battle, username, events) => {
    const me = playerIndex(battle, username);
    return events.map(({ player, ...event }) => {
        const out = { ...event };
        if (player !== undefined) out.side = player === me ? 'player' : 'enemy';
        // Divide dolor: los PS van por lado del motor ("player" = jugador 0)
        if (event.playerHp !== undefined && me === 1) {
            out.playerHp = event.enemyHp;
            out.enemyHp = event.playerHp;
        }
        if (event.type === 'end') {
            return { type: battle.winner === username ? 'won' : 'lost', reason: event.reason, rival: battle.players[other(me)].username };
        }
        return out;
    });
};

/** Misión "ganar en el estadio" del ganador (no hace falta esperar a que se guarde). */
const trackPvpWin = async (username) => {
    const user = await User.findOne({ username });
    if (!user) return;
    trackMissions(user, [{ what: 'pvp' }]);
    // Sobre por la primera victoria del día en el estadio
    const key = packSources().pvp;
    if (key && user.pvpPackDate !== todayKey()) {
        givePack(user, key);
        user.pvpPackDate = todayKey();
    }
    await user.save();
};

const end = (battle, winnerIndex, reason, events) => {
    battle.status = 'won';
    battle.winner = battle.players[winnerIndex].username;
    events.push({ type: 'end', reason });
};

/** Resuelve el turno cuando los dos jugadores han elegido. Devuelve los eventos (con índice de jugador). */
const resolve = async (battle) => {
    const events = [];
    const [a, b] = battle.players;

    // 1. Rendiciones
    for (const i of [0, 1]) {
        if (battle.players[i].pending.type === 'surrender') {
            events.push({ type: 'surrender', player: i, username: battle.players[i].username });
            end(battle, other(i), 'surrender', events);
            return events;
        }
    }
    const moveOf = (player) => (player.pending.type === 'move'
        ? pickPlayerMove(activeOf(player).combatant, player.pending.moveIndex)
        : null);
    const itemNames = Object.fromEntries(Object.entries(allItems()).map(([key, item]) => [key, item.name]));
    // 2. Cambios (antes de los ataques). Persecución del rival golpea antes al que se retira, con el doble de potencia
    const pursued = [false, false];
    for (const i of [0, 1]) {
        const player = battle.players[i];
        const rival = battle.players[other(i)];
        const chase = player.pending.type === 'swap' && moveOf(rival);
        if (chase?.name === 'pursuit' && activeOf(rival).combatant.hp > 0) {
            const doubled = { ...chase, power: chase.power * 2 };
            const hit = resolveTurn({
                player: activeOf(battle.players[0]).combatant,
                enemy: activeOf(battle.players[1]).combatant,
                playerMove: i === 1 ? doubled : null,
                enemyMove: i === 0 ? doubled : null,
                rng,
                field: battle.field,
                endTurn: false,
            });
            activeOf(battle.players[0]).combatant = hit.player;
            activeOf(battle.players[1]).combatant = hit.enemy;
            battle.field = hit.field;
            events.push({ type: 'pursuit', player: other(i), pokemon: activeOf(rival).display.name, target: activeOf(player).display.name });
            labelEvents(hit.events, itemNames);
            for (const { side, ...e } of hit.events) events.push({ ...e, player: side === 'player' ? 0 : 1 });
            pursued[other(i)] = true;
        }
        if (player.pending.type === 'swap') {
            activeOf(player).combatant.stages = {};
            leaveBattle(activeOf(player).combatant);
            player.active = player.pending.index;
            events.push({ type: 'swap', player: i, pokemon: activeOf(player).display.name, username: player.username, ...entering(player) });
        }
    }
    // 3. Ataques, con el motor: "player" = jugador 0, "enemy" = jugador 1
    const canSwitch = Object.fromEntries([['player', a], ['enemy', b]].map(([side, p]) =>
        [side, p.team.some((copy, index) => index !== p.active && copy.combatant.hp > 0)]));
    const result = resolveTurn({
        player: activeOf(a).combatant,
        enemy: activeOf(b).combatant,
        playerMove: pursued[0] ? null : moveOf(a),
        enemyMove: pursued[1] ? null : moveOf(b),
        rng,
        field: battle.field,
        metronomePool: await metronomePoolFor(activeOf(a).combatant, activeOf(b).combatant),
        canSwitch,
    });
    battle.field = result.field;
    battle.markModified('field');
    activeOf(a).combatant = result.player;
    activeOf(b).combatant = result.enemy;
    // En 'move' side es quien ataca; en 'faint', quien cae. En los dos casos 'player' = jugador 0.
    labelEvents(result.events, itemNames);
    for (const { side, ...e } of result.events) {
        events.push({ ...e, player: side === 'player' ? 0 : 1 });
        // Campana cura / Aromaterapia: cura a todo su equipo
        if (e.type === 'heal-bell') {
            for (const copy of battle.players[side === 'player' ? 0 : 1].team) {
                copy.combatant.status = null;
                copy.combatant.sleepTurns = 0;
            }
        }
    }
    // 4. Pokemon debilitados: si pueden salir varios, el jugador elige cuál (acción 'switch'); si solo
    //    queda uno, sale solo; si no queda ninguno, pierde. Al otro se le ofrecerá cambiar sin gastar turno.
    const fainted = [0, 1].filter((i) => activeOf(battle.players[i]).combatant.hp <= 0);
    // Relevo: quien lo ha usado elige quién sale (hereda etapas y efectos)
    const passer = result.batonPass === 'player' ? 0 : result.batonPass === 'enemy' ? 1 : null;
    if (passer !== null && !fainted.includes(passer)) {
        const player = battle.players[passer];
        player.baton = batonPassOf(activeOf(player).combatant);
        player.choice = 'replace';
        events.push({ type: 'choose-next', player: passer, pokemon: activeOf(player).display.name, username: player.username, baton: true });
    }
    for (const i of fainted) {
        const player = battle.players[i];
        const next = firstAlive(player);
        if (next === -1) {
            end(battle, other(i), 'fainted', events);
            return events;
        }
        if (player.team.filter((p) => p.combatant.hp > 0).length > 1) {
            player.choice = 'replace';
            events.push({ type: 'choose-next', player: i, pokemon: activeOf(player).display.name, username: player.username });
        } else {
            player.active = next;
            events.push({ type: 'swap', player: i, pokemon: activeOf(player).display.name, username: player.username, forced: true, ...entering(player) });
        }
    }
    for (const i of [0, 1]) {
        if (fainted.includes(other(i)) && !fainted.includes(i)) battle.players[i].shiftPending = true;
    }
    offerFreeSwitch(battle, events);
    return events;
};

/** Cuando ya ha salido el nuevo del rival: cambiar sin gastar turno (si tiene a quién y no ha elegido ya). */
const offerFreeSwitch = (battle, events) => {
    if (battle.players.some((p) => p.choice === 'replace')) return;
    battle.players.forEach((player, i) => {
        if (!player.shiftPending) return;
        player.shiftPending = false;
        const others = player.team.filter((p, index) => index !== player.active && p.combatant.hp > 0).length;
        if (others === 0 || player.pending) return;
        player.choice = 'free-switch';
        events.push({ type: 'switch-offer', player: i });
    });
};

/** Cambio sin gastar turno ({ type: 'switch', index }; sin índice, seguir con el mismo si era opcional). */
const freeSwitch = (battle, me, action) => {
    const player = battle.players[me];
    if (!player.choice) throw new HttpError(409, 'Ahora no puedes cambiar sin gastar el turno');
    const events = [];
    if (action.index !== undefined && action.index !== null) {
        const index = Number(action.index);
        const target = player.team[index];
        if (!target || index === player.active) throw new HttpError(400, 'Cambio no válido');
        if (target.combatant.hp <= 0) throw new HttpError(409, 'Ese pokemon está debilitado');
        activeOf(player).combatant.stages = {};
        leaveBattle(activeOf(player).combatant);
        player.active = index;
        // Relevo: el que entra hereda las etapas y algunos efectos
        if (player.baton) {
            Object.assign(activeOf(player).combatant, { stages: player.baton.stages, volatile: { ...player.baton.volatile } });
            player.baton = null;
        }
        events.push({ type: 'swap', player: me, pokemon: activeOf(player).display.name, username: player.username, free: true, ...entering(player) });
    } else if (player.choice === 'replace') {
        throw new HttpError(400, 'Elige qué pokemon sale');
    }
    player.choice = null;
    offerFreeSwitch(battle, events);
    return events;
};

/**
 * Acción de un jugador: { type: 'move', moveIndex } | { type: 'swap', index } | { type: 'surrender' }.
 * Devuelve { resolved: false } si falta la del rival, o { resolved: true, events } con el turno resuelto.
 */
export const submitPvpAction = async (username, battleId, action = {}) => {
    const battle = await Battle.findById(battleId).catch(() => null);
    if (!battle || battle.kind !== 'pvp') throw new HttpError(404, 'Combate no encontrado');
    const me = playerIndex(battle, username);
    if (battle.status !== 'active') throw new HttpError(409, 'El combate ya ha terminado');
    const player = battle.players[me];
    if (action.type === 'switch') {
        const events = freeSwitch(battle, me, action);
        battle.log.push({ turn: battle.turn, events });
        battle.expiresAt = new Date(Date.now() + BATTLE_TTL_MS);
        battle.markModified('players');
        await battle.save();
        return { resolved: true, events, battle };
    }
    if (player.choice === 'replace' && action.type !== 'surrender') throw new HttpError(409, 'Elige qué pokemon sale');
    if (player.pending && action.type !== 'surrender') throw new HttpError(409, 'Ya has elegido; espera al rival');
    // Elegir otra cosa: sigue con el que tiene (descarta el cambio ofrecido)
    if (player.choice === 'free-switch') player.choice = null;

    switch (action.type) {
        case 'move':
            try {
                pickPlayerMove(activeOf(player).combatant, Number(action.moveIndex));
            } catch (e) {
                throw new HttpError(400, e.message);
            }
            player.pending = { type: 'move', moveIndex: Number(action.moveIndex) };
            break;
        case 'swap': {
            // Mal de ojo, Bloqueo, Telaraña: no puede cambiarse mientras siga el rival que lo usó
            const by = activeOf(player).combatant.volatile?.cantEscape;
            const rivalActive = activeOf(battle.players[other(me)]).combatant;
            if (by && by === rivalActive.id) throw new HttpError(409, 'No puedes cambiarte: no puede escapar');
            // Sombra Trampa, Trampa Arena, Imán
            if (trapsByAbility(rivalActive, activeOf(player).combatant)) throw new HttpError(409, 'No puedes cambiarte: la habilidad del rival te lo impide');
            const index = Number(action.index);
            const target = player.team[index];
            if (!target || index === player.active) throw new HttpError(400, 'Cambio no válido');
            if (target.combatant.hp <= 0) throw new HttpError(409, 'Ese pokemon está debilitado');
            player.pending = { type: 'swap', index };
            break;
        }
        case 'surrender':
            player.pending = { type: 'surrender' };
            break;
        default:
            throw new HttpError(400, 'Acción no válida');
    }

    // El rival aún elige qué pokemon sale: se espera a que lo saque (luego se resuelve el turno)
    const rivalReady = battle.players[other(me)].pending && battle.players[other(me)].choice !== 'replace';
    let events = null;
    if (action.type === 'surrender' || rivalReady) {
        if (action.type === 'surrender') {
            // Rendirse no espera al rival
            battle.players[other(me)].pending = battle.players[other(me)].pending || { type: 'wait' };
        }
        events = await resolve(battle);
        battle.players.forEach((p) => { p.pending = null; if (battle.status !== 'active') { p.choice = null; p.shiftPending = false; } });
        battle.turn += 1;
        battle.log.push({ turn: battle.turn, events });
    }
    battle.expiresAt = new Date(Date.now() + BATTLE_TTL_MS);
    battle.markModified('players');
    await battle.save();
    if (battle.status === 'won' && battle.winner) await trackPvpWin(battle.winner).catch(() => {});
    return events ? { resolved: true, events, battle } : { resolved: false, battle };
};

/** El jugador no ha vuelto a tiempo tras desconectarse: pierde. */
export const forfeitPvp = async (username, battleId) => {
    const battle = await Battle.findById(battleId);
    if (!battle || battle.status !== 'active') return null;
    const me = playerIndex(battle, username);
    const events = [{ type: 'disconnected', player: me, username }];
    end(battle, other(me), 'disconnected', events);
    battle.players.forEach((p) => { p.pending = null; });
    battle.log.push({ turn: battle.turn, events });
    battle.markModified('players');
    await battle.save();
    await trackPvpWin(battle.winner).catch(() => {});
    return { battle, events };
};

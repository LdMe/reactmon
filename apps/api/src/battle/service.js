import { timeFor, takeNextWild } from '../testMode.js';
import Battle, { BATTLE_TTL_MS } from '../models/battle.js';
import { getSettings } from '../settings.js';
import { activeEvents, eventMultiplierSync } from '../events.js';
import { trackMissions, happeningsFromEvents } from '../missions.js';
import { givePack, findPackType, packSources, giveNewPokemon } from '../packs.js';
import { ensureRival, pendingEncounter, rivalTeam, rivalName, rivalLines, encounterById, rivalPersonality, encounterRegion } from '../rival.js';
import { trainerStyle, gymStyle, rivalStyle, villainStyle, towerStyle, personalityLabel } from './personalities.js';
import { useTrail, useLure } from '../explore.js';
import { rumorSpeciesHere, confirmRumors } from '../journal.js';
import { addMoney } from '../economy.js';
import { labelEvents, abilityOf, trapsByAbility, runAway, naturalCure, hasPickup } from './traits.js';
import { chapterAct, stepTeam, nextStep, advanceChapter, chapterById, gymBlockedReason } from '../villains.js';
import { legendHere, legendById, legendLevel } from '../legends.js';
import { FINALE, finaleBattle, finaleLegend, finaleLevel, advanceFinale } from '../explorer.js';
import { takeHooked } from '../fishing.js';
import { takePhoto } from '../photos.js';
import { trackCommunity } from '../community.js';
import { postCapture } from '../board.js';
import { advanceEggs } from '../daycare.js';
import { prepareChallenge, resolveChallenge, forfeitChallenge, DOMAIN_LINES } from '../domain.js';
import Zone from '../models/templates/zone.js';
import SpeciesTemplate from '../models/templates/species.js';
import { MAX_POKEMON } from '../config/pokemon.js';
import Pokemon from '../models/pokemon.js';
import User from '../models/user.js';
import Gym from '../models/gym.js';
import HttpError from '../utils/httpError.js';
import pokemonController from '../controllers/pokemon/pokemonController.js';
import zoneController from '../controllers/pokemon/zoneController.js';
import userController from '../controllers/userController.js';
import { resolveTurn, chooseEnemyMove, pickPlayerMove, isLocked, moveRestrictions, batonPassOf } from './engine.js';
import { toCombatant, loadPokemons, ppKey, metronomePoolFor } from './snapshot.js';
import { gainXp, xpReward } from './experience.js';
import {
    getItem, consume, applyHealingItem, moneyForKo, moneyForGym, captureChance, addItems, countOf, MAX_ITEM_STACK, allItems,
} from '../items.js';
import { MAX_TEAM, storageFull } from '../storage.js';
import { markSeenAt, registerCaught } from '../pokedex.js';
import { gymSprite, trainerSprite } from '../style.js';
import { pickLines, withOwnLines, trainerFullName, namesForTitle } from '../trainerLines.js';
import { ensureGenders } from '../breeding.js';
import { DEFAULT_REGION, regionOfZone, userRegion, regionBadges, isChampionOf, championRegions, regionAct, actLevel, actRange, actRewards } from '../regions.js';
import { choosingRegion, ensureOffers, ensureTravel } from '../travel.js';

const itemNames = () => Object.fromEntries(Object.entries(allItems()).map(([key, item]) => [key, item.name]));

/** Objeto equipable que da experiencia sin luchar (ver reward). */
const EXP_SHARE = 'exp-share';
const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

let rng = Math.random;
/** Solo para tests: fija la aleatoriedad del servicio. */
export const setRandom = (fn) => { rng = fn || Math.random; };

/** Cómo se crean los rivales (documentos Pokemon guardados). Sustituible en tests, que no tienen PokeAPI. */
const defaultGenerators = {
    random: (level, trainer, zone, options) => pokemonController.getNewRandomPokemon(level, trainer, zone, options),
    bySpecies: (id, level) => pokemonController.getNewPokemon(id, { level, save: true, trainer: true }),
    // Especie de un entrenador de zona: con la forma que le toca por nivel
    trainerSpecies: (name, level, { smartMoves = true } = {}) => pokemonController.getNewPokemon(name, { level, save: true, trainer: true, adjustForm: true, smartMoves }),
    // Legendario de la historia: salvaje (se puede capturar), sin shiny
    legend: (name, level) => pokemonController.getNewPokemon(name, { level, save: true, adjustForm: true }),
    // Lo que pica al pescar: salvaje, puede ser shiny
    fish: (name, level) => pokemonController.getNewPokemon(name, { level, save: true, adjustForm: true, canBeShiny: true }),
    // Especies al azar para la Torre (sin legendarios ni míticos)
    towerSpecies: async (count) => {
        const species = await SpeciesTemplate.aggregate([
            { $match: { id: { $lte: MAX_POKEMON }, is_legendary: { $ne: true }, is_mythical: { $ne: true } } },
            { $sample: { size: count } },
            { $project: { name: 1 } },
        ]);
        return species.map((s) => s.name);
    },
};

/** Entrenadores genéricos (zonas sin entrenadores propios). */
/** Entrenadores genéricos (zonas sin entrenadores propios): un título al azar y un nombre de su lista. */
const GENERIC_TITLES = ['Joven', 'Campista', 'Chica', 'Montañero', 'Pescador', 'Cazabichos', 'Dominguera', 'Montañera', 'Karateka', 'Científico', 'Marinero', 'Ornitóloga'];
let generators = defaultGenerators;
export const setGenerators = (g) => { generators = g ? { ...defaultGenerators, ...g } : defaultGenerators; };

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const getUser = async (username) => {
    const user = await User.findOne({ username });
    if (!user) throw new HttpError(404, 'Usuario no encontrado');
    return user;
};


/**
 * Nivel de referencia del equipo: la media de sus tres pokemon de más nivel. Con el máximo, un solo
 * pokemon muy entrenado hacía que los rivales fueran demasiado fuertes para el resto del equipo.
 */
export const teamLevel = (team) => {
    const top = team.map((p) => p.level || 1).sort((a, b) => b - a).slice(0, 3);
    return top.length ? Math.max(1, Math.round(top.reduce((sum, l) => sum + l, 0) / top.length)) : 1;
};

/**
 * Estilos de los entrenadores de zona (cada uno sale con uno al azar):
 *   even    parejo: todos sus pokemon rondan el nivel del equipo (±15 %)
 *   mirror  espejo: cada uno se mide con uno de los tuyos, del más fuerte al más débil (±10 %)
 *   mixed   a medio camino entre los dos
 */
export const TRAINER_STYLES = ['even', 'mirror', 'mixed'];

/** Nivel entre 1 y 100 y, si la zona tiene rango para entrenadores, dentro de él. */
const clampLevel = (level, range = {}) => {
    let l = Math.round(level);
    if (range?.min) l = Math.max(range.min, l);
    if (range?.max) l = Math.min(range.max, l);
    return Math.min(100, Math.max(1, l));
};

/**
 * Niveles de los `count` pokemon de un entrenador de zona contra `team`, ordenados de menor a mayor
 * (su pokemon más fuerte sale el último). `range`: { min, max } de la zona para entrenadores.
 * Devuelve { style, levels }.
 */
export const trainerLevels = (team, count, { range = null, style = null, random = rng } = {}) => {
    const chosen = style || TRAINER_STYLES[Math.floor(random() * TRAINER_STYLES.length)];
    const reference = teamLevel(team);
    const sorted = team.map((p) => p.level || 1).sort((a, b) => b - a);
    const vary = (level, spread) => level * (1 - spread + random() * 2 * spread);
    const levels = Array.from({ length: count }, (_, i) => {
        const even = vary(reference, 0.15);
        // Si el rival lleva más pokemon que tú, los que sobran se miden con tu más débil
        const mirror = vary(sorted[i] ?? sorted.at(-1) ?? reference, 0.1);
        const level = chosen === 'even' ? even : chosen === 'mirror' ? mirror : (even + mirror) / 2;
        return clampLevel(level, range);
    });
    return { style: chosen, levels: levels.sort((a, b) => a - b) };
};

/** Borra los pokemon rivales (sin dueño) de un combate. */
const deleteEnemies = (battle) =>
    Pokemon.deleteMany({ _id: { $in: battle.enemyTeam }, owner: null });

/**
 * El equipo vuelve al orden de antes del combate (los cambios del combate no se quedan). Lo que entró durante
 * el combate (una captura), al final. Se guarda en la BD y, con `user`, también en memoria (para que al guardarlo
 * quien llama no vuelva a dejar el orden del combate).
 */
export const restoreTeamOrder = async (battle, user = null) => {
    if (!battle.teamOrder?.length || battle.kind === 'pvp') return;
    const doc = user || await User.findById(battle.user, { pokemons: 1 });
    if (!doc) return;
    const current = doc.pokemons.map(String);
    const before = battle.teamOrder.map(String).filter((id) => current.includes(id));
    const order = [...before, ...current.filter((id) => !before.includes(id))];
    if (order.every((id, i) => id === current[i])) return;
    if (user) user.pokemons = order;
    await User.updateOne({ _id: battle.user }, { $set: { pokemons: order } });
};

/** Termina el combate. `user`: el del combate en memoria, si quien llama lo tiene cargado. */
const finish = async (battle, status, user = null) => {
    battle.status = status;
    await deleteEnemies(battle);
    await restoreTeamOrder(battle, user);
};

/** Combate activo del usuario contra la máquina. Los caducados se cierran como abandonados. */
export const getActiveBattle = async (userId, user = null) => {
    const battle = await Battle.findOne({ user: userId, status: 'active', kind: { $ne: 'pvp' } });
    if (!battle) return null;
    if (battle.expiresAt < new Date()) {
        await finish(battle, 'abandoned', user);
        await battle.save();
        // Reto a un gimnasio dejado a medias: cuenta como perdido (ver domain.js)
        if (battle.kind === 'domain') await forfeitChallenge(battle, user);
        return null;
    }
    return battle;
};

/**
 * Antes de explorar: un salvaje a medias se abandona (como al empezar otro combate, equivale a huir);
 * uno de entrenador, gimnasio... no, hay que terminarlo.
 */
export const leaveWildBattle = async (username) => {
    const user = await getUser(username);
    const battle = await getActiveBattle(user._id, user);
    if (!battle) return;
    if (battle.kind !== 'wild' || battle.legendary) throw new HttpError(409, 'Tienes un combate sin terminar');
    await finish(battle, 'abandoned', user);
    await battle.save();
};

/** Para las rutas que cambian el equipo (curar, PC, cambiar orden, liberar). */
export const assertNoActiveBattle = async (username) => {
    const user = await getUser(username);
    if (await getActiveBattle(user._id, user)) {
        throw new HttpError(409, 'No puedes hacer eso en mitad de un combate');
    }
};

const markSeen = (user, pokemons) => {
    user.seenPokemons = [...new Set([...user.seenPokemons, ...pokemons.map((p) => p.id)])];
};

// ---------------------------------------------------------------------------
// Generación de rivales (la lógica de niveles es la que antes tenía el cliente)
// ---------------------------------------------------------------------------

/** Nivel de un salvaje: el rango fijo de la zona si lo tiene; si no, entre 1 y el máximo del equipo. */
/** Lo que bajan los salvajes y entrenadores de una zona respecto al nivel de su gimnasio (su mínimo). */
export const ZONE_FLOOR_MARGIN = 15;
/** Lo que pueden pasar a la media de tus tres mejores (para que no te arrollen si vas por detrás). */
export const TEAM_MARGIN = 5;
/** Al empezar, menos: un tercio de tu nivel (1 a nivel 5, 3 a nivel 9) hasta llegar a TEAM_MARGIN (a nivel 15). */
export const teamMargin = (level) => Math.min(TEAM_MARGIN, Math.max(1, Math.floor(level / 3)));

/**
 * Rango de nivel de salvajes y entrenadores de una zona (sin rango fijo en el panel):
 * - mínimo: el nivel de su gimnasio (`story`, ver zoneStoryLevel) − ZONE_FLOOR_MARGIN (al menos 2);
 * - máximo: tu nivel máximo, y además
 *   · salvajes (`wild`): nunca por encima de tu pokemon de más nivel (así empezar no se hace cuesta arriba);
 *   · entrenadores: no más de teamMargin por encima de tu equipo (ver teamLevel): son los fuertes.
 * En el final del juego, con el equipo en el máximo, salen cerca de tu nivel máximo y entrenar es rápido
 * (con el repartir experiencia, los recién capturados suben muchos niveles de golpe).
 */
const highestLevel = (team) => Math.max(1, ...team.map((p) => p.level || 1));
export const zoneLevelRange = (team, { story = null, cap = 100, wild = false } = {}) => {
    const top = wild ? highestLevel(team) : teamLevel(team) + teamMargin(teamLevel(team));
    const max = Math.max(2, Math.min(cap || 100, top));
    const floor = story ? Math.max(2, story - ZONE_FLOOR_MARGIN) : 2;
    return { min: Math.min(floor, max), max };
};

/** Un nivel del rango cargado hacia arriba: se tira dos veces y se queda el más alto (3 de cada 4, en la mitad alta). */
export const highLevelIn = ({ min, max }) => min + Math.floor(Math.max(rng(), rng()) * (max - min + 1));

/**
 * Nivel de un salvaje: con rango fijo en la zona (panel), dentro de él; si no, en zoneLevelRange. Siempre por
 * igual (los entrenadores de zona, en cambio, van cargados hacia arriba: ver generateTrainer).
 * `levels`: { story, cap } (ver zoneLevelRange).
 */
export const wildLevelFor = (zone, team, levels = {}) => {
    const { min, max } = zone?.wildLevel || {};
    const range = min || max
        ? { min: Math.max(1, min || 1), max: Math.max(Math.max(1, min || 1), Math.min(100, max || min)) }
        : zoneLevelRange(team, { ...levels, wild: true });
    return range.min + Math.floor(rng() * (range.max - range.min + 1));
};

/** Nivel del gimnasio de una zona en la historia (por las medallas que pide la zona), en su acto: el máximo con el que se llega. */
export const zoneStoryLevel = (zone, act = 0) => {
    if (!zone) return null;
    const written = zone.requiredChampion ? 70 : 10 + 5 * Math.min(7, zone.requiredBadges || 0);
    return actLevel(written, act);
};

/** Da un sobre (si la fuente tiene uno) y lo anuncia en el combate. */
const awardPack = async (user, key, events) => {
    if (!key) return;
    const pack = await findPackType(key);
    if (!pack) return;
    givePack(user, key);
    events.push({ type: 'pack', pack: key, name: pack.name, tier: pack.tier, color: pack.color });
};

/** Da objetos (hasta llenar cada hueco de la mochila) y los anuncia en el combate. */
const giveItems = (user, items, events) => {
    for (const { item, quantity } of items || []) {
        const qty = Math.max(1, quantity || 1);
        let catalog;
        try { catalog = getItem(item); } catch { continue; }
        const room = Math.max(0, MAX_ITEM_STACK - countOf(user, item));
        if (room > 0) addItems(user, item, Math.min(room, qty));
        events.push({ type: 'reward-item', item, name: catalog.name, quantity: qty });
    }
};

/**
 * Niveles que suben (o bajan) los entrenadores de un gimnasio o la Liga respecto a lo escrito: hasta el nivel
 * de la curva en el acto de su región (ver regions.js). Así, maxLevel + boost = nivel máximo del combate.
 */
const gymBoost = (user, gym, region) => (gym.maxLevel ? actLevel(gym.maxLevel, regionAct(user, region)) - gym.maxLevel : 0);
/** Lo que el boost tiene de más sobre el acto I (para el dinero, que sigue lo escrito como siempre). */
const extraBoost = (gym, boost = 0) => Math.max(0, boost - (gym.maxLevel ? actLevel(gym.maxLevel) - gym.maxLevel : 0));

/** Premios propios de un gimnasio la primera vez que se gana (ver models/gym.js), según el acto de su región. */
const giveGymRewards = async (user, gym, events) => {
    const rewards = gym.rewards || {};
    const act = regionAct(user, gym.region || userRegion(user));
    giveItems(user, actRewards({ items: rewards.items }, act).items, events);
    if (rewards.pokemon?.species) {
        const level = rewards.pokemon.level || gym.maxLevel || 10;
        const given = await giveNewPokemon(user, rewards.pokemon.species, actLevel(level, act));
        if (given) events.push({ type: 'reward-pokemon', ...given });
    }
    if (rewards.pack) await awardPack(user, rewards.pack, events);
};

/** Nivel de un salvaje de la zona del jugador (el rango de la zona está escrito: se traslada a su acto). */
const zoneWildLevel = (user, zone, team) => {
    const act = zone ? regionAct(user, regionOfZone(zone)) : 0;
    return wildLevelFor(zone && { wildLevel: actRange(zone.wildLevel, act) }, team, { story: zoneStoryLevel(zone, act), cap: user.maxLevel });
};

const generateWild = async (user, team) => {
    const zone = await Zone.findOne({ name: user.zone }, { wildLevel: 1, region: 1, generations: 1, requiredBadges: 1, requiredChampion: 1 }).lean();
    const level = zoneWildLevel(user, zone, team);
    // Rastro encontrado al explorar: este encuentro sale con más rareza
    const trail = useTrail(user);
    user.$locals.trailUsed = trail;
    // Cebo: salen muchos más del tipo elegido
    const lure = useLure(user);
    // Modo prueba: el salvaje elegido por el admin
    const next = takeNextWild(user);
    if (next) {
        const chosen = await pokemonController.getNewPokemon(next.species, {
            level: next.level || level, save: true, exact: true, canBeShiny: true, shinyChance: next.shiny ? 1 : 0,
            activeMoves: (next.moves || []).map((name) => ({ name })),
        });
        if (chosen?._id) return [chosen];
    }
    // Rumores sin confirmar de esta zona (y esta hora): esas especies salen más
    const time = timeFor(user);
    const pokemon = await generators.random(level, false, user.zone, { trail, lure, time, rumors: rumorSpeciesHere(user, time) });
    return pokemon ? [pokemon] : [];
};

/** Lo que ha picado al pescar: la especie que toca, al nivel de los salvajes de la zona (según la caña). */
const generateFishing = async (user, team) => {
    const { name, levelShift } = takeHooked(user, rng);
    const zone = await Zone.findOne({ name: user.zone }, { wildLevel: 1, region: 1, generations: 1, requiredBadges: 1, requiredChampion: 1 }).lean();
    const base = zoneWildLevel(user, zone, team);
    const pokemon = await generators.fish(name, Math.max(2, Math.min(100, base + levelShift)));
    return pokemon ? [pokemon] : [];
};

/**
 * Entrenador al azar: uno de los entrenadores propios de la zona (con especies de su lista)
 * o, si la zona no tiene, uno genérico con pokemon de la zona. Devuelve { name, pokemons }.
 */
const generateTrainer = async (user, team) => {
    // De 1 a uno más que tu equipo (con un solo pokemon, no siempre dos contra uno)
    const count = Math.min(MAX_TEAM, Math.floor(rng() * (team.length + 1)) + 1);
    const zone = await Zone.findOne({ name: user.zone }, { trainers: 1, trainerLevel: 1, region: 1, generations: 1, requiredBadges: 1, requiredChampion: 1 }).lean();
    // Rango de la zona (panel; escrito, se traslada a su acto) o, si no tiene, el de zoneLevelRange
    const act = zone ? regionAct(user, regionOfZone(zone)) : 0;
    const fixed = zone ? actRange(zone.trainerLevel, act) : null;
    // Con rango del panel, a la medida de tu equipo (ver trainerLevels); si no, en zoneLevelRange cargados hacia
    // arriba: más duros que los salvajes de la misma zona
    const levels = fixed?.min || fixed?.max
        ? trainerLevels(team, count, { range: fixed }).levels
        : Array.from({ length: count }, () => highLevelIn(zoneLevelRange(team, { story: zoneStoryLevel(zone, act), cap: user.maxLevel }))).sort((a, b) => a - b);
    const trainers = (zone?.trainers || []).filter((t) => t.species?.length);
    // Su personalidad sale de su título; los novatos no eligen bien ni sus movimientos
    if (trainers.length > 0) {
        const trainer = trainers[Math.floor(rng() * trainers.length)];
        // Nombre: uno de los de la zona (varios separados por comas) o, si no tiene, uno de su título
        const name = trainerFullName(trainer.title, trainer.name, rng);
        const ai = trainerStyle(name, rng);
        const pokemons = await Promise.all(levels.map((level) =>
            generators.trainerSpecies(trainer.species[Math.floor(rng() * trainer.species.length)], level, { smartMoves: ai.personality !== 'novato' })));
        return { name, ai, pokemons: pokemons.filter(Boolean) };
    }
    const name = trainerFullName(GENERIC_TITLES[Math.floor(rng() * GENERIC_TITLES.length)], '', rng);
    const ai = trainerStyle(name, rng);
    const pokemons = await Promise.all(levels.map((level) => generators.random(level, true, user.zone, { smartMoves: ai.personality !== 'novato' })));
    return { name, ai, pokemons: pokemons.filter(Boolean) };
};

/**
 * Niveles de un equipo de gimnasio o Liga con nivel máximo `cap`: se mantiene el orden de lo escrito, pero el
 * líder (y cada miembro de la Liga) va de cap − 5 a cap, con su estrella (el último) justo en cap, y los demás
 * entrenadores, de cap − 10 a cap − 5. Sin maxLevel en el gimnasio, lo escrito + boost.
 */
export const gymTeamLevels = (gym, written, boost = 0, leader = false) => {
    if (!gym.maxLevel) return written.map((l) => Math.min(100, (l || 5) + boost));
    const cap = Math.min(100, Math.max(1, gym.maxLevel + boost));
    const [low, high] = leader ? [cap - 5, cap] : [cap - 10, cap - 5];
    const levels = written.map((l) => Math.max(1, Math.min(high, Math.max(low, cap + ((l || 5) - gym.maxLevel)))));
    if (leader && levels.length) levels[levels.length - 1] = cap;
    return levels;
};

/** Equipo de un entrenador de gimnasio o Liga (con `boost`, ver gymBoost; en las revanchas, más). */
const generateGymTrainer = async (gym, index, boost = 0) => {
    const trainer = gym.trainers[index];
    const leader = Boolean(gym.league) || index === gym.trainers.length - 1;
    const written = (trainer?.pokemons || []).map((p) => p.level);
    const levels = gymTeamLevels(gym, written, boost, leader);
    const pokemons = (await Promise.all((trainer?.pokemons || []).map((p, i) => generators.bySpecies(p.id, levels[i])))).filter(Boolean);
    // El líder (y cada miembro de la Liga) lleva una Baya Zidra en su pokemon estrella
    if (leader) await holdAce(pokemons, 'sitrus-berry');
    return pokemons;
};

/** El último pokemon de un equipo rival (su estrella) lleva un objeto. */
const holdAce = async (pokemons, item) => {
    const ace = pokemons.at(-1);
    if (!ace?._id) return;
    ace.heldItem = item;
    await Pokemon.updateOne({ _id: ace._id }, { $set: { heldItem: item } });
};

/** Medallas necesarias para la Liga de una región (Ajustes, o una por cada zona con gimnasio de la región). */
export const leagueRequirement = async (region = DEFAULT_REGION) => {
    if (getSettings().leagueBadges) return getSettings().leagueBadges;
    const zones = await Zone.find({ gym: { $ne: null } }, { region: 1, generations: 1 }).lean();
    return zones.filter((z) => regionOfZone(z) === region).length;
};

/** La Liga de una región (las de antes de las regiones, sin región, son la de Auria). */
export const leagueOf = async (region) => (await Gym.findOne({ league: true, region }))
    || (region === DEFAULT_REGION ? Gym.findOne({ league: true, region: { $in: [null, undefined] } }) : null);

/** Nombre del entrenador de un gimnasio: si es solo un título ("Joven"), con un nombre al azar de su lista. */
const gymTrainerName = (name, fallback) => {
    const text = String(name || '').trim() || fallback;
    return namesForTitle(text) ? trainerFullName(text, '', rng) : text;
};

const TOWER_TITLES = ['As', 'Experta', 'Veterano', 'Domadora', 'Campeón', 'Estratega', 'Psíquica', 'Karateka'];

/**
 * Entrenador de la Torre de combate: 3 pokemon al azar (sin legendarios) del nivel del equipo del
 * jugador (ver teamLevel), que sube con la racha.
 */
const generateTowerTrainer = async (team, streak) => {
    const level = Math.min(100, teamLevel(team) + Math.floor(streak / 2));
    const names = await generators.towerSpecies(3);
    const pokemons = await Promise.all(names.map((name) => generators.trainerSpecies(name, level)));
    const name = trainerFullName(TOWER_TITLES[Math.floor(rng() * TOWER_TITLES.length)], '', rng);
    return { name, ai: towerStyle(streak, rng), pokemons: pokemons.filter(Boolean) };
};

const tagEnemies = async (pokemons, origin) => {
    await Promise.all(pokemons.map((p) => {
        p.origin = origin;
        p.owner = null;
        return p.save();
    }));
    return pokemons.map((p) => p._id);
};

// ---------------------------------------------------------------------------
// Estado que ve el cliente
// ---------------------------------------------------------------------------

/** Datos del gimnasio que hacen falta para el sprite del entrenador (a partir del documento). */
const gymInfo = (battle, gymDoc) => (gymDoc
    ? { league: battle.kind === 'league', trainers: gymDoc.trainers?.length || 0, sprite: gymSprite(gymDoc), leader: gymDoc.leader || '' }
    : null);

/**
 * Frases del entrenador que acaba de aparecer (ver trainerLines.js): las propias del líder, del rival o
 * del Equipo Ocaso (lo que falte, de su tipo) o las de su tipo.
 */
const linesFor = (battle, user, gymDoc = null) => {
    const options = { user, random: rng };
    const name = battle.trainerName;
    if (battle.kind === 'rival') {
        const encounter = encounterById(battle.rivalEncounter);
        const own = encounter && user.rival?.key ? rivalLines(user, encounter) : {};
        return withOwnLines({ intro: own.intro, win: own.victory, lose: own.defeated }, name, options);
    }
    if (battle.kind === 'villain') {
        const chapter = chapterById(battle.villainChapter, user);
        const step = chapter?.steps[battle.villainStep];
        return withOwnLines({ intro: step?.before, win: chapter?.taunt, lose: step?.after }, name, options);
    }
    if (battle.kind === 'story') {
        const step = finaleStepById(battle.storyStep);
        return withOwnLines({ intro: step?.before, win: 'Todavía no. Vuelve cuando estés listo: la isla no se va a mover.', lose: step?.after }, name, options);
    }
    if (gymDoc && battle.trainerIndex === (gymDoc.trainers?.length || 0) - 1) {
        // El líder (o quien cierra la Liga)
        return withOwnLines({ intro: gymDoc.dialogue?.before, win: gymDoc.dialogue?.win, lose: gymDoc.dialogue?.after }, gymDoc.leader || name, options);
    }
    return pickLines(name, options);
};

/** Paso del final del diario por su id (combate o leyenda). */
const finaleStepById = (id) => FINALE.steps.find((s) => s.id === id) || null;
/** Leyenda de un combate: la de su zona o la del final del diario. */
const battleLegend = (id) => legendById(id) || (finaleStepById(id)?.kind === 'legend' ? finaleStepById(id) : null);

/** Quién habla: el líder con su nombre de líder (el último entrenador del gimnasio); los demás, con el suyo. */
const speakerName = (battle, gymDoc = null) =>
    (gymDoc && battle.trainerIndex === (gymDoc.trainers?.length || 0) - 1 && gymDoc.leader ? gymDoc.leader : battle.trainerName);

/** El entrenador habla (al ganar o perder): evento con su frase y su sprite, si tiene frase. */
const trainerSays = (events, battle, kind, gymDoc = null) => {
    const text = battle.lines?.[kind];
    if (!text || battle.kind === 'wild') return;
    events.push({ type: 'leader-says', leader: speakerName(battle, gymDoc), text, sprite: battleTrainerSprite(battle, gymInfo(battle, gymDoc)) });
};

/**
 * Sprite del entrenador rival: el líder (último entrenador del gimnasio, o la Liga: cada miembro por su
 * nombre), o el del nombre del entrenador (ver trainerSprite en style.js).
 */
const battleTrainerSprite = (battle, gym) => {
    // Quien defiende un gimnasio: su aspecto
    if (battle.kind === 'domain') return battle.domain?.sprite || trainerSprite('Entrenador');
    if (gym) {
        const isLeader = gym.league || battle.trainerIndex === gym.trainers - 1;
        if (isLeader && (battle.kind === 'gym' || battle.trainerName === gym.leader)) return gym.sprite || trainerSprite(gym.leader);
        return trainerSprite(battle.trainerName);
    }
    return trainerSprite(battle.trainerName, { seed: battle._id });
};

/**
 * Objeto que se ve en el combate: el cambiado durante el combate (Ladrón, Desarme, Truco... y lo que se
 * gaste después) manda sobre el del pokemon, que vuelve a ser el suyo al acabar.
 */
const withBattleItems = (battle, pokemons) => pokemons.map((p) => {
    if (!hasBattleItem(battle, p._id)) return p;
    const json = p.toJSON ? p.toJSON() : { ...p };
    return { ...json, heldItem: battle.items[String(p._id)] || null };
});

const serialize = async (battle, user) => {
    const [ownTeam, ownEnemies] = await Promise.all([loadPokemons(user.pokemons), loadPokemons(battle.enemyTeam)]);
    // El sexo se ve en la arena: los pokemon de antes de la cría lo reciben ya al empezar
    await ensureGenders([...ownTeam, ...ownEnemies].filter(Boolean));
    const team = battle.status === 'active' ? withBattleItems(battle, ownTeam) : ownTeam;
    const enemies = withBattleItems(battle, ownEnemies);
    const active = team[0];
    const enemy = enemies[battle.enemyActive] || null;
    let gym = null;
    if (battle.kind === 'gym' || battle.kind === 'league') {
        const gymDoc = await Gym.findById(battle.gym);
        gym = { _id: battle.gym, name: gymDoc?.name, trainers: gymDoc?.trainers?.length || 0, rematch: Boolean(battle.rematch), league: battle.kind === 'league',
            leader: gymDoc?.leader || '', sprite: gymSprite(gymDoc), intro: battle.turn === 0 && battle.trainerIndex === 0 ? gymDoc?.dialogue?.before || '' : '' };
    }
    const encounter = battle.kind === 'rival' && user.rival?.key ? encounterById(battle.rivalEncounter) : null;
    const rival = encounter ? { name: battle.trainerName, intro: battle.turn === 0 ? rivalLines(user, encounter).intro : '' } : null;
    const chapter = battle.kind === 'villain' ? chapterById(battle.villainChapter, user) : null;
    const villainStep = chapter?.steps[battle.villainStep];
    const legend = battle.legendary ? battleLegend(battle.legendary) : null;
    const storyStep = battle.kind === 'story' ? finaleStepById(battle.storyStep) : null;
    const domain = battle.kind === 'domain' && battle.domain ? {
        gymId: battle.gym, gym: battle.domain.gymName, league: Boolean(battle.domain.league), defender: battle.domain.defenderName,
        stake: battle.domain.stake ? { mine: battle.domain.stake.mineName, theirs: battle.domain.stake.theirsName } : null,
    } : null;
    const legendary = legend ? { intro: battle.turn === 0 ? legend.intro : '' } : null;
    const villain = villainStep ? { name: battle.trainerName, intro: battle.turn === 0 ? villainStep.before : '', chapter: chapter.title, step: battle.villainStep + 1, steps: chapter.steps.length } : null;
    return {
        _id: battle._id,
        kind: battle.kind,
        rival,
        villain,
        legendary,
        // Ya ha hecho la foto de este combate (ver photos.js)
        photo: Boolean(battle.photo),
        // Final del diario del explorador: dónde y qué paso
        story: storyStep ? { place: FINALE.place, title: storyStep.title } : null,
        status: battle.status,
        turn: battle.turn,
        trainer: battle.kind === 'wild' ? null : {
            name: battle.trainerName, index: battle.trainerIndex, sprite: battleTrainerSprite(battle, gym),
            // Personalidad (Novato, Agresivo, Cauto...): cómo elige sus movimientos
            personality: personalityLabel(battle.ai),
            // Quién habla en los bocadillos (el líder, con su nombre de líder)
            speaker: gym && battle.trainerIndex === gym.trainers - 1 && gym.leader ? gym.leader : battle.trainerName,
            // Lo que dice al empezar (solo antes del primer turno; los siguientes entrenadores llegan en eventos)
            intro: battle.turn === 0 ? battle.lines?.intro || '' : '',
        },
        // Aspecto del jugador (para verlo frente al rival)
        playerSprite: user.appearance || null,
        domain,
        tower: battle.kind === 'tower' ? { streak: battle.towerStreak, record: user.towerRecord || 0 } : null,
        gym,
        enemy,
        enemyTeam: enemies.map((p) => ({ _id: p._id, hp: p.hp, maxHp: p.maxHp })),
        team,
        pending: battle.status === 'active' ? battle.pending || null : null,
        moves: active ? combatantOf(battle, active).moves.map(({ name, label, type, power, accuracy, pp, ppLeft, damageClass }) =>
            ({ name, label, type, power, accuracy, pp, ppLeft, damageClass })) : [],
        // Objeto elegido: solo se puede usar este movimiento hasta cambiar de pokemon
        choiceLock: active ? volatileOf(battle, active._id)?.choiceLock || null : null,
        // Movimientos que no puede elegir ahora (Anulación, Mofa, Tormento, Otra vez): { nombre: motivo }
        restrictions: active ? moveRestrictions(combatantOf(battle, active)) : {},
        // Cargando (Rayo solar, Vuelo...) o recargando (Hiperrayo): el siguiente turno no se elige movimiento
        locked: active ? isLocked(combatantOf(battle, active)) : false,
        effects: { player: effectsOf(battle, active), enemy: effectsOf(battle, enemy) },
        field: battle.field || null,
        maxLevel: user.maxLevel,
        bag: { money: user.money, items: Object.fromEntries(user.items || []) },
    };
};

// ---------------------------------------------------------------------------
// Empezar
// ---------------------------------------------------------------------------

/**
 * Empieza un combate o devuelve el que ya está en marcha.
 * Un salvaje en curso se abandona si se pide otra cosa (equivale a huir);
 * un combate de entrenador o gimnasio no: hay que terminarlo.
 */
export const startBattle = async (username, kind, { gymId, legendary = false, finale = false, fishing = false, stake = null } = {}) => {
    await activeEvents();
    const user = await getUser(username);
    const existing = await getActiveBattle(user._id, user);
    if (existing) {
        const sameGym = !['gym', 'league', 'domain'].includes(kind) || !gymId || sameId(existing.gym, gymId);
        // Una leyenda no retoma un salvaje normal que hubiera a medias (se abandona); lo que acaba de picar
        // al pescar, tampoco (sin nada enganchado, se retoma el que hubiera: p. ej. al recargar la página)
        const sameWild = legendary ? Boolean(existing.legendary) : fishing ? !user.fishing?.hooked : true;
        if (existing.kind === kind && sameGym && sameWild) {
            return { battle: await serialize(existing, user), events: [], resumed: true };
        }
        if (existing.kind !== 'wild') {
            throw new HttpError(409, 'Tienes un combate sin terminar');
        }
        await finish(existing, 'abandoned', user);
        await existing.save();
    }

    const team = await loadPokemons(user.pokemons);
    if (team.length === 0) throw new HttpError(409, 'No tienes pokemons');
    if (!team.some((p) => p.hp > 0)) throw new HttpError(409, 'Tus pokemons están debilitados');

    const battle = new Battle({ user: user._id, kind });
    let enemies = [];
    if (kind === 'wild' && legendary && finale) {
        // La leyenda del final del diario del explorador
        const step = finaleLegend(user);
        if (!step) throw new HttpError(409, 'Ahora no hay nada esperándote en la Isla Meridiana');
        battle.legendary = step.id;
        const pokemon = await generators.legend(step.species, finaleLevel(user, step.level));
        enemies = pokemon ? [pokemon] : [];
    } else if (kind === 'wild' && legendary) {
        const legend = legendHere(user);
        if (!legend) throw new HttpError(409, 'Aquí no hay ninguna leyenda esperando');
        battle.legendary = legend.id;
        const pokemon = await generators.legend(legend.species, legendLevel(user, legend));
        enemies = pokemon ? [pokemon] : [];
    } else if (kind === 'wild' && fishing) {
        enemies = await generateFishing(user, team);
        battle.fished = true;
    } else if (kind === 'wild') {
        enemies = await generateWild(user, team);
    } else if (kind === 'trainer') {
        const trainer = await generateTrainer(user, team);
        enemies = trainer.pokemons;
        battle.trainerName = trainer.name;
        battle.ai = trainer.ai;
    } else if (kind === 'gym') {
        const gym = await zoneController.getGymByZone(user.zone);
        if (!gym || gym.error || !sameId(gym._id, gymId)) {
            throw new HttpError(403, 'Ese gimnasio no es el de tu zona');
        }
        if (!gym.trainers?.length) throw new HttpError(409, 'El gimnasio no tiene entrenadores');
        const blocked = gymBlockedReason(user);
        if (blocked) throw new HttpError(409, blocked);
        battle.gym = gym._id;
        battle.trainerName = gymTrainerName(gym.trainers[0].name, 'Entrenador');
        // Sus niveles siguen la curva en el acto de su región (ver regions.js). Revancha (ya tiene la medalla):
        // además suben hasta el nivel máximo del jugador.
        battle.levelBoost = gymBoost(user, gym, userRegion(user));
        if (user.badges.some((b) => sameId(b.gym, gym._id))) {
            battle.rematch = true;
            battle.levelBoost = Math.max(battle.levelBoost, user.maxLevel - (gym.maxLevel || 0));
        }
        enemies = await generateGymTrainer(gym, 0, battle.levelBoost);
        battle.ai = gymStyle(battle.trainerName, { leader: gym.trainers.length === 1 }, rng);
    } else if (kind === 'league') {
        const region = userRegion(user);
        const gym = await leagueOf(region);
        if (!gym) throw new HttpError(404, 'Todavía no hay Liga en esta región');
        const required = await leagueRequirement(region);
        if (regionBadges(user, region) < required) throw new HttpError(403, `Necesitas ${required} medallas de esta región para entrar en la Liga`);
        if (!gym.trainers?.length) throw new HttpError(409, 'La Liga no tiene entrenadores');
        battle.gym = gym._id;
        battle.trainerName = gym.trainers[0].name || 'Alto Mando';
        // Acto II o III: la Liga se traslada a la franja del acto
        battle.levelBoost = gymBoost(user, gym, region);
        battle.rematch = isChampionOf(user, region);
        enemies = await generateGymTrainer(gym, 0, battle.levelBoost || 0);
        battle.ai = gymStyle(battle.trainerName, { league: true }, rng);
    } else if (kind === 'rival') {
        ensureRival(user);
        const encounter = pendingEncounter(user);
        if (!encounter) throw new HttpError(409, 'Tu rival no te espera en esta zona');
        battle.rivalEncounter = encounter.id;
        battle.trainerName = rivalName(user);
        battle.ai = rivalStyle(rivalPersonality(user), { first: Boolean(encounter.first) });
        const list = rivalTeam(user.rival, encounter, user);
        enemies = (await Promise.all(list.map((p) => generators.trainerSpecies(p.name, p.level)))).filter(Boolean);
        if (encounter.level >= 30) await holdAce(enemies, encounter.level >= 50 ? 'leftovers' : 'sitrus-berry');
    } else if (kind === 'villain') {
        const next = nextStep(user);
        if (!next) throw new HttpError(409, 'El Equipo Ocaso no está en esta zona');
        battle.villainChapter = next.chapter.id;
        battle.villainStep = next.index;
        battle.trainerName = next.step.trainer;
        battle.ai = villainStyle({ boss: next.index === next.chapter.steps.length - 1 }, rng);
        // Acto II o III: sus niveles se trasladan a la franja del acto
        enemies = (await Promise.all(stepTeam(user, next.chapter, next.step).map(([name, level]) => generators.trainerSpecies(name, level)))).filter(Boolean);
        // Los administradores y el jefe llevan un objeto en su estrella
        if (next.index === next.chapter.steps.length - 1) await holdAce(enemies, next.step.team.at(-1)[1] >= 50 ? 'leftovers' : 'sitrus-berry');
    } else if (kind === 'story') {
        // Final del diario del explorador: combates en la Isla Meridiana
        const { step, team: list } = finaleBattle(user);
        battle.storyStep = step.id;
        battle.trainerName = step.trainer;
        battle.ai = villainStyle({ boss: true }, rng);
        enemies = (await Promise.all(list.map(([name, level]) => generators.trainerSpecies(name, level)))).filter(Boolean);
        await holdAce(enemies, 'leftovers');
    } else if (kind === 'domain') {
        // Reto a quien defiende un gimnasio: copias de sus pokemon (ver domain.js)
        const challenge = await prepareChallenge(user, gymId, stake, battle, team);
        battle.gym = challenge.gym._id;
        battle.trainerName = challenge.trainerName;
        battle.ai = challenge.ai;
        battle.domain = challenge.info;
        battle.lines = { ...DOMAIN_LINES };
        enemies = challenge.enemies;
    } else if (kind === 'tower') {
        const trainer = await generateTowerTrainer(team, 0);
        battle.trainerName = trainer.name;
        battle.ai = trainer.ai;
        enemies = trainer.pokemons;
    }
    if (enemies.length === 0 && kind === 'wild') {
        throw new HttpError(409, 'Ahora mismo no aparece ningún pokemon salvaje en esta zona (algunos solo salen de día o de noche)');
    }
    if (enemies.length === 0) throw new HttpError(503, 'No se ha podido generar el rival');

    battle.enemyTeam = await tagEnemies(enemies, kind === 'wild' ? 'wild' : 'trainer');
    if (kind !== 'wild' && kind !== 'domain') battle.lines = linesFor(battle, user, battle.gym ? await Gym.findById(battle.gym) : null);
    battle.teamOrder = [...user.pokemons];
    // Si el primero del equipo está debilitado, sale el primero que pueda luchar
    const firstAlive = team.findIndex((p) => p.hp > 0);
    if (firstAlive > 0) swapTeam(user, 0, firstAlive);
    markSeen(user, enemies.slice(0, 1));
    // Pokédex: dónde se ha visto (solo los salvajes de la zona; los legendarios de la historia no viven ahí)
    if (kind === 'wild' && !battle.legendary) {
        markSeenAt(user, enemies[0], user.zone, new Date(), timeFor(user));
        // Si había un rumor de esa especie aquí, queda confirmado
        confirmRumors(user, enemies[0].id, user.zone);
    }
    await Promise.all([battle.save(), user.save()]);
    return { battle: await serialize(battle, user), events: [], resumed: false, trail: Boolean(user.$locals.trailUsed) };
};

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------

const swapTeam = (user, i, j) => {
    const pokemons = [...user.pokemons];
    [pokemons[i], pokemons[j]] = [pokemons[j], pokemons[i]];
    user.pokemons = pokemons;
};

const stagesOf = (battle, pokemonId) => battle.stages?.[String(pokemonId)];
const volatileOf = (battle, pokemonId) => battle.volatiles?.[String(pokemonId)];
/**
 * Lo que la máquina tiene en cuenta al elegir movimiento (ver chooseEnemyMove): el campo, si puede pasar
 * el Relevo y cuántos pokemon le quedan al jugador (Púas). Los salvajes eligen al azar.
 */
const aiContext = (battle, team, active, enemies) => ({
    smart: battle.kind !== 'wild',
    // Personalidad del entrenador (los combates de antes de existir, expertos)
    personality: battle.ai?.personality || 'experto',
    skill: battle.ai?.skill,
    field: battle.field,
    side: 'enemy',
    allowFlee: battle.kind === 'wild',
    canSwitch: battle.kind !== 'wild' && enemies.some((p, i) => i > battle.enemyActive && p.hp > 0),
    targetTeamLeft: team.filter((p) => p !== active && p.hp > 0).length,
});
/** Mal de ojo, Bloqueo, Telaraña: no puede huir ni cambiarse mientras siga el rival que lo usó. */
const cantEscape = (battle, pokemon, rival) => {
    const by = volatileOf(battle, pokemon?._id)?.cantEscape;
    if (by && rival && by === String(rival._id)) return true;
    // Sombra Trampa, Trampa Arena, Imán
    return Boolean(pokemon && rival) && trapsByAbility(combatantOf(battle, rival), combatantOf(battle, pokemon));
};
/** Cura Natural: al retirarse (cambio o Relevo) se cura el estado. */
const cureOnLeave = async (battle, pokemon) => {
    if (pokemon.hp > 0 && pokemon.status && naturalCure(combatantOf(battle, pokemon))) {
        pokemon.status = null;
        pokemon.sleepTurns = 0;
        await pokemon.save();
    }
};
/** Objetos que puede encontrar un pokemon con Recogida (más raros cuanto más nivel). */
const PICKUP_ITEMS = [[1, 'potion'], [1, 'poke-ball'], [10, 'super-potion'], [10, 'full-heal'], [20, 'great-ball'], [30, 'revive'], [30, 'hyper-potion'], [40, 'ultra-ball'], [40, 'elixir']];
/** Recogida: al ganar, cada uno que la tenga encuentra un objeto (10 %), que va a la mochila. */
const pickupItems = (user, team, events) => {
    for (const pokemon of team) {
        if (!hasPickup({ ability: abilityOf(pokemon) }) || rng() >= 0.1) continue;
        const options = PICKUP_ITEMS.filter(([level]) => pokemon.level >= level).map(([, item]) => item);
        const item = options[Math.floor(rng() * options.length)];
        let catalog;
        try { catalog = getItem(item); } catch { continue; }
        if (countOf(user, item) >= MAX_ITEM_STACK) continue;
        addItems(user, item, 1);
        events.push({ type: 'pickup', pokemon: pokemon.name, item, itemName: catalog.name });
    }
};
/** Objeto cambiado durante el combate (Ladrón, Desarme, Truco...): manda sobre el del pokemon. */
const hasBattleItem = (battle, pokemonId) => Boolean(battle.items) && Object.hasOwn(battle.items, String(pokemonId));
/** Combatiente con sus etapas, su estado temporal y su objeto del combate. */
const combatantOf = (battle, pokemon) => {
    const c = toCombatant(pokemon, battle.pp, stagesOf(battle, pokemon._id), volatileOf(battle, pokemon._id));
    if (hasBattleItem(battle, pokemon._id)) c.heldItem = battle.items[String(pokemon._id)];
    // Vínculo (ver config/bond.js): solo los tuyos y no contra otros jugadores (dominio)
    if (pokemon.owner && battle.kind !== 'domain') c.bond = pokemon.friendship ?? 0;
    return c;
};
/** Movimientos que cambian objetos de manos (sus eventos). */
const ITEM_EVENTS = ['item-stolen', 'knocked-off', 'trick', 'recycle'];
const saveVolatile = (battle, combatant) => {
    battle.volatiles = { ...battle.volatiles, [combatant.id]: combatant.volatile };
    battle.markModified('volatiles');
};

/** Resumen de los efectos visibles de un combatiente (para la interfaz). */
const effectsOf = (battle, pokemon) => {
    const v = pokemon ? volatileOf(battle, pokemon._id) || {} : {};
    return {
        confusion: Boolean(v.confusion), trap: Boolean(v.trap), leechSeed: Boolean(v.leechSeed), yawn: Boolean(v.yawn),
        ingrain: Boolean(v.ingrain), perish: v.perish ?? null, charging: v.charging || null, recharge: Boolean(v.recharge),
        invulnerable: v.invulnerable || null, disabled: v.disabled?.move || null,
        toxic: Boolean(v.toxic), curse: Boolean(v.curse), cantEscape: Boolean(v.cantEscape), attract: Boolean(v.attract),
        lockOn: Boolean(v.lockOn), rampage: Boolean(v.rampage),
        taunt: Boolean(v.taunt), encore: v.encore?.label || null, torment: Boolean(v.torment), destinyBond: Boolean(v.destinyBond),
        grudge: Boolean(v.grudge), stockpile: v.stockpile || 0, uproar: Boolean(v.uproar), rage: Boolean(v.rage),
    };
};
/** Las etapas de estadísticas se pierden al salir del combate (cambio o debilitado). */
const resetStages = (battle, pokemonId) => {
    if (battle.stages?.[String(pokemonId)]) {
        delete battle.stages[String(pokemonId)];
        battle.markModified('stages');
    }
    // El estado temporal (confusión, atrapado...) también se pierde
    if (battle.volatiles?.[String(pokemonId)]) {
        delete battle.volatiles[String(pokemonId)];
        battle.markModified('volatiles');
    }
};
const saveStages = (battle, combatant) => {
    battle.stages = { ...battle.stages, [combatant.id]: combatant.stages };
    battle.markModified('stages');
};
/** Vida, estado y turnos de sueño del combatiente al documento. */
const applyCombatant = (doc, combatant, battle = null) => {
    doc.hp = combatant.hp;
    doc.status = combatant.status;
    doc.sleepTurns = combatant.sleepTurns;
    if (battle && hasBattleItem(battle, doc._id)) {
        // Objeto cambiado en el combate: se queda en el combate (el del pokemon vuelve al acabar)
        battle.items = { ...battle.items, [String(doc._id)]: combatant.heldItem || null };
        battle.markModified('items');
    } else if (combatant.heldItem !== undefined) {
        // Bayas y Banda focus se gastan
        doc.heldItem = combatant.heldItem || null;
    }
    // Transformado: los PP son de los movimientos copiados, no de los suyos
    if (combatant.volatile?.transform) return;
    // Los PP gastados se quedan en el pokemon hasta el Centro Pokémon (o un Elixir)
    const pp = new Map(doc.movePp instanceof Map ? doc.movePp : Object.entries(doc.movePp || {}));
    for (const m of combatant.moves) {
        if (!Number.isFinite(m.ppLeft)) continue;
        if (m.ppLeft >= m.pp) pp.delete(m.name); else pp.set(m.name, m.ppLeft);
    }
    doc.movePp = pp;
};

const savePp = (battle, combatant) => {
    for (const m of combatant.moves) {
        if (Number.isFinite(m.ppLeft)) battle.pp.set(ppKey(combatant.id, m.name), m.ppLeft);
    }
};

/** Apunta que un pokemon del jugador ha salido contra el rival actual. */
const addParticipant = (battle, pokemon) => {
    if (pokemon && !battle.participants.some((id) => sameId(id, pokemon._id))) battle.participants.push(pokemon._id);
};

/**
 * Experiencia del rival debilitado y dinero para el jugador.
 * La experiencia se calcula una vez (con el nivel del pokemon que lo debilita). Sin Repartir Exp., toda
 * es para los que han luchado contra él y siguen en pie, a partes iguales. Si alguno que no ha luchado
 * lleva Repartir Exp., se divide como en los juegos: la mitad para los que han luchado y la otra mitad
 * para los que lo llevan (repartida entre ellos).
 */
const reward = async (battle, user, team, enemy, events) => {
    const isFighter = (p) => battle.participants.some((id) => sameId(id, p._id));
    const fighters = team.filter((p) => p.hp > 0 && isFighter(p));
    const sharers = team.filter((p) => p.hp > 0 && !isFighter(p) && p.heldItem === EXP_SHARE);
    const finisher = team[0]?.hp > 0 ? team[0] : fighters[0];
    const total = xpReward(enemy.level, finisher?.level || enemy.level, battle.kind);
    const fightersPart = sharers.length > 0 ? Math.ceil(total / 2) : total;
    for (const pokemon of fighters) {
        await gainXp(pokemon._id, Math.max(1, Math.floor(fightersPart / fighters.length)), events);
    }
    for (const pokemon of sharers) {
        await gainXp(pokemon._id, Math.max(1, Math.floor((total - fightersPart) / sharers.length)), events, { share: true });
    }
    // Retos a gimnasios: el dinero es solo el del final (ver domain.js)
    if (battle.kind === 'domain') return;
    const money = moneyForKo(enemy.level, battle.kind);
    addMoney(user, money, 'battle');
    events.push({ type: 'money', amount: money, total: user.money });
};

const advanceEnemy = async (battle, user, enemies, events) => {
    const next = enemies.findIndex((p, i) => i > battle.enemyActive && p.hp > 0);
    // El siguiente rival empieza con una lista de participantes nueva
    battle.participants = [];
    if (next !== -1) {
        battle.enemyActive = next;
        markSeen(user, [enemies[next]]);
        events.push({ type: 'enemy-switch', pokemon: enemies[next].name });
        return;
    }
    if (battle.legendary) {
        // Debilitado no se captura: se marcha, pero sigue esperando en su zona
        const text = finaleStepById(battle.legendary)
            ? 'Deoxys vuelve a encerrarse en su roca. Sigue en el cráter: puedes volver a intentarlo desde el Diario.'
            : 'El legendario se marcha malherido. Seguro que vuelve a aparecer por aquí: la próxima vez, intenta capturarlo.';
        events.push({ type: 'story', title: 'Leyenda', text });
    }
    if (battle.kind === 'tower') {
        // Torre: siempre hay otro entrenador; cada uno vencido suma a la racha y da dinero
        trainerSays(events, battle, 'lose');
        battle.towerStreak += 1;
        const prize = moneyForGym(Math.min(100, 10 + battle.towerStreak * 2)) / 4;
        addMoney(user, Math.round(prize), 'tower');
        events.push({ type: 'money', amount: Math.round(prize), total: user.money });
        const tower = packSources().tower;
        if (tower?.pack && battle.towerStreak % tower.every === 0) await awardPack(user, tower.pack, events);
        await deleteEnemies(battle);
        const team = await loadPokemons(user.pokemons);
        const trainer = await generateTowerTrainer(team, battle.towerStreak);
        if (trainer.pokemons.length > 0) {
            battle.trainerIndex += 1;
            battle.trainerName = trainer.name;
            battle.ai = trainer.ai;
            battle.enemyTeam = await tagEnemies(trainer.pokemons, 'trainer');
            battle.enemyActive = 0;
            markSeen(user, trainer.pokemons.slice(0, 1));
            battle.lines = linesFor(battle, user);
            events.push({ type: 'trainer-intro', trainer: trainer.name, text: battle.lines.intro, sprite: battleTrainerSprite(battle, null) });
            events.push({ type: 'next-trainer', trainer: trainer.name, pokemon: trainer.pokemons[0].name, streak: battle.towerStreak });
            return;
        }
    }
    if (battle.kind === 'villain') {
        const chapter = chapterById(battle.villainChapter, user);
        const done = user.villain?.progress?.[chapter?.id] || 0;
        // Solo cuenta si es el paso que tocaba (no se gana dos veces el mismo)
        trainerSays(events, battle, 'lose');
        if (chapter && done === battle.villainStep) {
            const finished = advanceChapter(user, chapter);
            if (finished) {
                // Acto II o III: más dinero y objetos mejores
                const rewards = actRewards(chapter.rewards, chapterAct(user, chapter));
                addMoney(user, rewards.money, 'villain');
                events.push({ type: 'money', amount: rewards.money, total: user.money, villain: true });
                giveItems(user, rewards.items, events);
                events.push({ type: 'story', title: chapter.title, text: chapter.outro });
            } else {
                events.push({ type: 'villain-progress', done: done + 1, total: chapter.steps.length });
            }
        }
    }
    if (battle.kind === 'story') {
        trainerSays(events, battle, 'lose');
        events.push(...advanceFinale(user, battle.storyStep));
    }
    if (battle.kind === 'rival') {
        const encounter = encounterById(battle.rivalEncounter);
        if (encounter && user.rival && !(user.rival.beaten || []).includes(encounter.id)) {
            user.rival = { ...user.rival, beaten: [...(user.rival.beaten || []), encounter.id], ...(encounter.first ? { firstPending: false } : {}) };
            user.markModified('rival');
            const rewards = actRewards(encounter, regionAct(user, encounterRegion(encounter)));
            addMoney(user, rewards.money, 'rival');
            events.push({ type: 'money', amount: rewards.money, total: user.money, rival: true });
            giveItems(user, rewards.items, events);
        }
        trainerSays(events, battle, 'lose');
    }
    if (battle.kind === 'gym' || battle.kind === 'league') {
        const gym = await Gym.findById(battle.gym);
        const nextTrainer = battle.trainerIndex + 1;
        trainerSays(events, battle, 'lose', gym);
        if (gym && nextTrainer < gym.trainers.length) {
            await deleteEnemies(battle);
            const team = await generateGymTrainer(gym, nextTrainer, battle.levelBoost || 0);
            if (team.length > 0) {
                battle.trainerIndex = nextTrainer;
                battle.trainerName = gymTrainerName(gym.trainers[nextTrainer].name, 'Entrenador');
                battle.ai = gymStyle(battle.trainerName, { leader: nextTrainer === gym.trainers.length - 1, league: gym.league }, rng);
                battle.enemyTeam = await tagEnemies(team, 'trainer');
                battle.enemyActive = 0;
                markSeen(user, team.slice(0, 1));
                battle.lines = linesFor(battle, user, gym);
                events.push({ type: 'trainer-intro', trainer: speakerName(battle, gym), text: battle.lines.intro, sprite: battleTrainerSprite(battle, gymInfo(battle, gym)) });
                events.push({ type: 'next-trainer', trainer: battle.trainerName, pokemon: team[0].name });
                return;
            }
        }
        if (gym && battle.kind === 'league') {
            const bonus = moneyForGym(gym.maxLevel) * 2;
            addMoney(user, bonus, 'gym');
            // Campeón de esta región por primera vez: premios y nivel máximo (y se abren las demás regiones)
            const region = gym.region || DEFAULT_REGION;
            const firstTitle = !isChampionOf(user, region);
            if (firstTitle) {
                // championships se suma después de apuntar la región: con champions vacío y championships > 0,
                // championRegions lo toma por una cuenta de antes de las regiones y lo da por campeón de Auria
                // Los viajes se apuntan antes de ser campeón (si no, una partida de antes los tendría todos abiertos)
                ensureTravel(user);
                user.champions = [...new Set([...championRegions(user), region])];
                const before = user.maxLevel;
                const levelBonus = gym.rewards?.levelBonus || 0;
                if (levelBonus > 0) user.maxLevel = Math.min(100, Math.max(user.maxLevel, actLevel((gym.maxLevel || 0) + levelBonus, regionAct(user, region))));
                if (user.maxLevel > before) events.push({ type: 'max-level', from: before, to: user.maxLevel });
                await giveGymRewards(user, gym, events);
                // Si quedan regiones por visitar, alguien te propondrá ir (ver travel.js)
                if (choosingRegion(user).length > 0) {
                    ensureOffers(user);
                    events.push({ type: 'story', title: 'Nuevos horizontes', text: 'Ahora que eres campeón, la noticia corre por todas partes. Hay quien quiere proponerte un viaje a otra región: lo verás en el mapa.' });
                }
            }
            user.championships = (user.championships || 0) + 1;
            const team = await loadPokemons(user.pokemons);
            user.hallOfFame = [...(user.hallOfFame || []), { date: new Date(), team: team.map((p) => ({ name: p.name, level: p.level, id: p.id })) }];
            events.push({ type: 'money', amount: bonus, total: user.money, gym: true });
            events.push({ type: 'champion', times: user.championships });
            await awardPack(user, packSources().league, events);
        } else if (gym) {
            const levelBonus = gym.rewards?.levelBonus ?? getSettings().gymLevelBonus;
            const before = user.maxLevel;
            const firstWin = !user.badges.some((b) => sameId(b.gym, gym._id));
            // El nivel máximo sube por la misma curva que los niveles (en los actos II y III, trasladado a su franja)
            if (levelBonus > 0) user.maxLevel = Math.min(100, Math.max(user.maxLevel, actLevel((gym.maxLevel || 0) + levelBonus, regionAct(user, userRegion(user)))));
            const bonus = moneyForGym(gym.maxLevel + extraBoost(gym, battle.levelBoost));
            addMoney(user, bonus, 'gym');
            events.push({ type: 'money', amount: bonus, total: user.money, gym: true });
            if (firstWin) {
                user.badges.push({ gym: gym._id, name: gym.name, zone: user.zone, region: userRegion(user) });
                events.push({ type: 'badge', gym: gym.name });
                // La primera medalla abre el dominio de gimnasios: se cuenta una vez
                if (user.badges.length === 1) {
                    events.push({ type: 'story', title: 'Dominio de gimnasios', text: `Con la medalla puedes dejar hasta 3 pokemon defendiendo el ${gym.name} (de nivel ${gym.maxLevel ? actLevel(gym.maxLevel) : 100} como mucho) y retar a quien lo defienda. Búscalo en la pantalla del gimnasio, en «Dominio».` });
                }
                if (user.maxLevel > before) events.push({ type: 'max-level', from: before, to: user.maxLevel });
                // Las mesetas: este gimnasio no sube el máximo (se dice, para que no parezca un fallo)
                else events.push({ type: 'max-level-kept', level: user.maxLevel });
                await giveGymRewards(user, gym, events);
            }
            await awardPack(user, firstWin ? packSources().gym : packSources().gymRematch, events);
        }
    }
    if (battle.kind === 'trainer') trainerSays(events, battle, 'lose');
    if (battle.kind === 'domain') {
        trainerSays(events, battle, 'lose');
        await resolveChallenge(battle, user, 'won', events);
    }
    await finish(battle, 'won', user);
    events.push({ type: 'won', maxLevel: user.maxLevel });
};

/**
 * Resuelve una acción del jugador y el turno completo del rival.
 * action: { type: 'move', moveIndex } | { type: 'swap', pokemonId } | { type: 'capture' } | { type: 'run' }
 */
export const act = async (username, battleId, action = {}) => {
    await activeEvents(); // multiplicadores de los eventos al día
    const user = await getUser(username);
    const battle = await Battle.findById(battleId).catch(() => null);
    if (!battle || !sameId(battle.user, user._id)) throw new HttpError(404, 'Combate no encontrado');
    if (battle.status !== 'active') throw new HttpError(409, 'El combate ya ha terminado');
    if (battle.expiresAt < new Date()) {
        await finish(battle, 'abandoned', user);
        await battle.save();
        if (battle.kind === 'domain') await forfeitChallenge(battle, user);
        throw new HttpError(409, 'El combate ha caducado');
    }

    const [team, enemies] = await Promise.all([loadPokemons(user.pokemons), loadPokemons(battle.enemyTeam)]);
    // Sexo (Atracción): los pokemon de antes de la cría lo reciben ahora
    await ensureGenders([...team, ...enemies]);
    let active = team[0];
    const enemy = enemies[battle.enemyActive];
    if (!active || !enemy) throw new HttpError(409, 'Combate en un estado no válido');

    const events = [];
    // Lo que pasa en el turno para las misiones (ver trackMissions en missions.js)
    const happenings = [];
    const streakBefore = battle.towerStreak || 0;
    const typesOf = (p) => (p.types || []).map((t) => t?.type?.name ?? t?.name ?? t);
    let playerMove = null;
    // Cambio voluntario: el movimiento que el rival eligió antes del cambio (o ninguno si ya ha usado Persecución)
    let presetEnemyMove = null;
    let enemyDone = false;

    // Cambio sin gastar turno: tras caer el pokemon del rival (si quiere) o el suyo (elige cuál sale)
    if (action.type === 'switch') {
        if (!battle.pending) throw new HttpError(409, 'Ahora no puedes cambiar sin gastar el turno');
        if (action.pokemonId) {
            const index = team.findIndex((p) => sameId(p._id, action.pokemonId));
            if (index <= 0) throw new HttpError(400, 'Ese pokemon no está en tu equipo o ya está luchando');
            if (team[index].hp <= 0) throw new HttpError(409, 'Ese pokemon está debilitado');
            await cureOnLeave(battle, active);
            resetStages(battle, active._id);
            swapTeam(user, 0, index);
            active = team[index];
            addParticipant(battle, active);
            events.push({ type: 'swap', side: 'player', pokemon: active.name, id: String(active._id), hp: active.hp, maxHp: active.maxHp, status: active.status || null, free: true });
            // Relevo: hereda las etapas y algunos efectos
            if (battle.baton) {
                battle.stages = { ...battle.stages, [String(active._id)]: battle.baton.stages };
                battle.volatiles = { ...battle.volatiles, [String(active._id)]: battle.baton.volatile };
                battle.markModified('stages');
                battle.markModified('volatiles');
                battle.baton = null;
            }
        } else if (battle.pending === 'replace') {
            throw new HttpError(400, 'Elige qué pokemon sale');
        }
        battle.pending = null;
        battle.log.push({ turn: battle.turn, action, events });
        await Promise.all([battle.save(), user.save()]);
        return { battle: await serialize(battle, await User.findById(user._id)), events };
    }
    if (battle.pending === 'replace') throw new HttpError(409, 'Elige qué pokemon sale');
    // Cualquier otra acción: sigue con el que tiene (descarta el cambio ofrecido)
    battle.pending = null;

    // Ha estado frente al rival: cuenta para la experiencia aunque se retire sin atacar (como en los juegos).
    // El cambio gratis tras debilitar a uno (caso 'switch') es antes de que salga el siguiente: ese no cuenta.
    addParticipant(battle, active);
    // Cargando o recargando: este turno solo puede seguir atacando (o cambiar de pokemon)
    if (isLocked(combatantOf(battle, active)) && ['item', 'capture'].includes(action.type)) {
        throw new HttpError(409, `${active.name} no puede hacer otra cosa este turno`);
    }

    switch (action.type) {
        case 'run': {
            if (battle.kind !== 'wild') throw new HttpError(403, 'No puedes huir de este combate');
            // Fuga: siempre puede huir
            const trapped = volatileOf(battle, active._id)?.trap || cantEscape(battle, active, enemy);
            if (trapped && !runAway({ ability: abilityOf(active) })) throw new HttpError(409, `${active.name} está atrapado y no puede huir`);
            await finish(battle, 'fled', user);
            events.push({ type: 'fled' });
            break;
        }
        case 'capture': {
            if (battle.kind !== 'wild') throw new HttpError(403, 'Solo se pueden capturar pokemon salvajes');
            // Con el equipo lleno va al PC; solo se impide si los dos están llenos
            if (storageFull(user)) {
                throw new HttpError(409, 'Tienes el equipo y el PC llenos: vende algún pokemon o compra otra caja del PC para capturar más');
            }
            const ballKey = action.ball || 'poke-ball';
            const ball = getItem(ballKey);
            if (ball.kind !== 'ball') throw new HttpError(400, `${ball.name} no sirve para capturar`);
            consume(user, ballKey);
            // Según la especie (su ratio de captura: los legendarios, 3), la vida que le queda, la ball y su estado
            const species = await SpeciesTemplate.findOne({ id: Number(enemy.id) }, { capture_rate: 1 }).lean();
            const probability = captureChance({
                hp: enemy.hp, maxHp: enemy.maxHp, rate: species?.capture_rate ?? 255, ball: ball.multiplier, status: enemy.status,
                boost: getSettings().multipliers.capture * eventMultiplierSync('capture'),
            });
            events.push({ type: 'throw', ball: ballKey, ballName: ball.name });
            if (rng() < probability) {
                enemy.owner = user._id;
                enemy.origin = undefined;
                enemy.xp = 0;
                await enemy.save();
                const toPc = user.pokemons.length >= MAX_TEAM;
                if (toPc) user.savedPokemons.push(enemy._id); else user.pokemons.push(enemy._id);
                user.capturedPokemons = [...new Set([...user.capturedPokemons, enemy.id])];
                battle.status = 'captured';
                await restoreTeamOrder(battle, user);
                events.push({ type: 'captured', pokemon: enemy.name, shakes: 3, ...(toPc ? { where: 'pc' } : {}) });
                if (battle.legendary) events.push({ type: 'story', title: 'Leyenda', text: `${enemy.name.charAt(0).toUpperCase() + enemy.name.slice(1)} ha decidido acompañarte. Pocos entrenadores pueden decir lo mismo.` });
                // La leyenda del final del diario: el final queda hecho
                if (finaleStepById(battle.legendary)) events.push(...advanceFinale(user, battle.legendary));
                // Si era raro aquí, se cuelga en el tablón del Centro Pokémon para los demás jugadores
                await postCapture(user, battle, enemy, timeFor(user)).catch(() => null);
                happenings.push({ what: 'capture', types: typesOf(enemy), kind: battle.kind, zone: user.zone });
            } else {
                // Se escapa de la ball, pero sigue el combate: el rival aprovecha el turno
                // Balanceos de la ball antes de romperse (para la animación): más cuanto más cerca estuvo
                events.push({ type: 'break-free', pokemon: enemy.name, shakes: Math.min(2, Math.floor(probability * 3)) });
            }
            break;
        }
        case 'item': {
            // Objeto de curación sobre un pokemon del equipo; gasta el turno
            const target = team.find((p) => sameId(p._id, action.pokemonId || active._id));
            if (!target) throw new HttpError(400, 'Ese pokemon no está en tu equipo');
            const event = applyHealingItem(target, action.item);
            if (event.pp) {
                // Elixir: los PP del combate de ese pokemon se vuelven a leer de los guardados
                for (const m of target.activeMoves || []) battle.pp.delete(ppKey(target._id, m.name));
                battle.markModified('pp');
            }
            consume(user, action.item);
            await target.save();
            events.push({ ...event, side: 'player', active: sameId(target._id, active._id) });
            happenings.push({ what: 'item' });
            break;
        }
        case 'swap': {
            if (cantEscape(battle, active, enemy)) throw new HttpError(409, `${active.name} no puede escapar: no puede cambiarse`);
            const index = team.findIndex((p) => sameId(p._id, action.pokemonId));
            if (index <= 0) throw new HttpError(400, 'Ese pokemon no está en tu equipo o ya está luchando');
            if (team[index].hp <= 0) throw new HttpError(409, 'Ese pokemon está debilitado');
            // El rival ha elegido antes de ver el cambio; Persecución golpea al que se retira (con el doble de potencia)
            const outgoing = combatantOf(battle, active);
            const foeNow = combatantOf(battle, enemy);
            presetEnemyMove = chooseEnemyMove(foeNow, outgoing, rng, aiContext(battle, team, active, enemies));
            if (presetEnemyMove.name === 'pursuit') {
                const hit = resolveTurn({ player: outgoing, enemy: foeNow, playerMove: null, enemyMove: { ...presetEnemyMove, power: presetEnemyMove.power * 2 },
                    rng, field: battle.field, endTurn: false });
                events.push({ type: 'pursuit', side: 'enemy', pokemon: enemy.name, target: active.name });
                events.push(...labelEvents(hit.events, itemNames()));
                savePp(battle, hit.enemy);
                saveStages(battle, hit.enemy);
                saveVolatile(battle, hit.enemy);
                applyCombatant(active, hit.player, battle);
                applyCombatant(enemy, hit.enemy, battle);
                await Promise.all([active.save(), enemy.save()]);
                presetEnemyMove = null;
                enemyDone = true;
            }
            await cureOnLeave(battle, active);
            resetStages(battle, active._id);
            swapTeam(user, 0, index);
            [team[0], team[index]] = [team[index], team[0]];
            active = team[0];
            addParticipant(battle, active);
            // id y vida al entrar: la pantalla lo pinta así antes del golpe del rival (no con la vida del final del turno)
            events.push({ type: 'swap', side: 'player', pokemon: active.name, id: String(active._id), hp: active.hp, maxHp: active.maxHp, status: active.status || null });
            break;
        }
        case 'move': {
            try {
                playerMove = pickPlayerMove(combatantOf(battle, active), Number(action.moveIndex));
            } catch (e) {
                throw new HttpError(400, e.message);
            }
            break;
        }
        default:
            throw new HttpError(400, 'Acción no válida');
    }

    // Turno (ataque del jugador, si lo hay, y del rival). Huir y capturar terminan el combate.
    if (battle.status === 'active') {
        const player = combatantOf(battle, active);
        const foe = combatantOf(battle, enemy);
        const enemyMove = enemyDone || enemy.hp <= 0 ? null : presetEnemyMove || chooseEnemyMove(foe, player, rng, aiContext(battle, team, active, enemies));
        const metronomePool = await metronomePoolFor(player, foe);
        // Relevo: solo si hay a quién sacar
        const canSwitch = {
            player: team.some((p) => p !== active && p.hp > 0),
            enemy: battle.kind !== 'wild' && enemies.some((p, i) => i > battle.enemyActive && p.hp > 0),
        };
        const result = resolveTurn({ player, enemy: foe, playerMove, enemyMove, rng, field: battle.field, allowFlee: battle.kind === 'wild', metronomePool, canSwitch });
        events.push(...labelEvents(result.events, itemNames()));
        savePp(battle, result.player);
        savePp(battle, result.enemy);
        saveStages(battle, result.player);
        saveStages(battle, result.enemy);
        saveVolatile(battle, result.player);
        saveVolatile(battle, result.enemy);
        battle.field = result.field;
        battle.markModified('field');

        // Ladrón, Desarme, Truco, Reciclaje: el objeto cambia solo durante el combate,
        // salvo lo que el jugador le quita a un salvaje (se lo queda)
        for (const ev of result.events.filter((x) => ITEM_EVENTS.includes(x.type))) {
            const keep = ev.type === 'item-stolen' && ev.side === 'player' && battle.kind === 'wild';
            for (const [doc, c] of [[active, result.player], [enemy, result.enemy]]) {
                if (keep && doc === active) continue;
                battle.items = { ...battle.items, [String(doc._id)]: c.heldItem || null };
            }
            battle.markModified('items');
        }
        // Día de pago: monedas para el final (solo las del jugador)
        battle.payDay = (battle.payDay || 0) + result.events.filter((x) => x.type === 'pay-day' && x.side === 'player').reduce((sum, x) => sum + x.amount, 0);
        applyCombatant(active, result.player, battle);
        applyCombatant(enemy, result.enemy, battle);
        await Promise.all([active.save(), enemy.save()]);
        // Campana cura / Aromaterapia: cura también al resto del equipo de quien la usa
        for (const ev of result.events.filter((x) => x.type === 'heal-bell')) {
            const bench = ev.side === 'player' ? team : enemies;
            await Promise.all(bench.filter((p) => p.status).map((p) => { p.status = null; p.sleepTurns = 0; return p.save(); }));
        }

        // Teletransporte, Rugido, Remolino: el combate contra el salvaje termina
        if (result.fled && active.hp > 0 && enemy.hp > 0) {
            await finish(battle, 'fled', user);
            events.push(result.fled === 'player' ? { type: 'fled' } : { type: 'escaped', pokemon: enemy.name });
        }

        // Relevo del jugador: elige quién sale (hereda etapas y efectos)
        if (result.batonPass === 'player' && active.hp > 0 && enemy.hp > 0 && battle.status === 'active') {
            battle.baton = batonPassOf(result.player);
            battle.pending = 'replace';
            events.push({ type: 'choose-next', pokemon: active.name, baton: true });
        }
        // Relevo del rival: sale su siguiente pokemon (el que se retira vuelve más tarde)
        if (result.batonPass === 'enemy' && enemy.hp > 0 && active.hp > 0 && battle.status === 'active') {
            const next = enemies.findIndex((p, i) => i > battle.enemyActive && p.hp > 0);
            if (next !== -1) {
                const baton = batonPassOf(result.enemy);
                resetStages(battle, enemy._id);
                const order = [...battle.enemyTeam];
                [order[battle.enemyActive], order[next]] = [order[next], order[battle.enemyActive]];
                battle.enemyTeam = order;
                const incoming = enemies[next];
                battle.stages = { ...battle.stages, [String(incoming._id)]: baton.stages };
                battle.volatiles = { ...battle.volatiles, [String(incoming._id)]: baton.volatile };
                battle.markModified('stages');
                battle.markModified('volatiles');
                battle.participants = [active._id];
                markSeen(user, [incoming]);
                events.push({ type: 'enemy-switch', pokemon: incoming.name });
            }
        }
        if (enemy.hp === 0 && battle.status === 'active') {
            resetStages(battle, enemy._id);
            happenings.push({ what: 'defeat', types: typesOf(enemy), kind: battle.kind });
            await reward(battle, user, team, enemy, events);
            await advanceEnemy(battle, user, enemies, events);
            // Contra el siguiente rival cuenta cuando luche (si lo cambia antes, no se lleva su experiencia)
            // Sale otro del rival: puede cambiar de pokemon sin gastar turno (como en los juegos)
            if (battle.status === 'active' && active.hp > 0 && team.some((p) => p !== active && p.hp > 0)) {
                battle.pending = 'free-switch';
                events.push({ type: 'switch-offer' });
            }
        }
        if (active.hp === 0 && battle.status === 'active') {
            resetStages(battle, active._id);
            const next = team.findIndex((p) => p.hp > 0);
            const alive = team.filter((p) => p.hp > 0).length;
            if (alive > 1) {
                // Varios pueden salir: elige el jugador (acción 'switch')
                battle.pending = 'replace';
                events.push({ type: 'choose-next', pokemon: active.name });
            } else if (next !== -1) {
                swapTeam(user, 0, next);
                addParticipant(battle, team[next]);
                events.push({ type: 'swap', side: 'player', pokemon: team[next].name, forced: true, id: String(team[next]._id), hp: team[next].hp, maxHp: team[next].maxHp, status: team[next].status || null });
            } else {
                await finish(battle, 'lost', user);
                if (battle.kind === 'tower') {
                    user.towerRecord = Math.max(user.towerRecord || 0, battle.towerStreak);
                    events.push({ type: 'tower-end', streak: battle.towerStreak, record: user.towerRecord });
                }
                // El entrenador que te ha ganado dice su frase
                trainerSays(events, battle, 'win', battle.gym && battle.kind !== 'domain' ? await Gym.findById(battle.gym) : null);
                if (battle.kind === 'domain') await resolveChallenge(battle, user, 'lost', events);
                // Primer combate con el rival (recién elegido el inicial): perder no tiene consecuencias
                const first = battle.kind === 'rival' && encounterById(battle.rivalEncounter)?.first;
                if (first) {
                    user.rival = { ...user.rival, firstPending: false, beaten: [...(user.rival.beaten || []), battle.rivalEncounter] };
                    user.markModified('rival');
                    user.$locals.healAfter = true;
                    events.push({ type: 'story', title: 'Tu primer combate', text: 'No pasa nada: tus pokemon ya se han recuperado. ¡La aventura empieza ahora!' });
                }
                events.push({ type: 'lost', ironMan: user.ironMan && battle.kind !== 'tower' && !first, harmless: Boolean(first) });
            }
        }
    }

    if (battle.status === 'won') {
        happenings.push({ what: 'win', kind: battle.kind });
        await advanceEggs(user, events);
        pickupItems(user, team, events);
    }
    // Día de pago: se recogen las monedas al ganar o capturar
    if (['won', 'captured'].includes(battle.status) && battle.payDay > 0) {
        addMoney(user, battle.payDay, 'payDay');
        events.push({ type: 'money', amount: battle.payDay, total: user.money, payDay: true });
        battle.payDay = 0;
    }
    // Torre: cada entrenador vencido cuenta como victoria y sube la racha
    if (battle.kind === 'tower' && (battle.towerStreak || 0) > streakBefore) {
        happenings.push({ what: 'win', kind: 'tower' }, { what: 'tower', streak: battle.towerStreak });
    }
    happenings.push(...happeningsFromEvents(events));
    for (const title of trackMissions(user, happenings)) events.push({ type: 'mission', title });
    // Y en la meta de la comunidad de la semana (si falla, el combate sigue)
    await trackCommunity(user, happenings).catch(() => {});

    battle.turn += 1;
    battle.expiresAt = new Date(Date.now() + BATTLE_TTL_MS);
    battle.log.push({ turn: battle.turn, action, events });
    // Evoluciones del turno: la nueva especie, a la Pokédex (el usuario se guarda entero justo aquí)
    registerCaught(user, events.filter((e) => e.type === 'evolve').map((e) => e.speciesId));
    await Promise.all([battle.save(), user.save()]);

    if (user.$locals.healAfter) {
        await userController.healPokemons(user.username);
    } else if (battle.status === 'lost' && user.ironMan && battle.kind !== 'tower') {
        await userController.resetUser(user.username);
    }
    const fresh = await User.findById(user._id);
    return { battle: await serialize(battle, fresh), events };
};

/** Foto al salvaje de un combate (no gasta turno, una por combate, ver photos.js). Devuelve { photo }. */
export const photographBattle = async (username, battleId) => {
    const user = await getUser(username);
    const battle = await Battle.findOne({ _id: battleId, user: user._id }).catch(() => null);
    if (!battle) throw new HttpError(404, 'Ese combate no existe');
    const enemy = await Pokemon.findById(battle.enemyTeam[battle.enemyActive]);
    if (!enemy) throw new HttpError(409, 'No hay ningún pokemon al que hacer la foto');
    const companion = Boolean(user.companion) && sameId(user.companion, user.pokemons[0]);
    const photo = await takePhoto(user, battle, enemy, { time: timeFor(user), companion, random: rng });
    trackMissions(user, [{ what: 'photo' }]);
    await trackCommunity(user, [{ what: 'photo' }]).catch(() => {});
    await Promise.all([battle.save(), user.save()]);
    return { photo };
};

export const getCurrent = async (username) => {
    const user = await getUser(username);
    const battle = await getActiveBattle(user._id, user);
    return battle ? serialize(battle, user) : null;
};

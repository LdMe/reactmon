/**
 * Modo prueba: atajos para que un admin pruebe el juego sin esperar (siempre sobre su propia cuenta).
 *
 * - Hora forzada (día o noche): cambia los salvajes, lo que apunta la Pokédex, las evoluciones por hora
 *   y el fondo del juego solo para él.
 * - Próximo salvaje: el siguiente encuentro es la especie elegida (y shiny, si se quiere).
 * - Debilitar al rival: los pokemon del combate en curso se quedan con 1 PS.
 * - Huevos: eclosionan ya. Medallas y Liga de la región en la que está. Misiones del día nuevas.
 * - Todos los aspectos y títulos, dinero y objetos.
 * - Pokemon a medida (especie, nivel, shiny, sexo, objeto y cualquier movimiento) y editar los del equipo.
 * - Curar el equipo (vida, estado y PP).
 */
import User from './models/user.js';
import Zone from './models/templates/zone.js';
import Gym from './models/gym.js';
import Pokemon from './models/pokemon.js';
import Battle from './models/battle.js';
import PokemonTemplate from './models/templates/pokemon.js';
import HttpError from './utils/httpError.js';
import { timeOfDay } from './config/pokemon.js';
import { isTester } from './testMode.js';
import { allItems, MAX_ITEM_STACK } from './items.js';
import { APPEARANCES, TITLES } from '../content/appearances.js';
import { regionOfZone, userRegion, championRegions } from './regions.js';
import { advanceEggs } from './daycare.js';
import MoveTemplate from './models/templates/move.js';
import pokemonController from './controllers/pokemon/pokemonController.js';
import { getMoveData } from './controllers/pokemon/moveController.js';
import { getMaxHp } from './controllers/pokemon/statsController.js';
import { MAX_TEAM, storageFull } from './storage.js';
import { setMoney } from './economy.js';
import { ensureTravel } from './travel.js';

const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

export { isTester, timeFor, takeNextWild } from './testMode.js';

const tester = async (username) => {
    const user = await User.findOne({ username });
    if (!user) throw new HttpError(404, 'Usuario no encontrado');
    if (!isTester(user)) throw new HttpError(403, 'Solo para administradores');
    return user;
};

const setDebug = (user, patch) => {
    user.debug = { ...(user.debug || {}), ...patch };
    user.markModified('debug');
};

export const testingView = (user) => ({
    time: user.debug?.time || null,
    realTime: timeOfDay(),
    nextWild: user.debug?.nextWild || null,
    eggs: (user.eggs || []).length,
    region: userRegion(user),
});

export const getTesting = async (username) => testingView(await tester(username));

export const setTestTime = async (username, time) => {
    const user = await tester(username);
    if (![null, 'day', 'night'].includes(time ?? null)) throw new HttpError(400, 'Hora no válida');
    setDebug(user, { time: time || null });
    await user.save();
    return testingView(user);
};

/** Especie por nombre o número de la Pokédex. */
const findSpecies = async (species) => {
    const value = String(species || '').trim().toLowerCase().replace(/\s+/g, '-');
    const template = value && await PokemonTemplate.findOne({ $or: [{ id: value }, { name: value }] }, { name: 1, id: 1 }).lean();
    if (!template) throw new HttpError(400, `La especie «${species}» no existe`);
    return template;
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const moveLabel = (move) => move?.names?.find((n) => n.language?.name === 'es')?.name || move?.name;

/**
 * Movimiento por su nombre en castellano o en inglés (el de PokeAPI: "thunder-wave").
 * Los que aún no están guardados se traen de PokeAPI por su nombre en inglés.
 */
const findMove = async (text) => {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const slug = raw.toLowerCase().replace(/\s+/g, '-');
    const stored = await MoveTemplate.findOne({ name: slug })
        || await MoveTemplate.findOne({ 'names.name': new RegExp(`^${escapeRegex(raw)}$`, 'i') });
    if (stored) return { name: stored.name, label: moveLabel(stored) };
    const fetched = await getMoveData({ name: slug }).catch(() => null);
    if (!fetched?.name) throw new HttpError(400, `El movimiento «${raw}» no existe`);
    return { name: fetched.name, label: moveLabel(fetched) };
};
const findMoves = async (list = []) => {
    const moves = [];
    for (const text of (Array.isArray(list) ? list : []).slice(0, 4)) {
        const move = await findMove(text);
        if (move && !moves.some((m) => m.name === move.name)) moves.push(move);
    }
    return moves;
};

const checkItem = (item) => {
    if (!item) return null;
    if (!allItems()[item]) throw new HttpError(400, 'Ese objeto no existe');
    return item;
};
const GENDERS = ['male', 'female'];
/** Crea el pokemon (en los tests se cambia para no llamar a PokeAPI). */
let makePokemon = (name, options) => pokemonController.getNewPokemon(name, options);
export const setTestPokemonGenerator = (fn) => { makePokemon = fn || ((name, options) => pokemonController.getNewPokemon(name, options)); };
const clampLevel = (level, fallback = 5) => Math.max(1, Math.min(100, Math.round(Number(level) || fallback)));

export const setNextWild = async (username, { species, shiny = false, level = null, moves = [] } = {}) => {
    const user = await tester(username);
    if (!species) {
        setDebug(user, { nextWild: null });
    } else {
        const template = await findSpecies(species);
        const chosen = await findMoves(moves);
        setDebug(user, { nextWild: {
            species: template.name, shiny: Boolean(shiny),
            level: level ? clampLevel(level) : null,
            moves: chosen.map((m) => m.name),
        } });
    }
    await user.save();
    return testingView(user);
};

/** Deja a 1 PS a los pokemon del rival en el combate en curso (un golpe y gana). */
export const weakenEnemies = async (username) => {
    const user = await tester(username);
    const battle = await Battle.findOne({ user: user._id, status: 'active' });
    if (!battle) throw new HttpError(409, 'No estás en ningún combate');
    await Pokemon.updateMany({ _id: { $in: battle.enemyTeam }, hp: { $gt: 1 } }, { $set: { hp: 1 } });
    return testingView(user);
};

/** Los huevos eclosionan ya (al equipo o al PC). */
export const hatchEggs = async (username) => {
    const user = await tester(username);
    if (!user.eggs?.length) throw new HttpError(409, 'No tienes huevos');
    user.eggs = user.eggs.map((egg) => ({ ...egg, progress: Math.max(0, (egg.needed || 1) - 1) }));
    const events = [];
    await advanceEggs(user, events);
    user.markModified('eggs');
    await user.save();
    return { ...testingView(user), hatched: events.filter((e) => e.type === 'hatch').map((e) => e.pokemon) };
};

/** Medallas de todos los gimnasios de la región en la que está y, si se pide, su Liga. */
export const grantRegion = async (username, { champion = false } = {}) => {
    const user = await tester(username);
    const region = userRegion(user);
    const zones = (await Zone.find({ gym: { $ne: null } }).lean()).filter((z) => regionOfZone(z) === region);
    const gyms = await Gym.find({ _id: { $in: zones.map((z) => z.gym) }, league: { $ne: true } }).lean();
    const have = new Set(user.badges.map((b) => String(b.gym)));
    for (const gym of gyms) {
        if (have.has(String(gym._id))) continue;
        const zone = zones.find((z) => String(z.gym) === String(gym._id));
        user.badges.push({ gym: gym._id, name: gym.name, zone: zone?.name, region });
    }
    if (champion && !championRegions(user).includes(region)) {
        ensureTravel(user);
        user.champions = [...new Set([...championRegions(user), region])];
        user.championships = (user.championships || 0) + 1;
    }
    await user.save();
    return testingView(user);
};

/** Misiones del día nuevas (se generan al abrirlas). */
export const resetMissions = async (username) => {
    const user = await tester(username);
    user.missions = null;
    await user.save();
    return testingView(user);
};

/** Todos los aspectos y títulos. */
export const unlockStyles = async (username) => {
    const user = await tester(username);
    user.wardrobe = Object.keys(APPEARANCES);
    user.titles = Object.keys(TITLES);
    await user.save();
    return testingView(user);
};

/** Dinero y 10 de cada objeto (sin pasar del máximo). */
export const giveResources = async (username, { money = 100000, items = 10 } = {}) => {
    const user = await tester(username);
    setMoney(user, Math.min(9999999, (user.money || 0) + Math.max(0, Number(money) || 0)), 'admin');
    if (items > 0) {
        const bag = { ...(user.items instanceof Map ? Object.fromEntries(user.items) : user.items || {}) };
        for (const key of Object.keys(allItems())) bag[key] = Math.min(MAX_ITEM_STACK, Math.max(bag[key] || 0, items));
        user.items = bag;
        user.markModified('items');
    }
    await user.save();
    return testingView(user);
};

/** Movimientos guardados (para el autocompletado): [{ name, label, type }]. */
export const listMoves = async (username) => {
    await tester(username);
    const moves = await MoveTemplate.find({}, { name: 1, names: 1, type: 1 }).populate('type', 'name').lean();
    return moves.map((m) => ({ name: m.name, label: moveLabel(m), type: m.type?.name || null }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es'));
};

/** Su equipo, con lo que se puede editar. */
export const testTeam = async (username) => {
    const user = await tester(username);
    const team = await Pokemon.find({ _id: { $in: user.pokemons } }).populate('activeMoves').lean();
    return user.pokemons.map((id) => team.find((p) => sameId(p._id, id))).filter(Boolean).map((p) => ({
        _id: p._id, name: p.name, id: p.id, level: p.level, hp: p.hp, maxHp: p.maxHp, shiny: Boolean(p.shiny),
        gender: p.gender || null, heldItem: p.heldItem || null,
        moves: (p.activeMoves || []).filter(Boolean).map((m) => ({ name: m.name, label: moveLabel(m) })),
    }));
};

/**
 * Pokemon a medida: { species, level, shiny, gender, heldItem, moves: [hasta 4 nombres] }.
 * Justo esa especie (sin evolucionar por nivel). Sin movimientos, los de su nivel. Al equipo o, si está lleno, al PC.
 */
export const addTestPokemon = async (username, { species, level = 5, shiny = false, gender = null, heldItem = null, moves = [] } = {}) => {
    const user = await tester(username);
    if (storageFull(user)) throw new HttpError(409, 'Tienes el equipo y el PC llenos');
    const template = await findSpecies(species);
    const chosen = await findMoves(moves);
    const item = checkItem(heldItem);
    const pokemon = await makePokemon(template.name, {
        level: clampLevel(level), save: true, exact: true,
        activeMoves: chosen.map((m) => ({ name: m.name })),
        canBeShiny: Boolean(shiny), shinyChance: shiny ? 1 : 0,
    });
    if (!pokemon?._id) throw new HttpError(503, 'No se ha podido crear el pokemon');
    pokemon.owner = user._id;
    pokemon.origin = undefined;
    pokemon.xp = 0;
    pokemon.heldItem = item;
    if (GENDERS.includes(gender)) pokemon.gender = gender;
    await pokemon.save();
    const where = user.pokemons.length < MAX_TEAM ? 'team' : 'pc';
    if (where === 'team') user.pokemons.push(pokemon._id); else user.savedPokemons.push(pokemon._id);
    user.capturedPokemons = [...new Set([...(user.capturedPokemons || []), Number(pokemon.id)])];
    user.seenPokemons = [...new Set([...(user.seenPokemons || []), Number(pokemon.id)])];
    await user.save();
    return { ...testingView(user), added: { name: pokemon.name, level: pokemon.level, shiny: Boolean(pokemon.shiny), where } };
};

/**
 * Cambia un pokemon del equipo: { level, moves: [hasta 4 nombres, cualquiera], heldItem (null = nada), gender }.
 * Cambiar el nivel recalcula la vida y lo cura. Los movimientos nuevos empiezan con los PP llenos.
 */
export const editTestPokemon = async (username, pokemonId, { level, moves, heldItem, gender } = {}) => {
    const user = await tester(username);
    if (!user.pokemons.some((id) => sameId(id, pokemonId))) throw new HttpError(404, 'Ese pokemon no está en tu equipo');
    const pokemon = await Pokemon.findById(pokemonId);
    if (level !== undefined && level !== null && level !== '') {
        pokemon.level = clampLevel(level, pokemon.level);
        pokemon.xp = 0;
        pokemon.maxHp = getMaxHp({ stats: JSON.parse(JSON.stringify(pokemon.stats)), level: pokemon.level });
        pokemon.hp = pokemon.maxHp;
    }
    if (Array.isArray(moves)) {
        const chosen = await findMoves(moves);
        if (chosen.length === 0) throw new HttpError(400, 'Necesita al menos un movimiento');
        const docs = [];
        for (const m of chosen) docs.push(await getMoveData({ name: m.name }));
        pokemon.activeMoves = docs.filter(Boolean).map((d) => d._id);
        pokemon.movePp = new Map();
    }
    if (heldItem !== undefined) pokemon.heldItem = checkItem(heldItem);
    if (gender !== undefined) pokemon.gender = GENDERS.includes(gender) ? gender : null;
    await pokemon.save();
    return { ...testingView(user), team: await testTeam(username) };
};

/** Equipo a tope: vida, estado y PP. */
export const healTestTeam = async (username) => {
    const user = await tester(username);
    const team = await Pokemon.find({ _id: { $in: user.pokemons } });
    await Promise.all(team.map((p) => {
        p.hp = p.maxHp;
        p.status = null;
        p.sleepTurns = 0;
        p.movePp = new Map();
        return p.save();
    }));
    return testingView(user);
};

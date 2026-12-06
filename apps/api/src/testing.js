/**
 * Modo prueba: atajos para que un admin pruebe el juego sin esperar (siempre sobre su propia cuenta).
 *
 * - Hora forzada (día o noche): cambia los salvajes, lo que apunta la Pokédex, las evoluciones por hora
 *   y el fondo del juego solo para él.
 * - Próximo salvaje: el siguiente encuentro es la especie elegida (y shiny, si se quiere).
 * - Debilitar al rival: los pokemon del combate en curso se quedan con 1 PS.
 * - Huevos: eclosionan ya. Medallas y Liga de la región en la que está. Misiones del día nuevas.
 * - Todos los aspectos y títulos, dinero y objetos.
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

export const setNextWild = async (username, { species, shiny = false } = {}) => {
    const user = await tester(username);
    if (!species) {
        setDebug(user, { nextWild: null });
    } else {
        const value = String(species).trim().toLowerCase();
        const template = await PokemonTemplate.findOne({ $or: [{ id: value }, { name: value }] }, { name: 1 }).lean();
        if (!template) throw new HttpError(400, 'Esa especie no existe');
        setDebug(user, { nextWild: { species: template.name, shiny: Boolean(shiny) } });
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
    user.money = Math.min(9999999, (user.money || 0) + Math.max(0, Number(money) || 0));
    if (items > 0) {
        const bag = { ...(user.items instanceof Map ? Object.fromEntries(user.items) : user.items || {}) };
        for (const key of Object.keys(allItems())) bag[key] = Math.min(MAX_ITEM_STACK, Math.max(bag[key] || 0, items));
        user.items = bag;
        user.markModified('items');
    }
    await user.save();
    return testingView(user);
};

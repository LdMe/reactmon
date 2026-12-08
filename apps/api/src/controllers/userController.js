import User from "../models/user.js";
import { releaseDomainsOf } from '../domain.js';
import { ensureRival } from '../rival.js';
import Pokemon from "../models/pokemon.js";
import pokemonController, { getNewPokemon } from "./pokemon/pokemonController.js";
import HttpError from "../utils/httpError.js";
import { startingItems, startingMoney, allItems, addItems } from "../items.js";
import { getSettings } from "../settings.js";
import { getMoveData } from "./pokemon/moveController.js";
import { withListInfo } from "../valuation.js";
import { daycareSlots } from "../daycare.js";
import { ensureGenders } from "../breeding.js";
import { syncOwnedSpecies } from "../pokedex.js";
import Zone from "../models/templates/zone.js";
import { REGIONS, DEFAULT_REGION } from "../regions.js";
import { Listing } from "../market.js";
import { APPEARANCES } from "../../content/appearances.js";
import { MAX_TEAM, pcCapacity, pcHasRoom, teamHasRoom, pcInfo } from "../storage.js";
import { setMoney } from '../economy.js';
import { generateErrandPlan } from '../errands.js';
/** Región de un inicial (cada región tiene los suyos), o null si no lo es. */
const starterRegion = (speciesId) => Object.entries(REGIONS).find(([, r]) => r.starters.includes(Number(speciesId)))?.[0] || null;

const addOwnedPokemon = async (user, pokemon) => {
    pokemon.owner = user._id;
    pokemon.origin = undefined;
    await pokemon.save();
    user.pokemons.push(pokemon._id);
    user.capturedPokemons = [...new Set([...user.capturedPokemons, pokemon.id])];
    user.seenPokemons = [...new Set([...user.seenPokemons, pokemon.id])];
    await user.save();
    await user.populate("pokemons");
    return {
        username: user.username,
        pokemons: user.pokemons,
    };
}

/**
 * Pokémon inicial: uno de los de una región (la región en la que empieza) y solo si el usuario no tiene
 * ningún pokemon. Empieza en la primera zona de esa región.
 */
const addStarter = async (username, speciesId) => {
    const user = await User.findOne({ username });
    if (!user) throw new HttpError(404, "Usuario no encontrado");
    if (user.pokemons.length > 0 || user.savedPokemons.length > 0) {
        throw new HttpError(409, "Ya tienes pokemons");
    }
    const region = starterRegion(speciesId);
    if (!region) {
        throw new HttpError(400, "Ese pokemon no es un inicial");
    }
    const firstZone = await Zone.findOne({ region }).sort({ order: 1 }).lean()
        || (region === DEFAULT_REGION ? null : undefined);
    if (firstZone === undefined) throw new HttpError(409, "Esa región todavía no está preparada");
    const data = await getNewPokemon(Number(speciesId), { level: 5 });
    if (!data) throw new HttpError(503, "No se ha podido crear el pokemon");
    user.region = region;
    user.startRegion = region;
    user.travel = { visited: [region], hubs: [], passes: [], offers: [], declined: [], trips: [] };
    // Sin zonas con región (datos de antes de las regiones), la zona inicial de los Ajustes
    if (firstZone) user.zone = firstZone.name;
    // Con el inicial llega el rival: elige el que tiene ventaja sobre el tuyo
    ensureRival(user, Number(speciesId));
    // ...y te reta nada más elegirlo
    user.rival = { ...user.rival, firstPending: true };
    user.markModified('rival');
    return addOwnedPokemon(user, new Pokemon(data));
}

/** Añade al equipo un rival salvaje capturado (las comprobaciones se hacen en la ruta). */
const captureEnemy = async (user, enemy) => {
    user.enemies = user.enemies.filter((id) => String(id) !== String(enemy._id));
    return addOwnedPokemon(user, enemy);
}
const savePokemonToPc = async (username, pokemonId) => {
    try {
        const user = await User.findOne({ username }).populate("pokemons");
        await user.populate("savedPokemons");
        const pokemon = user.pokemons.find((pokemon) => { return pokemon._id.toString() === pokemonId });
        if (!pokemon) {
            throw new Error("No se ha encontrado el pokemon");
        }
        if (!pcHasRoom(user)) {
            throw new Error(`El PC está lleno (${pcCapacity(user)} pokemon)`);
        }
        if (user.pokemons.length === 1) {
            throw new Error("No puedes guardar el último pokemon");
        }
        user.savedPokemons.push(pokemon);
        user.pokemons = user.pokemons.filter((pokemon) => { return pokemon._id.toString() !== pokemonId });
        await user.save();
        /* const pokemons = user.pokemons.map((pokemon) => pokemonController.getReducedPokemonData(pokemon));
        const savedPokemons = user.savedPokemons.map((pokemon) => pokemonController.getReducedPokemonData(pokemon));
        return {
            username: user.username,
            pokemons: pokemons,
            savedPokemons: savedPokemons,
        } */
        return user;
    }
    catch (e) {
        console.error(e);
        return {
            error: e.message,
        }
    }
}
const removePokemonFromPc = async (username, pokemonId) => {
    try {
        const user = await User.findOne({ username }).populate("pokemons");
        await user.populate("savedPokemons");
        if (!teamHasRoom(user)) {
            throw new Error(`No puedes llevar más de ${MAX_TEAM} pokemon en el equipo`);
        }
        const pokemon = user.savedPokemons.find((pokemon) => { return pokemon._id.toString() === pokemonId });
        if (!pokemon) {
            return { error: "No se ha encontrado el pokemon" };
        }
        if (pokemon.listed) {
            return { error: "Está a la venta en el mercado: retira la oferta antes" };
        }
        user.pokemons.push(pokemon);
        user.savedPokemons = user.savedPokemons.filter((pokemon) => { return pokemon._id.toString() !== pokemonId });
        await user.save();
        /* const pokemons = user.pokemons.map((pokemon) => pokemonController.getReducedPokemonData(pokemon));
        const savedPokemons = user.savedPokemons.map((pokemon) => pokemonController.getReducedPokemonData(pokemon));
        return {
            username: user.username,
            pokemons: pokemons,
            savedPokemons: savedPokemons,
        } */

        return user;
    }
    catch (e) {
        console.error(e);
        return {
            error: e.message,
        }
    }
}
/** PC del usuario. Sin `full`, ligero: sin la lista de movimientos que pueden aprender (ver withListInfo). */
const getSavedPokemons = async (username, { full = false } = {}) => {

    const user = await User.findOne({ username }).populate("savedPokemons");
    const updatedPokemons = await updatePokemonsVersion(user.savedPokemons);
    await ensureGenders(updatedPokemons);
    await syncOwnedSpecies(user, updatedPokemons);
    return withListInfo(updatedPokemons, { light: !full });
}
const fixStatMultiplier = (stats) => {
    for (const stat of stats) {
        stat.multiplier = 1;
    }
    return stats;
}
const updatePokemonsVersion = async (pokemons) => {

    const updatedPokemons = await Promise.all(pokemons.map(async (pokemon) => {
        if (pokemon.sprites?.versions) {
            const newPokemon = pokemonController.getReducedPokemonData(pokemon);
            newPokemon._id = pokemon._id;
            await pokemonController.updatePokemon(newPokemon);
            return newPokemon;
        }
        return pokemon;
    }))
    return updatedPokemons;
}
const getUserPokemons = async (username) => {
    const user = await User.findOne({ username }).populate("pokemons");
    const updatedPokemons = await updatePokemonsVersion(user.pokemons);
    await ensureGenders(updatedPokemons);
    await syncOwnedSpecies(user, updatedPokemons);
    return withListInfo(updatedPokemons);
}
/**
 * Decide sobre un movimiento pendiente: `forget` es el movimiento activo que se olvida para
 * aprender `move`, o null para no aprenderlo.
 */
const learnMove = async (username, pokemonId, move, forget) => {
    const user = await User.findOne({ username });
    const pokemon = await Pokemon.findById(pokemonId).catch(() => null);
    if (!user || !pokemon || String(pokemon.owner) !== String(user._id)) {
        throw new HttpError(404, "Pokemon no encontrado");
    }
    if (!pokemon.pendingMoves.includes(move)) {
        throw new HttpError(400, "Ese movimiento no está pendiente");
    }
    if (forget) {
        const index = pokemon.activeMoves.findIndex((m) => m.name === forget);
        if (index === -1) throw new HttpError(400, "Ese movimiento no lo conoce");
        const moveData = await getMoveData({ name: move });
        if (!moveData) throw new HttpError(503, "No se ha podido cargar el movimiento");
        const ids = pokemon.activeMoves.map((m) => m._id);
        ids[index] = moveData._id;
        pokemon.activeMoves = ids;
        pokemon.movePp?.delete?.(forget);
    }
    pokemon.pendingMoves = pokemon.pendingMoves.filter((m) => m !== move);
    await pokemon.save();
    return Pokemon.findById(pokemon._id);
}

/** Cambia el orden de los movimientos activos: `order` son los mismos nombres en el orden nuevo. */
const reorderMoves = async (username, pokemonId, order) => {
    const user = await User.findOne({ username });
    const pokemon = await Pokemon.findById(pokemonId).populate("activeMoves").catch(() => null);
    if (!user || !pokemon || String(pokemon.owner) !== String(user._id)) {
        throw new HttpError(404, "Pokemon no encontrado");
    }
    const current = pokemon.activeMoves.filter(Boolean);
    const names = Array.isArray(order) ? order.map(String) : [];
    const same = names.length === current.length && new Set(names).size === names.length
        && names.every((name) => current.some((m) => m.name === name));
    if (!same) throw new HttpError(400, "El orden tiene que tener los mismos movimientos");
    pokemon.activeMoves = names.map((name) => current.find((m) => m.name === name)._id);
    await pokemon.save();
    return Pokemon.findById(pokemon._id);
}

const healPokemons = async (username) => {
    const user = await User.findOne({ username }).populate("pokemons");
    const pokemons = user.pokemons;
    const healedPokemons = await Promise.all(pokemons.map(async (pokemon) => {
        pokemon.hp = pokemon.maxHp;
        pokemon.status = null;
        pokemon.sleepTurns = 0;
        pokemon.movePp = new Map(); // PP al máximo
        await pokemon.save();
        return pokemon;
    }));
    user.pokemons = healedPokemons;
    await user.save();
    return {
        username: user.username,
        pokemons: healedPokemons,
    }
}

const swapPokemons = async (username, id1, id2) => {
    if (id1 === id2) {
        return;
    }
    const user = await User.findOne({ username }).populate("pokemons");
    await user.populate("savedPokemons");
    const pokemons = user.pokemons;
    const savedPokemons = user.savedPokemons;
    let index1 = pokemons.findIndex((pokemon) => { return pokemon._id.toString() === id1 });
    let index2 = pokemons.findIndex((pokemon) => { return pokemon._id.toString() === id2 });
    let index1Pc = savedPokemons.findIndex((pokemon) => { return pokemon._id.toString() === id1 });
    let index2Pc = savedPokemons.findIndex((pokemon) => { return pokemon._id.toString() === id2 });
    if ((index1 === -1 && index1Pc === -1) || (index2 === -1 && index2Pc === -1)) {
        throw new Error("No se han encontrado los pokemons");
    }
    const pokemon1 = index1 === -1 ? savedPokemons[index1Pc] : pokemons[index1];
    const pokemon2 = index2 === -1 ? savedPokemons[index2Pc] : pokemons[index2];
    if (pokemon1.listed || pokemon2.listed) {
        return { error: "Está a la venta en el mercado: retira la oferta antes" };
    }

    if ((index1 === 0 && pokemon2.hp === 0) || (index2 === 0 && pokemon1.hp === 0)) {
        return {
            username: user.username,
            pokemons: pokemons,//.map((pokemon) => pokemonController.getReducedPokemonData(pokemon)),
            savedPokemons: savedPokemons//.map((pokemon) => pokemonController.getReducedPokemonData(pokemon))
        }
    }
    const aux = pokemon1;
    if (index1 !== -1) {
        pokemons[index1] = pokemon2;
    }
    else {
        savedPokemons[index1Pc] = pokemon2;
    }
    if (index2 !== -1) {
        pokemons[index2] = aux;
    }
    else {
        savedPokemons[index2Pc] = aux;
    }
    user.pokemons = pokemons;
    user.savedPokemons = savedPokemons;
    await user.save();
    return user;
    /* 
    const reducedPokemons = pokemons.map((pokemon) => pokemonController.getReducedPokemonData(pokemon));
    const reducedSavedPokemons = savedPokemons.map((pokemon) => pokemonController.getReducedPokemonData(pokemon));
    return {
        username: user.username,
        pokemons: reducedPokemons,
        savedPokemons : reducedSavedPokemons,
    } */
}

/**
 * Soltar un pokemon, del equipo o del PC (nunca el último del equipo).
 * El objeto que llevara equipado vuelve a la mochila.
 */
const removePokemon = async (username, id) => {
    try {
        const user = await User.findOne({ username }).populate("pokemons");
        await user.populate("savedPokemons");
        const sameId = (pokemon) => pokemon._id.toString() === id.toString();
        const saved = !user.pokemons.some(sameId);
        const pokemons = saved ? user.savedPokemons : user.pokemons;
        const index = pokemons.findIndex(sameId);
        if (index === -1) {
            return { error: "No se ha encontrado el pokemon" };
        }
        if (!saved && pokemons.length === 1) {
            return { error: "No puedes liberar a tu último pokemon" };
        }
        const pokemon = pokemons[index];
        if (pokemon.favorite) {
            return { error: "Es uno de tus favoritos: quítale la marca antes de soltarlo" };
        }
        if (pokemon.listed) {
            return { error: "Está a la venta en el mercado: retira la oferta antes" };
        }
        if (pokemon.heldItem && allItems()[pokemon.heldItem]) addItems(user, pokemon.heldItem, 1);
        await Pokemon.findByIdAndDelete(pokemon._id);
        pokemons.splice(index, 1);
        if (saved) {
            user.savedPokemons = pokemons;
        } else {
            user.pokemons = pokemons;
        }
        await user.save();
        return {
            username: user.username,
            pokemons: user.pokemons,
            savedPokemons: user.savedPokemons,
        }
    } catch (err) {
        console.error(err);
        return { error: err.message };
    }
}

/** Marca o desmarca un pokemon (del equipo o del PC) como favorito. */
const setFavorite = async (username, id, favorite) => {
    const user = await User.findOne({ username });
    if (!user) throw new HttpError(404, "Usuario no encontrado");
    const owned = [...user.pokemons, ...user.savedPokemons].some((p) => String(p) === String(id));
    if (!owned) throw new HttpError(404, "Pokemon no encontrado");
    const pokemon = await Pokemon.findByIdAndUpdate(id, { $set: { favorite: Boolean(favorite) } }, { new: true });
    return { _id: pokemon._id, favorite: pokemon.favorite };
};

/**
 * Soltar varios pokemon del PC de una vez. Los favoritos y los que no están en el PC se saltan.
 * Lo que llevaran equipado vuelve a la mochila. Devuelve cuántos se han soltado y el PC que queda.
 */
const releaseMany = async (username, ids) => {
    if (!Array.isArray(ids) || ids.length === 0) throw new HttpError(400, "No has elegido ningún pokemon");
    const user = await User.findOne({ username });
    if (!user) throw new HttpError(404, "Usuario no encontrado");
    const wanted = new Set(ids.map(String));
    const inPc = user.savedPokemons.filter((p) => wanted.has(String(p)));
    const pokemons = await Pokemon.find({ _id: { $in: inPc }, owner: user._id, favorite: { $ne: true }, listed: { $ne: true } }, { heldItem: 1 }).lean();
    const items = allItems();
    for (const pokemon of pokemons) {
        if (pokemon.heldItem && items[pokemon.heldItem]) addItems(user, pokemon.heldItem, 1);
    }
    const released = new Set(pokemons.map((p) => String(p._id)));
    await Pokemon.deleteMany({ _id: { $in: [...released] } });
    user.savedPokemons = user.savedPokemons.filter((p) => !released.has(String(p)));
    await user.save();
    return {
        released: released.size,
        skipped: ids.length - released.size,
        items: pokemons.filter((p) => p.heldItem).length,
        pc: pcInfo(user),
    };
};

const getUser = async (username) => {
    const user = await User.findOne({ username }).populate("pokemons");
    if (!user) {
        return null;
    }
    const userData = { ...user._doc };
    delete userData.password;
    // El Diario va aparte (GET /api/game/journal)
    delete userData.rumors;
    delete userData.mail;
    delete userData.errands;
    delete userData.errandPlan;
    delete userData.explorer;
    delete userData.album;
    userData.pc = pcInfo(user);
    return userData;
}
const clearFight = async (username) => {
    try {
        const user = await User.findOne({ username }).populate("pokemons");
        if (user.enemies.length > 0) {
            for (const enemy of user.enemies) {
                try {
                    const pokemon = await Pokemon.findById(enemy._id);
                    if (!pokemon || pokemon.owner) {
                        continue;
                    }
                    await Pokemon.findByIdAndDelete(enemy._id);
                }
                catch (e) {
                    console.error(e);
                }
            }
            user.enemies = [];
            await user.save();
        }
    }
    catch (e) {
        console.error(e);
    }
}

/**
 * Empezar de cero: borra los pokemon (equipo, PC, guardería) y todo el progreso; se conservan
 * la cuenta y sus datos de acceso. `ironMan`: el modo de la partida nueva (si no se indica, el mismo).
 */
const resetUser = async (username, { ironMan } = {}) => {
    const user = await User.findOne({ username });
    if (!user) throw new HttpError(404, "Usuario no encontrado");
    const daycarePokemon = daycareSlots(user).map((s) => s.pokemon);
    // Los que defienden gimnasios también (y los gimnasios quedan libres)
    await releaseDomainsOf(user._id);
    await Pokemon.deleteMany({ _id: { $in: [...user.pokemons, ...user.savedPokemons, ...user.enemies, ...daycarePokemon] } });
    // Lo que tuviera a la venta en el mercado ya no existe
    await Listing.updateMany({ seller: user._id, status: 'open' }, { $set: { status: 'cancelled' } });
    user.pokemons = [];
    user.savedPokemons = [];
    user.enemies = [];
    user.maxLevel = getSettings().startingMaxLevel;
    setMoney(user, startingMoney(), 'reset');
    user.items = startingItems();
    user.badges = [];
    user.seenPokemons = [];
    user.capturedPokemons = [];
    user.seenAt = {};
    user.championships = 0;
    user.hallOfFame = [];
    user.rival = null;
    user.villain = null;
    user.explore = null;
    user.trail = null;
    user.lure = null;
    // El Diario y el compañero son de la partida: empiezan de cero
    user.companion = null;
    user.rumors = [];
    user.mail = [];
    user.errands = {};
    // Historias nuevas: aunque pases por los mismos sitios, no te pedirán lo mismo
    user.errandPlan = generateErrandPlan();
    user.secrets = [];
    user.explorer = { pages: [], stage: 0 };
    user.fishing = null;
    user.album = [];
    user.daycare = null;
    user.eggs = [];
    user.pokedexRewards = [];
    user.towerRecord = 0;
    user.pcBoxes = 0;
    // Lo comprado con el dinero de la partida se pierde; un aspecto inicial puesto se conserva
    user.wardrobe = [];
    user.titles = [];
    if (APPEARANCES[user.appearance]?.rarity !== 'starter') user.appearance = null;
    user.title = null;
    user.packs = {};
    user.missions = null;
    user.domain = undefined;
    if (ironMan !== undefined) user.ironMan = Boolean(ironMan);
    // Al empezar de nuevo se vuelve a elegir región (con el inicial)
    user.region = null;
    user.startRegion = null;
    user.champions = [];
    user.travel = null;
    user.zone = null; // el hook pre-save la devuelve a la zona inicial
    await user.save();
    return user;
}
/*
get all users
*/
const getAllUsers = async () => {
    const users = await User.find({}, { password: 0 })
    return users;
}

/*
get all users with pokemons
*/
const getConnectedUsers = async () => {
    const users = await User.find({ isConnected: true }, { password: 0 })
    return users;
}
const connectUser = async (username) => {
    const user = await User.findOne({ username });
    if (!user) {
        return;
    }
    user.isConnected = true;
    const lastLogin = Date.now();
    // if it has passed more than 1 hour since last login, we add 1 to loginCount
    if (lastLogin - user.lastLogin > 60 * 60 * 1000) {
        user.loginCount++;
    }

    user.lastLogin = lastLogin;
    await user.save();
}

const disconnectUser = async (username) => {
    const user = await User.findOne({ username });
    if (!user) {
        return;
    }
    user.isConnected = false;
    user.activeTime += (Date.now() - user.lastLogin) / 1000;
    await user.save();
}
const setZone = async (username, zone) => {

    const user = await User.findOne({ username });
    user.zone = zone;
    await user.save();
    return user;
}
const updateUser = async (user) => {
    const newUser = await User.findOneAndUpdate({ username: user.username }, user, { new: true });
    return newUser;
}
export default {
    setFavorite,
    releaseMany,
    learnMove,
    reorderMoves,
    addStarter,
    captureEnemy,
    getUserPokemons,
    healPokemons,
    swapPokemons,
    removePokemon,
    getUser,
    clearFight,
    savePokemonToPc,
    getSavedPokemons,
    removePokemonFromPc,
    getAllUsers,
    getConnectedUsers,
    connectUser,
    disconnectUser,
    setZone,
    updateUser,
    resetUser
}
/**
 * Panel de administración: usuarios, zonas, gimnasios, resumen del juego y mantenimiento.
 * Todas las rutas que lo usan están detrás de isAdmin (ver routes/admin.js).
 */
import mongoose from "mongoose";
import User from "../models/user.js";
import Pokemon from "../models/pokemon.js";
import Battle from "../models/battle.js";
import Gym from "../models/gym.js";
import Zone, { zoneRequirements, byZoneOrder, zoneGenerations } from "../models/templates/zone.js";
import { spawnTable, spawnOddsByTime, timeOfDay, rarityAt, TIMES } from "../spawns.js";
import { GameEvent, clearEventCache } from "../events.js";
import { RARITIES, availableGenerations, generationOf, MAX_POKEMON, GENERATIONS } from "../config/pokemon.js";
import Habitat from "../models/templates/habitat.js";
import Type from "../models/templates/type.js";
import PokemonTemplate from "../models/templates/pokemon.js";
import HttpError from "../utils/httpError.js";
import { allItems, MAX_ITEM_STACK } from "../items.js";
import { findPackType } from "../packs.js";
import { getSettings, updateSettings } from "../settings.js";
import userController from "./userController.js";
import pokemonController from "./pokemon/pokemonController.js";
import { MAX_TEAM, pcHasRoom } from "../storage.js";
import { gymSprite } from "../style.js";
import { REGIONS, DEFAULT_REGION, regionOfZone } from "../regions.js";

/** Región válida (content/regions.js). */
const regionField = (value) => {
    const region = String(value || DEFAULT_REGION);
    if (!REGIONS[region]) throw new HttpError(400, "Esa región no existe");
    return region;
};
import { APPEARANCES } from "../../content/appearances.js";
import { setMoney } from '../economy.js';


const isId = (id) => mongoose.isValidObjectId(id);

const int = (value, name, min, max) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) {
        throw new HttpError(400, `${name}: tiene que ser un número entero entre ${min} y ${max}`);
    }
    return n;
};

const optionalInt = (value, name, min, max) =>
    (value === null || value === undefined || value === "" ? null : int(value, name, min, max));

const text = (value, name, { required = false, max = 60 } = {}) => {
    const s = String(value ?? "").trim();
    if (required && !s) throw new HttpError(400, `${name} es obligatorio`);
    if (s.length > max) throw new HttpError(400, `${name}: como mucho ${max} caracteres`);
    return s;
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sameName = (name) => new RegExp(`^${escapeRegex(name)}$`, "i");

// ---------------------------------------------------------------------------
// Especies, hábitats y tipos (para los selectores del panel)
// ---------------------------------------------------------------------------

export const getSpecies = async () => {
    const templates = await PokemonTemplate.find({}, { id: 1, name: 1, sprites: 1, types: 1 }).lean();
    return templates
        .map((t) => ({
            id: Number(t.id),
            name: t.name,
            sprite: t.sprites?.front_default || null,
            types: (t.types || []).map((type) => type?.name ?? type),
            generation: generationOf(t.id),
        }))
        .filter((t) => Number.isFinite(t.id) && t.id <= MAX_POKEMON)
        .sort((a, b) => a.id - b.id);
};

export const getHabitats = async () => {
    const habitats = await Habitat.find({}, { name: 1, names: 1, pokemon_species: 1 }).lean();
    return habitats.map((h) => ({
        name: h.name,
        label: h.names?.find((n) => n.language?.name === "es")?.name || h.name,
        species: (h.pokemon_species || []).map((s) => s.name),
    }));
};

/** Generaciones disponibles y rarezas (para los selectores). */
export const getCatalog = () => ({
    generations: availableGenerations(),
    rarities: Object.entries(RARITIES).map(([key, r]) => ({ key, label: r.label, weight: r.weight })),
});

export const getTypes = async () => {
    const types = await Type.find({}, { name: 1, names: 1 }).lean();
    return types
        .filter((t) => !["unknown", "shadow", "stellar"].includes(t.name))
        .map((t) => ({ name: t.name, label: t.names?.find((n) => n.language?.name === "es")?.name || t.name }));
};

// ---------------------------------------------------------------------------
// Resumen
// ---------------------------------------------------------------------------

/** Cifras del juego y avisos de configuración (gimnasios sin entrenadores, zonas sin especies...). */
export const getStats = async () => {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [users, connected, activeWeek, owned, orphans, battles, zones, gyms, habitats, capturedAgg, badgesAgg] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isConnected: true }),
        User.countDocuments({ lastLogin: { $gte: weekAgo } }),
        Pokemon.countDocuments({ owner: { $ne: null } }),
        countOrphans(),
        Battle.aggregate([{ $group: { _id: { status: "$status", kind: "$kind" }, n: { $sum: 1 } } }]),
        Zone.find().populate("gym").lean(),
        Gym.find().lean(),
        Habitat.find({}, { name: 1, pokemon_species: 1 }).lean(),
        User.aggregate([{ $group: { _id: null, n: { $sum: { $size: { $ifNull: ["$capturedPokemons", []] } } } } }]),
        User.aggregate([{ $group: { _id: null, n: { $sum: { $size: { $ifNull: ["$badges", []] } } } } }]),
    ]);

    // Especies descargadas por generación (PokemonTemplate guarda el id como texto)
    const templateIds = (await PokemonTemplate.find({}, { id: 1 }).lean()).map((t) => Number(t.id)).filter(Number.isFinite);
    const species = {
        max: MAX_POKEMON,
        downloaded: templateIds.filter((id) => id <= MAX_POKEMON).length,
        generations: GENERATIONS.filter((g) => g.last <= 386).map((g, i, all) => {
            const first = i === 0 ? 1 : all[i - 1].last + 1;
            return {
                number: g.number,
                label: g.label,
                total: g.last - first + 1,
                enabled: first <= MAX_POKEMON,
                downloaded: templateIds.filter((id) => id >= first && id <= g.last).length,
                zones: zones.filter((z) => zoneGenerations(z).includes(g.number)).length,
            };
        }),
    };

    const battlesBy = (filter) => battles.filter((b) => filter(b._id)).reduce((sum, b) => sum + b.n, 0);
    const habitatSpecies = new Map(habitats.map((h) => [h.name, h.pokemon_species?.length || 0]));
    const { startZone } = getSettings();

    const warnings = [];
    if (!zones.some((z) => z.name === startZone)) {
        warnings.push({ level: "error", section: "settings", text: `La zona inicial "${startZone}" no existe: los jugadores nuevos no tendrán salvajes.` });
    }
    for (const zone of zones) {
        const species = zone.pokemon_species?.length || habitatSpecies.get(zone.habitat) || 0;
        if (species === 0) warnings.push({ level: "error", section: "zones", id: zone._id, text: `${zone.name} no tiene pokemon salvajes (ni lista propia ni hábitat con especies).` });
        if (!zone.gym) warnings.push({ level: "info", section: "zones", id: zone._id, text: `${zone.name} no tiene gimnasio.` });
        if (zone.wildLevel?.min && zone.wildLevel?.max && zone.wildLevel.min > zone.wildLevel.max) {
            warnings.push({ level: "warn", section: "zones", id: zone._id, text: `${zone.name}: el nivel mínimo de los salvajes es mayor que el máximo.` });
        }
        if (zone.trainerLevel?.min && zone.trainerLevel?.max && zone.trainerLevel.min > zone.trainerLevel.max) {
            warnings.push({ level: "warn", section: "zones", id: zone._id, text: `${zone.name}: el nivel mínimo de los entrenadores es mayor que el máximo.` });
        }
    }
    if (MAX_POKEMON < 386) {
        warnings.push({ level: "warn", section: "species", text: `El servidor solo usa las especies 1-${MAX_POKEMON} (MAX_POKEMON=${MAX_POKEMON} en el .env). Para tener la 2ª y la 3ª generación: pon MAX_POKEMON=386 en el .env del servidor, reconstruye la API y ejecuta npm run seed.` });
    }
    if (species.downloaded < MAX_POKEMON) {
        warnings.push({ level: "error", section: "species", text: `Faltan ${MAX_POKEMON - species.downloaded} especies por descargar de PokeAPI: ejecuta npm run seed en el servidor.` });
    }
    const unusedGenerations = species.generations.filter((g) => g.enabled && g.number > 1 && g.downloaded > 0 && g.zones === 0);
    if (unusedGenerations.length) {
        warnings.push({ level: "info", section: "zones", text: `Ninguna zona tiene pokemon de ${unusedGenerations.map((g) => g.label).join(" ni de ")}: márcalo en Zonas › Generaciones.` });
    }
    for (const gym of gyms) {
        const trainers = (gym.trainers || []).filter((t) => t?.pokemons?.length);
        if (trainers.length === 0) warnings.push({ level: "error", section: "gyms", id: gym._id, text: `El gimnasio ${gym.name} no tiene entrenadores con pokemon: no se puede jugar.` });
        if (!gym.league && (!gym.zone || !zones.some((z) => String(z.gym?._id) === String(gym._id)))) {
            warnings.push({ level: "warn", section: "gyms", id: gym._id, text: `El gimnasio ${gym.name} no está en ninguna zona.` });
        }
    }

    return {
        users: { total: users, connected, activeWeek },
        pokemons: { owned, orphans, captured: capturedAgg[0]?.n || 0 },
        badges: badgesAgg[0]?.n || 0,
        battles: {
            active: battlesBy((id) => id.status === "active"),
            wild: battlesBy((id) => id.kind === "wild"),
            trainer: battlesBy((id) => id.kind === "trainer"),
            gym: battlesBy((id) => id.kind === "gym"),
            pvp: battlesBy((id) => id.kind === "pvp"),
            gymWins: battlesBy((id) => id.kind === "gym" && id.status === "won"),
        },
        zones: zones.length,
        gyms: gyms.length,
        species,
        warnings,
    };
};

// ---------------------------------------------------------------------------
// Usuarios
// ---------------------------------------------------------------------------

const userSummary = (u) => ({
    _id: u._id,
    username: u.username,
    role: u.role,
    isConnected: u.isConnected,
    lastLogin: u.lastLogin,
    activeTime: u.activeTime,
    loginCount: u.loginCount,
    maxLevel: u.maxLevel,
    money: u.money,
    zone: u.zone,
    ironMan: u.ironMan,
    badges: u.badges?.length || 0,
    team: u.pokemons?.length || 0,
    pc: u.savedPokemons?.length || 0,
    captured: u.capturedPokemons?.length || 0,
});

export const listUsers = async () => {
    const users = await User.find({}, { password: 0, seenPokemons: 0, enemies: 0 }).sort({ lastLogin: -1 }).lean();
    return users.map(userSummary);
};

const findUser = async (id) => {
    if (!isId(id)) throw new HttpError(404, "Usuario no encontrado");
    const user = await User.findById(id);
    if (!user) throw new HttpError(404, "Usuario no encontrado");
    return user;
};

const pokemonSummary = (p) => ({
    _id: p._id,
    id: p.id,
    name: p.name,
    level: p.level,
    hp: p.hp,
    maxHp: p.maxHp,
    status: p.status,
    shiny: p.shiny,
    sprite: p.sprites?.front_default,
    types: (p.types || []).map((t) => t?.type?.name ?? t?.name ?? t),
});

export const getUserDetail = async (id) => {
    const user = await findUser(id);
    const [team, pc, battle] = await Promise.all([
        Pokemon.find({ _id: { $in: user.pokemons } }, { moves: 0, evolutions: 0, species: 0 }),
        Pokemon.find({ _id: { $in: user.savedPokemons } }, { moves: 0, evolutions: 0, species: 0 }),
        Battle.findOne({ status: "active", $or: [{ user: user._id }, { "players.username": user.username }] }, { kind: 1, createdAt: 1, trainerName: 1 }).lean(),
    ]);
    const order = (list, ids) => ids.map((pid) => list.find((p) => String(p._id) === String(pid))).filter(Boolean).map(pokemonSummary);
    return {
        ...userSummary(user),
        items: Object.fromEntries(user.items || []),
        badges: (user.badges || []).map((b) => ({ _id: b._id, name: b.name, zone: b.zone, date: b.date })),
        hardcore: user.hardcore,
        team: order(team, user.pokemons),
        pc: order(pc, user.savedPokemons),
        activeBattle: battle,
    };
};

/**
 * Cambia datos de un usuario: { role, money, maxLevel, zone, ironMan, items, removeBadges: [ids] }.
 * `me` es el admin que hace el cambio (no puede quitarse el rol a sí mismo).
 */
export const updateUser = async (id, patch, me) => {
    const user = await findUser(id);
    if (patch.role !== undefined) {
        if (!["user", "admin"].includes(patch.role)) throw new HttpError(400, "Rol no válido");
        if (user.username === me && patch.role !== "admin") throw new HttpError(409, "No puedes quitarte el rol de administrador");
        user.role = patch.role;
    }
    if (patch.money !== undefined) setMoney(user, int(patch.money, "Dinero", 0, 9999999), "admin");
    if (patch.maxLevel !== undefined) user.maxLevel = int(patch.maxLevel, "Nivel máximo", 1, 100);
    if (patch.ironMan !== undefined) user.ironMan = Boolean(patch.ironMan);
    if (patch.zone !== undefined) {
        if (!(await Zone.exists({ name: patch.zone }))) throw new HttpError(400, "Esa zona no existe");
        user.zone = patch.zone;
    }
    if (patch.items !== undefined) {
        const items = {};
        for (const [key, count] of Object.entries(patch.items || {})) {
            if (!allItems()[key]) throw new HttpError(400, `El objeto ${key} no existe`);
            const n = int(count, allItems()[key].name, 0, MAX_ITEM_STACK);
            if (n > 0) items[key] = n;
        }
        user.items = items;
    }
    if (Array.isArray(patch.removeBadges) && patch.removeBadges.length > 0) {
        const remove = new Set(patch.removeBadges.map(String));
        user.badges = user.badges.filter((b) => !remove.has(String(b._id)));
    }
    await user.save();
    return getUserDetail(user._id);
};

export const healUser = async (id) => {
    const user = await findUser(id);
    await userController.healPokemons(user.username);
    return getUserDetail(user._id);
};

/** Cierra el combate en curso de un usuario (si se ha quedado atascado). */
export const endUserBattle = async (id) => {
    const user = await findUser(id);
    const battles = await Battle.find({ status: "active", $or: [{ user: user._id }, { "players.username": user.username }] });
    for (const battle of battles) {
        battle.status = "abandoned";
        if (battle.kind !== "pvp") await Pokemon.deleteMany({ _id: { $in: battle.enemyTeam }, owner: null });
        await battle.save();
    }
    return getUserDetail(user._id);
};

export const resetUser = async (id) => {
    const user = await findUser(id);
    await endUserBattle(id);
    await userController.resetUser(user.username);
    return getUserDetail(user._id);
};

export const deleteUser = async (id, me) => {
    const user = await findUser(id);
    if (user.username === me) throw new HttpError(409, "No puedes borrar tu propia cuenta desde aquí");
    await endUserBattle(id);
    await Pokemon.deleteMany({ $or: [{ owner: user._id }, { _id: { $in: [...user.pokemons, ...user.savedPokemons, ...user.enemies] } }] });
    await Battle.deleteMany({ user: user._id });
    await User.deleteOne({ _id: user._id });
};

/** Regala un pokemon a un usuario: al equipo si cabe, si no al PC. */
export const giftPokemon = async (id, { species, level }) => {
    const user = await findUser(id);
    const lvl = int(level ?? 5, "Nivel", 1, 100);
    const template = await PokemonTemplate.findOne({ $or: [{ id: String(species) }, { name: String(species) }] }).lean();
    if (!template) throw new HttpError(400, "Esa especie no existe");
    const toTeam = user.pokemons.length < MAX_TEAM;
    if (!toTeam && !pcHasRoom(user)) throw new HttpError(409, "El equipo y el PC están llenos");
    const pokemon = await pokemonController.getNewPokemon(template.name, { level: lvl, save: true });
    if (!pokemon?._id) throw new HttpError(503, "No se ha podido crear el pokemon");
    await Pokemon.updateOne({ _id: pokemon._id }, { $set: { owner: user._id, xp: 0 }, $unset: { origin: 1 } });
    if (toTeam) user.pokemons.push(pokemon._id);
    else user.savedPokemons.push(pokemon._id);
    user.capturedPokemons = [...new Set([...user.capturedPokemons, Number(template.id)])];
    user.seenPokemons = [...new Set([...user.seenPokemons, Number(template.id)])];
    await user.save();
    return getUserDetail(user._id);
};

/** Libera (borra) un pokemon de un usuario. No puede quedarse sin equipo. */
export const releasePokemon = async (id, pokemonId) => {
    const user = await findUser(id);
    const inTeam = user.pokemons.some((p) => String(p) === String(pokemonId));
    const inPc = user.savedPokemons.some((p) => String(p) === String(pokemonId));
    if (!inTeam && !inPc) throw new HttpError(404, "Ese pokemon no es de este usuario");
    if (inTeam && user.pokemons.length === 1) throw new HttpError(409, "Es el único pokemon de su equipo");
    user.pokemons = user.pokemons.filter((p) => String(p) !== String(pokemonId));
    user.savedPokemons = user.savedPokemons.filter((p) => String(p) !== String(pokemonId));
    await user.save();
    await Pokemon.deleteOne({ _id: pokemonId });
    return getUserDetail(user._id);
};

// ---------------------------------------------------------------------------
// Zonas
// ---------------------------------------------------------------------------

const zoneView = (zone, habitatSpecies, usersByZone, spawn = []) => ({
    _id: zone._id,
    name: zone.name,
    habitat: zone.habitat,
    description: zone.description || "",
    image: zone.image || "",
    nightImage: zone.nightImage || "",
    order: zone.order || 0,
    requiredLevel: zone.requiredLevel ?? null,
    requiredBadges: zone.requiredBadges || 0,
    requiredChampion: Boolean(zone.requiredChampion),
    wildLevel: { min: zone.wildLevel?.min ?? null, max: zone.wildLevel?.max ?? null },
    trainerLevel: { min: zone.trainerLevel?.min ?? null, max: zone.trainerLevel?.max ?? null },
    species: (zone.pokemon_species || []).map((p) => p?.name ?? p),
    generations: zoneGenerations(zone),
    region: regionOfZone(zone),
    rarity: zone.rarity || {},
    timeRarity: { day: zone.timeRarity?.day || {}, night: zone.timeRarity?.night || {} },
    trainers: zone.trainers || [],
    // Lo que sale (generaciones y rareza aplicadas) con su probabilidad de día y de noche
    spawn: spawnView(spawn),
    habitatSpecies: habitatSpecies.get(zone.habitat) || [],
    gym: zone.gym ? { _id: zone.gym._id, name: zone.gym.name, maxLevel: zone.gym.maxLevel } : null,
    requirements: zoneRequirements(zone),
    players: usersByZone.get(zone.name) || 0,
});

/** Tabla para el panel: probabilidad de día y de noche, rareza de cada momento y la automática. */
const spawnView = (table) => spawnOddsByTime(table).map((e) => ({
    name: e.name, id: e.id, generation: e.generation, rarity: e.rarity, autoRarity: e.autoRarity,
    day: e.day, night: e.night, dayRarity: rarityAt(e, "day"), nightRarity: rarityAt(e, "night"), timeProfile: e.timeProfile,
}));

/** Valida { day: { nombre: rareza | 'none' }, night: {...} }. */
const timeRarityData = (value) => {
    const out = {};
    for (const time of TIMES) {
        out[time] = {};
        for (const [name, tier] of Object.entries(value?.[time] || {})) {
            if (tier !== "none" && !RARITIES[tier]) throw new HttpError(400, `Rareza no válida para ${name}`);
            out[time][name] = tier;
        }
    }
    return out;
};

/**
 * Vista previa de lo que saldría con estos datos sin guardar (el editor la pide al cambiar
 * hábitat, lista propia, generaciones o rarezas). Devuelve { now: 'day' | 'night', spawn }.
 */
export const previewSpawn = async (body = {}) => {
    const zone = {
        // El horario de cada especie depende del nombre de la zona
        name: typeof body.name === "string" ? body.name.trim() : "",
        habitat: typeof body.habitat === "string" ? body.habitat : "",
        pokemon_species: Array.isArray(body.species) ? body.species.filter((n) => typeof n === "string").map((name) => ({ name })) : [],
        generations: Array.isArray(body.generations) ? body.generations.map(Number).filter(Number.isInteger) : [1],
        rarity: body.rarity && typeof body.rarity === "object" ? Object.fromEntries(Object.entries(body.rarity).filter(([, r]) => RARITIES[r])) : {},
        timeRarity: body.timeRarity && typeof body.timeRarity === "object" ? timeRarityData(body.timeRarity) : {},
    };
    return { now: timeOfDay(), spawn: spawnView(await spawnTable(zone)) };
};

export const listZones = async () => {
    const [zones, habitats, users] = await Promise.all([
        Zone.find().populate("gym").lean(),
        Habitat.find({}, { name: 1, pokemon_species: 1 }).lean(),
        User.aggregate([{ $group: { _id: "$zone", n: { $sum: 1 } } }]),
    ]);
    const habitatSpecies = new Map(habitats.map((h) => [h.name, (h.pokemon_species || []).map((s) => s.name)]));
    const usersByZone = new Map(users.map((u) => [u._id, u.n]));
    const tables = await Promise.all(zones.map((z) => spawnTable(z)));
    return zones.sort(byZoneOrder).map((z) => zoneView(z, habitatSpecies, usersByZone, tables[zones.indexOf(z)]));
};

const zoneData = async (body, current = null) => {
    const name = text(body.name ?? current?.name, "El nombre", { required: true });
    const clash = await Zone.findOne({ name: sameName(name) });
    if (clash && String(clash._id) !== String(current?._id)) throw new HttpError(409, "Ya hay una zona con ese nombre");

    const habitat = body.habitat ?? current?.habitat ?? "";
    if (habitat && !(await Habitat.exists({ name: habitat }))) throw new HttpError(400, "Ese hábitat no existe");

    const species = body.species ?? current?.pokemon_species ?? [];
    if (!Array.isArray(species)) throw new HttpError(400, "La lista de especies no es válida");
    const names = [...new Set(species.map((s) => String(s?.name ?? s).trim().toLowerCase()).filter(Boolean))];
    if (names.length > 0) {
        const known = await PokemonTemplate.find({ name: { $in: names } }, { name: 1 }).lean();
        const missing = names.filter((n) => !known.some((k) => k.name === n));
        if (missing.length) throw new HttpError(400, `Especies que no existen: ${missing.join(", ")}`);
    }
    if (!habitat && names.length === 0) throw new HttpError(400, "Elige un hábitat o una lista de especies");

    const wild = body.wildLevel ?? current?.wildLevel ?? {};
    const min = optionalInt(wild.min, "Nivel mínimo de los salvajes", 1, 100);
    const max = optionalInt(wild.max, "Nivel máximo de los salvajes", 1, 100);
    if (min && max && min > max) throw new HttpError(400, "El nivel mínimo de los salvajes no puede ser mayor que el máximo");
    const trainerRange = body.trainerLevel ?? current?.trainerLevel ?? {};
    const trainerMin = optionalInt(trainerRange.min, "Nivel mínimo de los entrenadores", 1, 100);
    const trainerMax = optionalInt(trainerRange.max, "Nivel máximo de los entrenadores", 1, 100);
    if (trainerMin && trainerMax && trainerMin > trainerMax) throw new HttpError(400, "El nivel mínimo de los entrenadores no puede ser mayor que el máximo");

    const available = availableGenerations().map((g) => g.number);
    const generationsIn = body.generations ?? current?.generations ?? [1];
    if (!Array.isArray(generationsIn) || generationsIn.length === 0) throw new HttpError(400, "Elige al menos una generación");
    const generations = [...new Set(generationsIn.map(Number))].sort();
    if (generations.some((g) => !available.includes(g))) throw new HttpError(400, "Generación no disponible");

    const rarityIn = body.rarity ?? (current?.rarity instanceof Map ? Object.fromEntries(current.rarity) : current?.rarity) ?? {};
    const rarity = {};
    for (const [name, tier] of Object.entries(rarityIn || {})) {
        if (!RARITIES[tier]) throw new HttpError(400, `Rareza no válida para ${name}`);
        rarity[name] = tier;
    }

    const timeRarity = timeRarityData(body.timeRarity ?? current?.timeRarity ?? {});

    const trainersIn = body.trainers ?? current?.trainers ?? [];
    if (!Array.isArray(trainersIn) || trainersIn.length > 30) throw new HttpError(400, "Como mucho 30 entrenadores por zona");
    const trainerSpecies = [...new Set(trainersIn.flatMap((t) => t.species || []))];
    const knownTrainerSpecies = await PokemonTemplate.find({ name: { $in: trainerSpecies } }, { name: 1 }).lean();
    const trainers = trainersIn.map((t, i) => {
        const species = [...new Set((t.species || []).map(String))];
        if (species.length === 0) throw new HttpError(400, `Entrenador ${i + 1} de la zona: elige al menos una especie`);
        const missing = species.filter((n) => !knownTrainerSpecies.some((k) => k.name === n));
        if (missing.length) throw new HttpError(400, `Especies que no existen: ${missing.join(", ")}`);
        // Nombre: uno o varios separados por comas (sale uno al azar); vacío: uno de la lista de su título
        const title = text(t.title, "El tipo de entrenador", { max: 30 });
        const name = text(t.name, "El nombre del entrenador", { max: 200 });
        if (!title && !name) throw new HttpError(400, `Entrenador ${i + 1} de la zona: elige su tipo o ponle nombre`);
        return { title, name, species };
    });

    const imageField = (value, name) => {
        const v = text(value, name, { max: 300 });
        if (v && !/^(https?:\/\/|\/)/.test(v)) throw new HttpError(400, `${name} tiene que ser una URL (https://...) o una ruta (/imagen.png)`);
        return v;
    };
    const image = imageField(body.image ?? current?.image, "La imagen");
    const nightImage = imageField(body.nightImage ?? current?.nightImage, "La imagen de noche");

    return {
        name,
        habitat,
        description: text(body.description ?? current?.description, "La descripción", { max: 300 }),
        image,
        nightImage,
        order: int(body.order ?? current?.order ?? 0, "El orden", 0, 999),
        requiredLevel: optionalInt(body.requiredLevel !== undefined ? body.requiredLevel : current?.requiredLevel, "Nivel necesario", 1, 100),
        requiredBadges: int(body.requiredBadges ?? current?.requiredBadges ?? 0, "Medallas necesarias", 0, 50),
        requiredChampion: Boolean(body.requiredChampion ?? current?.requiredChampion ?? false),
        wildLevel: { min, max },
        trainerLevel: { min: trainerMin, max: trainerMax },
        pokemon_species: names,
        generations,
        region: regionField(body.region ?? current?.region ?? regionOfZone({ generations })),
        rarity,
        timeRarity,
        trainers,
    };
};

export const createZone = async (body) => {
    const data = await zoneData(body);
    if (body.order === undefined) {
        const last = await Zone.findOne().sort({ order: -1 }).lean();
        data.order = (last?.order || 0) + 1;
    }
    await Zone.create(data);
    return listZones();
};

export const updateZone = async (id, body) => {
    if (!isId(id)) throw new HttpError(404, "Zona no encontrada");
    const zone = await Zone.findById(id);
    if (!zone) throw new HttpError(404, "Zona no encontrada");
    const data = await zoneData(body, zone);
    const oldName = zone.name;
    zone.set(data);
    await zone.save();
    if (oldName !== data.name) {
        // La zona del usuario se guarda por nombre
        await User.updateMany({ zone: oldName }, { $set: { zone: data.name } });
        if (getSettings().startZone === oldName) {
            await updateSettings({ startZone: data.name }, { items: allItems(), zoneExists: (n) => Zone.exists({ name: n }) });
        }
    }
    return listZones();
};

/** Cambia el orden de las zonas: `ids` en el orden nuevo. */
export const reorderZones = async (ids) => {
    if (!Array.isArray(ids)) throw new HttpError(400, "Orden no válido");
    await Promise.all(ids.filter(isId).map((id, index) => Zone.updateOne({ _id: id }, { $set: { order: index + 1 } })));
    return listZones();
};

/** Borra una zona: sus jugadores pasan a la zona inicial y su gimnasio queda sin zona. */
export const deleteZone = async (id) => {
    if (!isId(id)) throw new HttpError(404, "Zona no encontrada");
    const zone = await Zone.findById(id);
    if (!zone) throw new HttpError(404, "Zona no encontrada");
    const { startZone } = getSettings();
    if (zone.name === startZone) throw new HttpError(409, "Es la zona inicial: cambia antes la zona inicial en Ajustes");
    await User.updateMany({ zone: zone.name }, { $set: { zone: startZone } });
    if (zone.gym) await Gym.updateOne({ _id: zone.gym }, { $set: { zone: null } });
    await Zone.deleteOne({ _id: zone._id });
    return listZones();
};

// ---------------------------------------------------------------------------
// Gimnasios
// ---------------------------------------------------------------------------

const gymView = (gym, zonesByGym) => ({
    _id: gym._id,
    name: gym.name,
    maxLevel: gym.maxLevel || 10,
    league: Boolean(gym.league),
    region: gym.league ? gym.region || DEFAULT_REGION : null,
    types: (gym.types || []).map((t) => t?.name ?? t).filter(Boolean),
    zone: zonesByGym.get(String(gym._id)) || null,
    leader: gym.leader || "",
    // Aspecto del líder: el elegido o el de su nombre por defecto (ver style.js)
    sprite: gym.sprite || "",
    defaultSprite: gymSprite({ leader: gym.leader }) || "",
    dialogue: { before: gym.dialogue?.before || "", after: gym.dialogue?.after || "", win: gym.dialogue?.win || "" },
    rewards: {
        levelBonus: gym.rewards?.levelBonus ?? null,
        items: (gym.rewards?.items || []).map((i) => ({ item: i.item, quantity: i.quantity || 1 })),
        pokemon: { species: gym.rewards?.pokemon?.species || "", level: gym.rewards?.pokemon?.level || 0 },
        pack: gym.rewards?.pack || "",
    },
    trainers: (gym.trainers || []).filter(Boolean).map((t) => ({
        name: t.name || "",
        pokemons: (t.pokemons || []).map((p) => ({ id: Number(p.id), name: p.name, level: p.level || 5 })),
    })),
});

export const listGyms = async () => {
    // El modelo Gym ya trae los tipos poblados (hook pre-find)
    const [gyms, zones] = await Promise.all([Gym.find().lean(), Zone.find({ gym: { $ne: null } }, { name: 1, gym: 1 }).lean()]);
    const zonesByGym = new Map(zones.map((z) => [String(z.gym), { _id: z._id, name: z.name }]));
    return gyms
        .map((g) => gymView(g, zonesByGym))
        .sort((a, b) => a.maxLevel - b.maxLevel || a.name.localeCompare(b.name));
};

/** Líder, diálogos y premios de un gimnasio (ver models/gym.js). Lo que no llega se mantiene. */
const gymStory = async (body, current) => {
    const leader = text(body.leader ?? current?.leader ?? "", "El líder");
    const dialogueIn = body.dialogue ?? current?.dialogue ?? {};
    const say = (value, name) => {
        const v = typeof value === "string" ? value.trim() : "";
        if (v.length > 200) throw new HttpError(400, `${name}: como mucho 200 caracteres`);
        return v;
    };
    const dialogue = { before: say(dialogueIn.before, "Lo que dice antes"), after: say(dialogueIn.after, "Lo que dice si pierde"), win: say(dialogueIn.win, "Lo que dice si gana") };

    const r = body.rewards ?? current?.rewards ?? {};
    const levelBonus = r.levelBonus === null || r.levelBonus === undefined || r.levelBonus === "" ? null : int(r.levelBonus, "Subida de nivel máximo", 0, 50);
    const itemsIn = Array.isArray(r.items) ? r.items : [];
    if (itemsIn.length > 10) throw new HttpError(400, "Como mucho 10 objetos de premio");
    const catalog = allItems();
    const items = itemsIn.map((i) => {
        if (!catalog[i.item]) throw new HttpError(400, `El objeto ${i.item} no existe`);
        return { item: i.item, quantity: int(i.quantity ?? 1, `Cantidad de ${catalog[i.item].name}`, 1, 99) };
    });
    let pokemon = { species: "", level: 0 };
    if (r.pokemon?.species) {
        const template = await PokemonTemplate.findOne({ name: String(r.pokemon.species).toLowerCase() }, { name: 1 }).lean();
        if (!template) throw new HttpError(400, `La especie ${r.pokemon.species} no existe`);
        pokemon = { species: template.name, level: r.pokemon.level ? int(r.pokemon.level, "Nivel del pokemon de regalo", 1, 100) : 0 };
    }
    const pack = typeof r.pack === "string" ? r.pack.trim() : "";
    if (pack && !(await findPackType(pack))) throw new HttpError(400, "Ese sobre no existe");
    const spriteIn = body.sprite ?? current?.sprite ?? "";
    const sprite = spriteIn ? String(spriteIn) : null;
    if (sprite && !APPEARANCES[sprite]) throw new HttpError(400, "Ese aspecto no existe");
    return { leader, sprite, dialogue, rewards: { levelBonus, items, pokemon, pack } };
};

const gymData = async (body, current = null) => {
    const name = text(body.name ?? current?.name, "El nombre", { required: true });
    const clash = await Gym.findOne({ name: sameName(name) });
    if (clash && String(clash._id) !== String(current?._id)) throw new HttpError(409, "Ya hay un gimnasio con ese nombre");

    const typeNames = Array.isArray(body.types) ? body.types : [];
    const types = await Type.find({ name: { $in: typeNames } }, { _id: 1 }).lean();

    const trainersIn = body.trainers ?? [];
    if (!Array.isArray(trainersIn) || trainersIn.length > 10) throw new HttpError(400, "Como mucho 10 entrenadores");
    const ids = [...new Set(trainersIn.flatMap((t) => (t.pokemons || []).map((p) => String(p.id))))];
    const templates = await PokemonTemplate.find({ id: { $in: ids } }, { id: 1, name: 1 }).lean();
    const byId = new Map(templates.map((t) => [String(t.id), t]));
    const trainers = trainersIn.map((t, i) => {
        const pokemons = t.pokemons || [];
        const label = `Entrenador ${i + 1}`;
        if (pokemons.length === 0 || pokemons.length > MAX_TEAM) throw new HttpError(400, `${label}: entre 1 y ${MAX_TEAM} pokemon`);
        return {
            name: text(t.name, `${label}: el nombre`) || label,
            pokemons: pokemons.map((p) => {
                const template = byId.get(String(p.id));
                if (!template) throw new HttpError(400, `${label}: la especie ${p.id} no existe`);
                return { id: String(template.id), name: template.name, level: int(p.level, `${label}: nivel de ${template.name}`, 1, 100) };
            }),
        };
    });

    const league = Boolean(body.league ?? current?.league);
    // Una Liga por región
    const region = league ? regionField(body.region ?? current?.region ?? DEFAULT_REGION) : undefined;
    if (league) {
        const others = await Gym.find({ league: true, _id: { $ne: current?._id } }, { name: 1, region: 1 }).lean();
        const other = others.find((g) => (g.region || DEFAULT_REGION) === region);
        if (other) throw new HttpError(409, `La Liga de esa región ya es ${other.name}`);
    }
    return {
        name,
        league,
        ...(league ? { region } : {}),
        ...(await gymStory(body, current)),
        maxLevel: int(body.maxLevel ?? current?.maxLevel ?? 10, "Nivel del gimnasio", 1, 100),
        types: types.map((t) => t._id),
        trainers,
    };
};

const hasZone = (zoneId) => zoneId !== undefined && zoneId !== null && zoneId !== "";

/** Comprueba que la zona existe y no tiene otro gimnasio (antes de guardar nada). */
const zoneForGym = async (zoneId, gymId = null) => {
    if (!hasZone(zoneId)) return null;
    const zone = isId(zoneId) ? await Zone.findById(zoneId) : null;
    if (!zone) throw new HttpError(400, "Esa zona no existe");
    if (zone.gym && String(zone.gym) !== String(gymId)) {
        const other = await Gym.findById(zone.gym, { name: 1 }).lean();
        if (other) throw new HttpError(409, `${zone.name} ya tiene el gimnasio ${other.name}`);
    }
    return zone;
};

/** Une un gimnasio a una zona (una zona tiene como mucho un gimnasio). `zoneId` null lo deja sin zona. */
const linkGymToZone = async (gym, zoneId) => {
    if (hasZone(zoneId)) {
        const zone = await zoneForGym(zoneId, gym._id);
        await Zone.updateMany({ gym: gym._id, _id: { $ne: zone._id } }, { $unset: { gym: 1 } });
        zone.gym = gym._id;
        await zone.save();
        gym.zone = zone._id;
    } else {
        await Zone.updateMany({ gym: gym._id }, { $unset: { gym: 1 } });
        gym.zone = null;
    }
    await gym.save();
};

export const createGym = async (body) => {
    const data = await gymData(body);
    const zone = data.league ? null : body.zone; // la Liga no está en ninguna zona
    await zoneForGym(zone);
    const gym = new Gym(data);
    await gym.save();
    await linkGymToZone(gym, zone);
    return listGyms();
};

export const updateGym = async (id, body) => {
    if (!isId(id)) throw new HttpError(404, "Gimnasio no encontrado");
    const gym = await Gym.findById(id);
    if (!gym) throw new HttpError(404, "Gimnasio no encontrado");
    const data = await gymData(body, gym);
    const zone = data.league ? null : body.zone;
    if (zone !== undefined) await zoneForGym(zone, gym._id);
    gym.set(data);
    await gym.save();
    if (zone !== undefined) await linkGymToZone(gym, zone);
    return listGyms();
};

export const deleteGym = async (id) => {
    if (!isId(id)) throw new HttpError(404, "Gimnasio no encontrado");
    const active = await Battle.exists({ gym: id, status: "active" });
    if (active) throw new HttpError(409, "Hay un combate en curso en este gimnasio");
    await Zone.updateMany({ gym: id }, { $unset: { gym: 1 } });
    await Gym.deleteOne({ _id: id });
    return listGyms();
};

// ---------------------------------------------------------------------------
// Eventos programados
// ---------------------------------------------------------------------------

// Primero los de una vez (los más nuevos arriba); luego los semanales y las temporadas
const KIND_ORDER = { once: 0, weekly: 1, yearly: 2 };
export const listEvents = async () => (await GameEvent.find().sort({ start: -1 }).lean())
    .sort((a, b) => (KIND_ORDER[a.recurrence?.kind || "once"] - KIND_ORDER[b.recurrence?.kind || "once"])
        || ((a.recurrence?.days?.[0] ?? 9) - (b.recurrence?.days?.[0] ?? 9)) || String(a.recurrence?.from || "").localeCompare(String(b.recurrence?.from || "")));

const EVENT_TYPES = ["normal", "fire", "water", "grass", "electric", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel"];
const MMDD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const recurrenceData = (body) => {
    const kind = body.recurrence?.kind || "once";
    if (kind === "once") return { kind, days: [], from: null, to: null };
    if (kind === "weekly") {
        const days = [...new Set((body.recurrence.days || []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
        if (!days.length) throw new HttpError(400, "Elige al menos un día de la semana");
        return { kind, days, from: null, to: null };
    }
    if (kind === "yearly") {
        const { from, to } = body.recurrence;
        if (!MMDD.test(from || "") || !MMDD.test(to || "")) throw new HttpError(400, "Fechas de la temporada no válidas (MM-DD)");
        return { kind, days: [], from, to };
    }
    throw new HttpError(400, "Repetición no válida");
};

const eventData = async (body) => {
    const recurrence = recurrenceData(body);
    // Los recurrentes valen siempre salvo que se limiten con fechas
    const start = new Date(body.start || (recurrence.kind === "once" ? NaN : "2020-01-01T00:00:00Z"));
    const end = new Date(body.end || (recurrence.kind === "once" ? NaN : "2100-01-01T00:00:00Z"));
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new HttpError(400, "Fechas no válidas");
    if (end <= start) throw new HttpError(400, "El evento tiene que terminar después de empezar");
    const multiplier = (value, name) => {
        const n = Number(value ?? 1);
        if (!Number.isFinite(n) || n < 0.1 || n > 20) throw new HttpError(400, `Multiplicador de ${name}: entre 0,1 y 20`);
        return n;
    };
    const species = [...new Set((body.species || []).map(String))];
    if (species.length) {
        const known = await PokemonTemplate.find({ name: { $in: species } }, { name: 1 }).lean();
        const missing = species.filter((n) => !known.some((k) => k.name === n));
        if (missing.length) throw new HttpError(400, `Especies que no existen: ${missing.join(", ")}`);
    }
    const zones = [...new Set((body.zones || []).map(String))];
    for (const zone of zones) if (!(await Zone.exists({ name: zone }))) throw new HttpError(400, `La zona ${zone} no existe`);
    // Productos estrella del evento: cualquier objeto (aunque no se venda normalmente), con su precio
    if (body.shopItems !== undefined && !Array.isArray(body.shopItems)) throw new HttpError(400, "Productos de la tienda no válidos");
    const shopItems = (body.shopItems || []).map((entry) => {
        const item = allItems()[entry?.item];
        if (!item) throw new HttpError(400, `El objeto ${entry?.item} no existe`);
        const price = Number(entry.price);
        if (!Number.isInteger(price) || price < 1 || price > 999999) throw new HttpError(400, `Precio de ${item.name}: entre 1 y 999999`);
        const limit = Number(entry.limit ?? 1);
        if (!Number.isInteger(limit) || limit < 0 || limit > MAX_ITEM_STACK) throw new HttpError(400, `Límite de ${item.name}: entre 0 (sin límite) y ${MAX_ITEM_STACK}`);
        return { item: entry.item, price, limit };
    });
    if (new Set(shopItems.map((e) => e.item)).size !== shopItems.length) throw new HttpError(400, "Hay un objeto repetido en la tienda del evento");
    const types = [...new Set((body.types || []).map(String))];
    const unknown = types.filter((t) => !EVENT_TYPES.includes(t));
    if (unknown.length) throw new HttpError(400, `Tipos que no existen: ${unknown.join(", ")}`);
    return {
        recurrence, types,
        enabled: body.enabled !== false,
        typeBoost: multiplier(body.typeBoost ?? 2, "aparición por tipo"),
        rotateTypes: (() => {
            const n = Number(body.rotateTypes ?? 0);
            if (!Number.isInteger(n) || n < 0 || n > 17) throw new HttpError(400, "Tipos por día: entre 0 (todos) y 17");
            return n;
        })(),
        name: text(body.name, "El nombre", { required: true }),
        description: text(body.description, "La descripción", { max: 300 }),
        start, end, species, zones, shopItems,
        speciesBoost: multiplier(body.speciesBoost ?? 3, "aparición"),
        multipliers: {
            xp: multiplier(body.multipliers?.xp, "experiencia"),
            money: multiplier(body.multipliers?.money, "dinero"),
            capture: multiplier(body.multipliers?.capture, "captura"),
            shiny: multiplier(body.multipliers?.shiny, "shiny"),
        },
    };
};

export const createEvent = async (body) => {
    await GameEvent.create(await eventData(body));
    clearEventCache();
    return listEvents();
};

export const updateEvent = async (id, body) => {
    if (!isId(id)) throw new HttpError(404, "Evento no encontrado");
    const updated = await GameEvent.findByIdAndUpdate(id, await eventData(body));
    if (!updated) throw new HttpError(404, "Evento no encontrado");
    clearEventCache();
    return listEvents();
};

export const deleteEvent = async (id) => {
    if (!isId(id)) throw new HttpError(404, "Evento no encontrado");
    await GameEvent.deleteOne({ _id: id });
    clearEventCache();
    return listEvents();
};

// ---------------------------------------------------------------------------
// Mantenimiento
// ---------------------------------------------------------------------------

/** Pokemon sin dueño que no están en ningún combate activo (rivales que se quedaron sin borrar). */
const orphanFilter = async () => {
    const active = await Battle.find({ status: "active" }, { enemyTeam: 1 }).lean();
    return { owner: null, _id: { $nin: active.flatMap((b) => b.enemyTeam || []) } };
};

async function countOrphans() {
    return Pokemon.countDocuments(await orphanFilter());
}

export const getMaintenance = async () => ({
    orphans: await countOrphans(),
    expiredBattles: await Battle.countDocuments({ status: "active", expiresAt: { $lt: new Date() } }),
    finishedBattles: await Battle.countDocuments({ status: { $ne: "active" } }),
});

/** Cierra los combates caducados y borra los pokemon rivales que se quedaron sin borrar. */
export const runCleanup = async () => {
    const expired = await Battle.find({ status: "active", expiresAt: { $lt: new Date() } });
    for (const battle of expired) {
        battle.status = "abandoned";
        await battle.save();
    }
    const { deletedCount } = await Pokemon.deleteMany(await orphanFilter());
    await User.updateMany({ "enemies.0": { $exists: true } }, { $set: { enemies: [] } });
    return { closedBattles: expired.length, deletedPokemons: deletedCount, ...(await getMaintenance()) };
};

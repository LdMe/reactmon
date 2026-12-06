/**
 * Pokédex: dónde ha visto el jugador cada especie.
 *
 * user.seenAt = { [nº de especie]: { [zona]: ['day' | 'night'] } }
 * Se apunta al empezar un combate salvaje en la zona (no los de entrenadores, sobres, intercambios ni
 * huevos, que no dicen nada de dónde vive). Solo se enseñan las zonas donde lo ha visto.
 */
import Zone from './models/templates/zone.js';
import User from './models/user.js';
import { spawnTable, rarityAt, TIMES } from './spawns.js';
import { timeOfDay } from './config/pokemon.js';

/**
 * Apunta especies como vistas y capturadas en el documento del usuario (no guarda). Para las evoluciones:
 * la nueva especie también es tuya.
 */
export const registerCaught = (user, ids) => {
    const fresh = (ids || []).map(Number).filter((id) => id > 0);
    if (fresh.length === 0) return;
    const add = (list) => [...new Set([...(list || []).map(Number), ...fresh])];
    if (fresh.some((id) => !(user.capturedPokemons || []).map(Number).includes(id))) user.capturedPokemons = add(user.capturedPokemons);
    if (fresh.some((id) => !(user.seenPokemons || []).map(Number).includes(id))) user.seenPokemons = add(user.seenPokemons);
};

/**
 * Las especies de los pokemon que tiene alguien están en su Pokédex como vistas y capturadas.
 * Arregla las que faltaran (p. ej. evoluciones de antes de que se apuntaran). Guarda directamente.
 */
export const syncOwnedSpecies = async (user, pokemons) => {
    const ids = [...new Set(pokemons.map((p) => Number(p.id)).filter((id) => id > 0))];
    const captured = new Set((user.capturedPokemons || []).map(Number));
    const seen = new Set((user.seenPokemons || []).map(Number));
    if (ids.every((id) => captured.has(id) && seen.has(id))) return;
    await User.updateOne({ _id: user._id }, { $addToSet: { capturedPokemons: { $each: ids }, seenPokemons: { $each: ids } } });
};

/** Apunta que `pokemon` se ha visto en `zone` ahora (no guarda: lo hace quien llama). */
export const markSeenAt = (user, pokemon, zone, now = new Date(), forcedTime = null) => {
    if (!pokemon?.id || !zone) return;
    const id = String(Number(pokemon.id));
    const time = forcedTime || timeOfDay(now);
    const seenAt = { ...(user.seenAt || {}) };
    const zones = { ...(seenAt[id] || {}) };
    const times = zones[zone] || [];
    if (times.includes(time)) return;
    zones[zone] = [...times, time].sort();
    seenAt[id] = zones;
    // Objeto nuevo: Mongoose detecta el cambio en un campo Mixed
    user.seenAt = seenAt;
};

/**
 * Zonas donde el jugador ha visto la especie: [{ zone, order, seen: ['day', ...], available, times }].
 * `available`: si sigue saliendo ahí sin contar eventos (el panel puede haberla quitado, o salió por un evento);
 * `times`: en qué momentos del día sale ahora.
 */
export const seenLocations = async (user, speciesId) => {
    const zones = user.seenAt?.[String(Number(speciesId))] || {};
    const names = Object.keys(zones);
    if (names.length === 0) return [];
    const docs = await Zone.find({ name: { $in: names } }).lean();
    const byName = new Map(docs.map((z) => [z.name, z]));
    const result = await Promise.all(names.map(async (name) => {
        const zone = byName.get(name);
        const entry = zone ? (await spawnTable(zone)).find((e) => e.id === Number(speciesId)) : null;
        const times = entry ? TIMES.filter((t) => rarityAt(entry, t) !== 'none') : [];
        return { zone: name, order: zone?.order ?? 999, seen: zones[name], available: times.length > 0, times };
    }));
    return result.sort((a, b) => a.order - b.order || a.zone.localeCompare(b.zone));
};

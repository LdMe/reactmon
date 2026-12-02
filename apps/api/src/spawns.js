/**
 * Qué pokemon salvajes salen en cada zona y con qué probabilidad.
 *
 * - Especies: la lista propia de la zona o, si no tiene, las de su hábitat.
 * - Solo las de las generaciones de la zona (las zonas antiguas, solo la 1ª) y hasta MAX_POKEMON.
 * - Cada especie tiene una rareza con un peso: la elegida en la zona para el día o la noche (o "no sale"),
 *   la elegida para los dos, o la automática (por su ratio de captura).
 * - Con rareza automática, de noche salen más fantasma y siniestro y de día más bicho (TIME_BOOSTS).
 *   Si se elige la rareza a mano, vale tal cual.
 * - Los eventos activos pueden añadir especies o multiplicar su peso (ver events.js).
 */
import Zone, { zoneGenerations } from "./models/templates/zone.js";
import Habitat from "./models/templates/habitat.js";
import PokemonTemplate from "./models/templates/pokemon.js";
import SpeciesTemplate from "./models/templates/species.js";
import { MAX_POKEMON, RARITIES, TIME_BOOSTS, defaultRarity, generationOf, timeOfDay } from "./config/pokemon.js";

export { timeOfDay };

const plain = (map) => (map instanceof Map ? Object.fromEntries(map) : map || {});
const rarityOverrides = (zone) => plain(zone?.rarity);
export const TIMES = ['day', 'night'];
/** Rareza elegida a mano para cada momento del día: { day: { nombre: rareza | 'none' }, night: {...} }. */
const timeOverrides = (zone) => Object.fromEntries(TIMES.map((t) => [t, plain(zone?.timeRarity?.[t])]));

/** Nombres de las especies de una zona antes de filtrar (lista propia o hábitat). */
export const zoneSpeciesNames = async (zone) => {
    const own = (zone?.pokemon_species || []).map((p) => p?.name ?? p).filter(Boolean);
    if (own.length > 0) return own;
    if (!zone?.habitat) return [];
    const habitat = await Habitat.findOne({ name: zone.habitat }, { pokemon_species: 1 }).lean();
    return (habitat?.pokemon_species || []).map((p) => p.name);
};

/**
 * Tabla de aparición de una zona: [{ name, id, types, generation, rarity, sprite }].
 * `extraNames`: especies que añade un evento aunque no sean de la zona.
 */
export const spawnTable = async (zoneOrName, { extraNames = [], ignoreGenerations = false } = {}) => {
    const zone = typeof zoneOrName === "string" ? await Zone.findOne({ name: zoneOrName }).lean() : zoneOrName;
    if (!zone) return [];
    const names = [...new Set([...(await zoneSpeciesNames(zone)), ...extraNames])];
    if (names.length === 0) return [];
    const templates = await PokemonTemplate.find({ name: { $in: names } }, { id: 1, name: 1, types: 1, sprites: 1 }).lean();
    const ids = templates.map((t) => Number(t.id));
    const species = await SpeciesTemplate.find({ id: { $in: ids } }, { id: 1, capture_rate: 1, is_legendary: 1, is_mythical: 1 }).lean();
    const speciesById = new Map(species.map((s) => [Number(s.id), s]));
    const overrides = rarityOverrides(zone);
    const byTime = timeOverrides(zone);
    const generations = zoneGenerations(zone);
    const extras = new Set(extraNames);

    return templates
        .map((t) => {
            const id = Number(t.id);
            return {
                name: t.name,
                id,
                types: (t.types || []).map((type) => type?.name ?? type),
                generation: generationOf(id),
                rarity: overrides[t.name] || defaultRarity(speciesById.get(id)),
                autoRarity: defaultRarity(speciesById.get(id)),
                // Elegida a mano para cada momento (o null = automática); 'none' = no sale
                byTime: Object.fromEntries(TIMES.map((time) => [time, byTime[time][t.name] || overrides[t.name] || null])),
                sprite: t.sprites?.front_default || null,
                event: extras.has(t.name),
            };
        })
        .filter((e) => e.id <= MAX_POKEMON && (ignoreGenerations || e.event || generations.includes(e.generation)))
        .sort((a, b) => a.id - b.id);
};

/** Peso de una entrada de la tabla según su rareza, la hora y los multiplicadores de eventos. */
/** Rastro (explorar): las especies menos comunes salen bastante más (los legendarios no). */
const TRAIL_BOOST = { common: 1, uncommon: 2, rare: 4, 'very-rare': 6, legendary: 1 };

export const spawnWeight = (entry, { now = new Date(), time: forcedTime = null, boosts = {}, trail = false } = {}) => {
    const time = forcedTime || timeOfDay(now);
    const chosen = entry.byTime?.[time] ?? null;
    if (chosen === 'none') return 0;
    const tier = chosen || entry.rarity;
    const base = RARITIES[tier]?.weight ?? RARITIES.common.weight;
    // El ajuste por tipo (más fantasma de noche...) solo con la rareza automática
    const byType = chosen ? 1 : entry.types.reduce((w, type) => w * (TIME_BOOSTS[time]?.[type] ?? 1), 1);
    return base * byType * (boosts[entry.name] ?? 1) * (trail ? TRAIL_BOOST[tier] ?? 1 : 1);
};

/** Rareza con la que sale ahora (o a la hora `time`): la elegida, 'none' o la automática. */
export const rarityAt = (entry, time) => entry.byTime?.[time] || entry.rarity;

/** Elige una especie de la tabla al azar según los pesos. */
export const pickSpawn = (table, { random = Math.random, ...options } = {}) => {
    if (table.length === 0) return null;
    const weights = table.map((entry) => spawnWeight(entry, options));
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) return null; // a esta hora no sale ninguno
    let roll = random() * total;
    for (let i = 0; i < table.length; i++) {
        roll -= weights[i];
        if (roll < 0 && weights[i] > 0) return table[i];
    }
    return table.findLast((entry, i) => weights[i] > 0) || null;
};

/** Probabilidad de cada especie de la tabla ahora mismo (o a la hora `time`: 'day' | 'night'). */
export const spawnOdds = (table, options = {}) => {
    const weights = table.map((entry) => spawnWeight(entry, options));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    return table.map((entry, i) => ({ ...entry, chance: weights[i] / total }));
};

/** Probabilidades de día y de noche, y cuál toca ahora (para el panel): [{ ...entry, day, night }]. */
export const spawnOddsByTime = (table, options = {}) => {
    const day = spawnOdds(table, { ...options, time: 'day' });
    const night = spawnOdds(table, { ...options, time: 'night' });
    return table.map((entry, i) => ({ ...entry, day: day[i].chance, night: night[i].chance }));
};

/**
 * Qué pokemon salvajes salen en cada zona y con qué probabilidad.
 *
 * - Especies: la lista propia de la zona o, si no tiene, las de su hábitat.
 * - Solo las de las generaciones de la zona (las zonas antiguas, solo la 1ª) y hasta MAX_POKEMON.
 * - Cada especie tiene una rareza con un peso: la elegida en la zona para el día o la noche (o "no sale"),
 *   la elegida para los dos, o la automática (por su ratio de captura).
 * - Con rareza automática, cada especie tiene en cada zona un horario (ver timeProfiles): solo de día,
 *   solo de noche, más de día, más de noche o igual. Sale de un sorteo fijo por zona y especie que se
 *   inclina según la especie (las nocturnas, de noche...), así cada zona cambia bastante con la hora.
 *   Si se elige la rareza a mano para un momento, vale tal cual.
 * - Los iniciales de las regiones (y sus evoluciones) no salen salvajes.
 * - Los eventos activos pueden añadir especies o multiplicar su peso (ver events.js).
 */
import Zone, { zoneGenerations } from "./models/templates/zone.js";
import Habitat from "./models/templates/habitat.js";
import PokemonTemplate from "./models/templates/pokemon.js";
import SpeciesTemplate from "./models/templates/species.js";
import { MAX_POKEMON, RARITIES, defaultRarity, generationOf, timeOfDay } from "./config/pokemon.js";
import { STARTER_LINE_IDS } from "../content/regions.js";

export { timeOfDay };

const plain = (map) => (map instanceof Map ? Object.fromEntries(map) : map || {});
const rarityOverrides = (zone) => plain(zone?.rarity);
export const TIMES = ['day', 'night'];
/** Rareza elegida a mano para cada momento del día: { day: { nombre: rareza | 'none' }, night: {...} }. */
const timeOverrides = (zone) => Object.fromEntries(TIMES.map((t) => [t, plain(zone?.timeRarity?.[t])]));

// ---------------------------------------------------------------------------
// Horario de cada especie en cada zona
// ---------------------------------------------------------------------------

/** Horarios: lo que se multiplica su peso de día y de noche (0 = a esa hora no sale). */
export const TIME_PROFILES = {
    day: { label: "Solo de día", day: 1.4, night: 0 },
    night: { label: "Solo de noche", day: 0, night: 1.4 },
    "more-day": { label: "Más de día", day: 2.5, night: 0.3 },
    "more-night": { label: "Más de noche", day: 0.3, night: 2.5 },
    both: { label: "Día y noche", day: 1, night: 1 },
};

/** Especies que, por naturaleza, tiran a la noche o al día (en cualquier zona). */
const NOCTURNAL = new Set([
    "zubat", "golbat", "crobat", "oddish", "gloom", "vileplume", "venonat", "venomoth", "gastly", "haunter", "gengar",
    "clefairy", "clefable", "drowzee", "hypno", "hoothoot", "noctowl", "spinarak", "ariados", "chinchou", "lanturn",
    "umbreon", "murkrow", "misdreavus", "sneasel", "houndour", "houndoom", "poochyena", "mightyena", "sableye",
    "volbeat", "illumise", "lunatone", "shuppet", "banette", "duskull", "dusclops", "absol",
]);
const DIURNAL = new Set([
    "caterpie", "metapod", "butterfree", "weedle", "kakuna", "beedrill", "pidgey", "pidgeotto", "pidgeot", "spearow",
    "fearow", "bellsprout", "weepinbell", "victreebel", "ponyta", "rapidash", "doduo", "dodrio", "exeggcute", "tangela",
    "tauros", "ledyba", "ledian", "hoppip", "skiploom", "jumpluff", "sunkern", "sunflora", "yanma", "miltank",
    "wurmple", "silcoon", "beautifly", "taillow", "swellow", "wingull", "pelipper", "surskit", "masquerain",
    "swablu", "altaria", "solrock", "espeon",
]);
/** Si no está en las listas, se inclina un poco según sus tipos (+ día, − noche). */
const TYPE_LEAN = { ghost: -0.7, dark: -0.7, poison: -0.2, psychic: -0.2, fairy: -0.2, bug: 0.4, grass: 0.35, fire: 0.3, normal: 0.15, flying: 0.15 };

const leanOf = (entry) => {
    if (NOCTURNAL.has(entry.name)) return -1;
    if (DIURNAL.has(entry.name)) return 1;
    const sum = entry.types.reduce((s, type) => s + (TYPE_LEAN[type] ?? 0), 0);
    return Math.max(-0.7, Math.min(0.7, sum));
};

/** Número fijo en [0, 1) para la pareja zona-especie (siempre el mismo: el horario no cambia solo). */
const hash01 = (text) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967296;
};

const rollProfile = (lean, roll) => {
    const up = Math.max(lean, 0);
    const down = Math.max(-lean, 0);
    const odds = [
        ["day", 0.10 + 0.25 * up - 0.10 * down],
        ["night", 0.10 + 0.25 * down - 0.10 * up],
        ["more-day", 0.18 + 0.27 * up - 0.15 * down],
        ["more-night", 0.18 + 0.27 * down - 0.15 * up],
    ];
    for (const [profile, p] of odds) {
        if (roll < p) return profile;
        roll -= p;
    }
    return "both";
};

/**
 * Horario de cada especie de la tabla en la zona. En cada zona con al menos 5 especies hay alguna que
 * sale solo de día y otra solo de noche, y a cualquier hora sale al menos la mitad de las especies.
 * Legendarios y especies de eventos: día y noche.
 */
export const timeProfiles = (zoneName, entries) => {
    const profiles = new Map();
    const normal = entries.filter((e) => e.rarity !== "legendary" && !e.event);
    const scored = normal.map((e) => ({ e, lean: leanOf(e), roll: hash01(`${zoneName}|${e.name}`) }));
    for (const s of scored) profiles.set(s.e.name, rollProfile(s.lean, s.roll));

    if (normal.length >= 5) {
        for (const [only, more, sign] of [["day", "more-day", 1], ["night", "more-night", -1]]) {
            if (scored.some((s) => profiles.get(s.e.name) === only)) continue;
            // La que más tira a esa hora pasa a salir solo entonces
            const pick = [...scored].sort((a, b) =>
                (profiles.get(b.e.name) === more) - (profiles.get(a.e.name) === more) || sign * (b.lean - a.lean) || a.roll - b.roll)[0];
            profiles.set(pick.e.name, only);
        }
    }
    const minimum = Math.min(normal.length, Math.max(2, Math.ceil(normal.length / 2)));
    for (const [time, other] of [["day", "night"], ["night", "day"]]) {
        const exclusive = scored.filter((s) => profiles.get(s.e.name) === other).sort((a, b) => a.roll - b.roll);
        let available = normal.length - exclusive.length;
        // Si a una hora salen muy pocas, las que eran solo de la otra pasan a "más de" la otra
        while (available < minimum && exclusive.length > 0) {
            profiles.set(exclusive.pop().e.name, `more-${other}`);
            available++;
        }
    }
    return profiles;
};

const profileFactor = (entry, time) => TIME_PROFILES[entry.timeProfile]?.[time] ?? 1;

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
export const spawnTable = async (zoneOrName, { extraNames = [], ignoreGenerations = false, includeStarters = false } = {}) => {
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

    const table = templates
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
        // Los iniciales no salen salvajes (el mercado sí los puede ofrecer: includeStarters)
        .filter((e) => includeStarters || !STARTER_LINE_IDS.has(e.id))
        .sort((a, b) => a.id - b.id);
    const profiles = timeProfiles(zone.name || "", table);
    for (const entry of table) entry.timeProfile = profiles.get(entry.name) || "both";
    return table;
};

/** Peso de una entrada de la tabla según su rareza, la hora y los multiplicadores de eventos. */
/** Rumor del Diario (ver journal.js): lo que se multiplica la probabilidad de su especie en su zona. */
export const RUMOR_BOOST = 4;

/** Rastro (explorar): las especies menos comunes salen bastante más (los legendarios no). */
const TRAIL_BOOST = { common: 1, uncommon: 2, rare: 4, 'very-rare': 6, legendary: 1 };

export const spawnWeight = (entry, { now = new Date(), time: forcedTime = null, boosts = {}, trail = false } = {}) => {
    const time = forcedTime || timeOfDay(now);
    const chosen = entry.byTime?.[time] ?? null;
    if (chosen === 'none') return 0;
    const tier = chosen || entry.rarity;
    const base = RARITIES[tier]?.weight ?? RARITIES.common.weight;
    // El horario de la especie en la zona solo con la rareza automática
    const byTime = chosen ? 1 : profileFactor(entry, time);
    return base * byTime * (boosts[entry.name] ?? 1) * (trail ? TRAIL_BOOST[tier] ?? 1 : 1);
};

/** Rareza con la que sale ahora (o a la hora `time`): la elegida, 'none' o la automática. */
export const rarityAt = (entry, time) => entry.byTime?.[time] || (profileFactor(entry, time) === 0 ? 'none' : entry.rarity);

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

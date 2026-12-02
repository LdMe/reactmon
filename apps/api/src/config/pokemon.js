import dotenv from "dotenv";

dotenv.config();

/**
 * Especies del juego: de la #1 hasta MAX_POKEMON (386 = tres primeras generaciones).
 * Se descargan con `npm run seed`.
 */
export const MAX_POKEMON = parseInt(process.env.MAX_POKEMON || 386, 10);

/** Última especie de cada generación. */
export const GENERATIONS = [
    { number: 1, last: 151, label: "1ª (Kanto)" },
    { number: 2, last: 251, label: "2ª (Johto)" },
    { number: 3, last: 386, label: "3ª (Hoenn)" },
    { number: 4, last: 493, label: "4ª (Sinnoh)" },
];

export const generationOf = (id) => GENERATIONS.find((g) => Number(id) <= g.last)?.number ?? GENERATIONS.length + 1;

/** Generaciones disponibles según MAX_POKEMON. */
export const availableGenerations = () =>
    GENERATIONS.filter((g, i) => (i === 0 ? 1 : GENERATIONS[i - 1].last + 1) <= MAX_POKEMON);

/** Objetos de evolución que existen en el juego (ver items.js). Los demás métodos se ignoran. */
export const EVOLUTION_ITEMS = [
    "fire-stone", "water-stone", "thunder-stone", "leaf-stone", "moon-stone", "sun-stone",
    "kings-rock", "metal-coat", "dragon-scale", "up-grade", "deep-sea-tooth", "deep-sea-scale", "prism-scale",
];

// ---------------------------------------------------------------------------
// Rareza: lo difícil que es que aparezca un pokemon salvaje
// ---------------------------------------------------------------------------

/** De más a menos frecuente. `weight` es el peso relativo en el sorteo de cada zona. */
export const RARITIES = {
    common: { label: "Común", weight: 12 },
    uncommon: { label: "Poco común", weight: 6 },
    rare: { label: "Raro", weight: 2 },
    "very-rare": { label: "Muy raro", weight: 0.6 },
    legendary: { label: "Legendario", weight: 0.15 },
};

/**
 * Rareza por defecto a partir de la especie de PokeAPI: legendarios y míticos aparte,
 * y el resto según su ratio de captura (cuanto más difícil de capturar, más raro).
 */
export const defaultRarity = (species) => {
    if (!species) return "common";
    if (species.is_legendary || species.is_mythical) return "legendary";
    const rate = species.capture_rate ?? 255;
    if (rate >= 150) return "common";
    if (rate >= 75) return "uncommon";
    if (rate >= 30) return "rare";
    return "very-rare";
};

// ---------------------------------------------------------------------------
// Día y noche (hora del servidor en la zona horaria del juego)
// ---------------------------------------------------------------------------

export const TIME_ZONE = process.env.GAME_TZ || "Europe/Madrid";
/** Horas de la noche: de NIGHT_START a NIGHT_END (sin incluir). */
export const NIGHT_START = 21;
export const NIGHT_END = 7;

export const currentHour = (date = new Date()) =>
    Number(new Intl.DateTimeFormat("es-ES", { hour: "numeric", hourCycle: "h23", timeZone: TIME_ZONE }).format(date));

/** "day" de 7:00 a 20:59, "night" el resto. */
export const timeOfDay = (date = new Date()) => {
    const hour = currentHour(date);
    return hour >= NIGHT_END && hour < NIGHT_START ? "day" : "night";
};

/** De noche salen más los fantasma y siniestro; de día, los bicho. */
export const TIME_BOOSTS = {
    night: { ghost: 3, dark: 3, bug: 0.5 },
    day: { bug: 1.5, ghost: 0.5, dark: 0.5 },
};

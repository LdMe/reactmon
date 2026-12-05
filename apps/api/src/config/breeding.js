/**
 * Cría: sexo y herencia de stats. Sin dependencias (lo usan pokemonController, breeding.js y los tests).
 *
 * Herencia, por cada stat del hijo:
 *   1. el multiplicador de un padre, el del otro o la media (un tercio cada uno);
 *   2. más un ruido de ±NOISE;
 *   3. con MUTATION_CHANCE, una mutación de ±MUTATION;
 *   4. dentro de [MIN_MULTIPLIER, MAX_MULTIPLIER].
 * Movimientos (como en Oro y Plata), hasta 4, en lugar de los que tendría al nacer:
 *   - los movimientos huevo de la cría que sepa el padre;
 *   - los que saben los dos padres y la cría aprende subiendo de nivel.
 * Objetos (equipados a un padre, se gastan al salir el huevo):
 *   Lazo destino  las 2 mejores stats de ese padre pasan tal cual
 *   Piedra eterna el azar solo suma: sin ruido ni mutaciones negativas
 */
export const NOISE = 0.03;
export const MUTATION_CHANCE = 0.05;
export const MUTATION = 0.1;
export const MIN_MULTIPLIER = 0.75;
// Por encima de lo que sale al azar al capturar (1,25): solo se llega criando
export const MAX_MULTIPLIER = 1.3;
export const KNOT_ITEM = 'destiny-knot';
export const SMOOTH_ITEM = 'everstone';
export const BREEDING_ITEMS = [KNOT_ITEM, SMOOTH_ITEM];

/** Sexo según el gender_rate de PokeAPI: -1 = sin sexo; si no, octavos de probabilidad de hembra. */
export const genderFor = (genderRate, random = Math.random) => {
    const rate = Number(genderRate);
    if (!Number.isFinite(rate) || rate < 0) return null;
    return random() * 8 < rate ? 'female' : 'male';
};

const multiplierAt = (pokemon, i) => {
    const m = Number(pokemon?.stats?.[i]?.multiplier);
    return Number.isFinite(m) && m > 0 ? m : 1;
};
const round = (n) => Math.round(n * 1000) / 1000;
const clamp = (n) => Math.min(MAX_MULTIPLIER, Math.max(MIN_MULTIPLIER, n));

/** Índices de las `n` mejores stats de un pokemon. */
const bestStats = (pokemon, n = 2) => [0, 1, 2, 3, 4, 5]
    .sort((a, b) => multiplierAt(pokemon, b) - multiplierAt(pokemon, a))
    .slice(0, n);

/**
 * Multiplicadores del hijo (6 números). `knot`: el padre (a o b) cuyas 2 mejores stats pasan tal cual;
 * `smooth`: sin azar negativo.
 */
export const inheritStats = (a, b, { random = Math.random, knot = null, smooth = false } = {}) => {
    const fixed = knot ? new Map(bestStats(knot).map((i) => [i, multiplierAt(knot, i)])) : new Map();
    return [0, 1, 2, 3, 4, 5].map((i) => {
        if (fixed.has(i)) return round(fixed.get(i));
        const roll = random();
        const pa = multiplierAt(a, i);
        const pb = multiplierAt(b, i);
        const base = roll < 1 / 3 ? pa : roll < 2 / 3 ? pb : (pa + pb) / 2;
        let change = (random() * 2 - 1) * NOISE;
        if (random() < MUTATION_CHANCE) change += (random() < 0.5 ? -1 : 1) * MUTATION;
        if (smooth) change = Math.max(0, change);
        return round(clamp(base + change));
    });
};

/** Métodos con los que aprende un movimiento (plantillas nuevas: `methods`; las antiguas, solo `method`). */
const methodsOf = (entry) => (Array.isArray(entry?.methods) && entry.methods.length ? entry.methods : [entry?.method].filter(Boolean));

/**
 * Movimientos que hereda la cría. `babyMoves`: movimientos de la plantilla de su especie
 * ([{ name, method, methods }]); `father` y `mother`: nombres de los movimientos que saben (father puede ser null).
 */
export const inheritedMoves = (babyMoves, father, mother) => {
    const learn = new Map((babyMoves || []).map((m) => [m.name ?? m.move?.name, methodsOf(m)]));
    const fromFather = (father || []).filter((name) => learn.get(name)?.includes('egg'));
    const shared = (father || []).filter((name) => (mother || []).includes(name) && learn.get(name)?.includes('level-up'));
    return [...new Set([...fromFather, ...shared])].slice(0, 4);
};

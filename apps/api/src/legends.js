/**
 * Leyendas: encuentros especiales con legendarios (contenido en content/legendaries.js).
 * Un legendario espera en su zona cuando se cumple su condición y hasta que se captura.
 * Se usa la Pokédex (capturedPokemons) para saber si ya se tiene.
 */
import { LEGENDARIES } from '../content/legendaries.js';
import { chapterById, chapterDone } from './villains.js';
import { regionOfZoneName, userRegion, regionLevel } from './regions.js';

/** Número de especie de cada legendario (capturedPokemons guarda números). */
const SPECIES_IDS = Object.fromEntries(LEGENDARIES.map((l) => [l.species, l.speciesId]));

const has = (user, species) => (user.capturedPokemons || []).map(Number).includes(SPECIES_IDS[species]);
const unlocked = (user, legend) => {
    const { chapter, caught } = legend.after || {};
    if (chapter && !chapterDone(user, chapterById(chapter))) return false;
    if (caught && !caught.every((species) => has(user, species))) return false;
    return true;
};

/** Leyendas que esperan ahora (desbloqueadas y sin capturar). */
export const availableLegends = (user) => LEGENDARIES.filter((l) => !has(user, l.species) && unlocked(user, l));
/** La que espera en la zona del jugador, o null. */
export const legendHere = (user) => availableLegends(user).find((l) => l.zone === user.zone) || null;
export const legendById = (id) => LEGENDARIES.find((l) => l.id === id) || null;
/** Nivel de una leyenda para este jugador (trasladado al acto de su región). */
export const legendLevel = (user, legend) => regionLevel(user, regionOfZoneName(legend.zone), legend.level);

/** Lo que ve el cliente: la de su zona (sin decir cuál es) y las pistas de las demás. */
export const legendsView = (user) => {
    const here = legendHere(user);
    return {
        here: here ? { id: here.id, clue: here.clue, level: legendLevel(user, here) } : null,
        // Pistas de las de su región
        clues: availableLegends(user).filter((l) => l !== here && regionOfZoneName(l.zone) === userRegion(user)).map((l) => ({ zone: l.zone, clue: l.clue })),
        caught: LEGENDARIES.filter((l) => has(user, l.species)).length,
        total: LEGENDARIES.length,
    };
};

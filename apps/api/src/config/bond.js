/**
 * Vínculo (amistad) de cada pokemon con su entrenador: pokemon.friendship, de 0 a 255 (empieza en 70).
 * Aquí, los datos y las reglas; lo que guarda, en src/bond.js.
 *
 * Sube:
 *   - al combatir (cada vez que gana experiencia) y, más, al subir de nivel (ver gainXp en battle/experience.js);
 *   - al explorar si es tu compañero (ver companion.js).
 * Vuelve a BOND_START si cambia de dueño (intercambio, mercado).
 *
 * Efectos (contra la máquina; en el estadio y el dominio, no: ver combatantOf en battle/service.js):
 *   BOND_CURE    a veces se quita un problema de estado al final del turno;
 *   BOND_ENDURE  a veces aguanta con 1 PS un golpe que le debilitaría ("no quería decepcionarte");
 *   BOND_EVOLVE  los que evolucionan por amistad (Golbat, Chansey, Eevee...) lo hacen al subir de nivel.
 */
export const BOND_START = 70;
export const BOND_MAX = 255;
export const BOND_CURE = 180;
export const BOND_ENDURE = 220;
export const BOND_EVOLVE = 220;
/** Probabilidad de cada efecto cuando se tiene el vínculo. */
export const BOND_CURE_CHANCE = 0.15;
export const BOND_ENDURE_CHANCE = 0.125;

/** Tramos (corazones) y lo que dicen de él. */
export const BOND_TIERS = [
    [0, 'Desconfía de ti'],
    [50, 'Se está acostumbrando a ti'],
    [100, 'Te tiene cariño'],
    [150, 'Le encanta estar contigo'],
    [BOND_CURE, 'Confía plenamente en ti'],
    [BOND_ENDURE, 'Sois inseparables'],
];

export const bondOf = (pokemon) => (Number.isFinite(pokemon?.friendship) ? pokemon.friendship : BOND_START);

/** { value, hearts (0-5), label } para la ficha. */
export const bondInfo = (value) => {
    const v = Number.isFinite(value) ? value : BOND_START;
    const hearts = BOND_TIERS.reduce((h, [from], i) => (v >= from ? i : h), 0);
    return { value: v, hearts, label: BOND_TIERS[hearts][1] };
};

/** Vínculo que se gana al combatir: uno por ganar experiencia y tres por cada nivel que sube. */
export const bondForXp = (levels) => 1 + 3 * levels;

/** En combate: ¿aguanta el golpe por el vínculo? ('bond' o null). Solo gasta azar si tiene el vínculo. */
export const bondEndures = (combatant, rng) => ((combatant.bond || 0) >= BOND_ENDURE && rng() < BOND_ENDURE_CHANCE ? 'bond' : null);
/** En combate, al final del turno: ¿se quita el problema de estado por el vínculo? */
export const bondCures = (combatant, rng) => Boolean(combatant.status) && (combatant.bond || 0) >= BOND_CURE && rng() < BOND_CURE_CHANCE;

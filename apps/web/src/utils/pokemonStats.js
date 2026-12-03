import { statAtLevel } from "./utils";

/** Estadísticas en el orden de PokeAPI (hp, attack, defense, special-attack, special-defense, speed). */
export const STAT_LABELS = ["PS", "Ataque", "Defensa", "At. esp.", "Def. esp.", "Velocidad"];
export const STAT_SHORT = ["PS", "Atq", "Def", "AtE", "DfE", "Vel"];

/** Valores de las seis estadísticas a su nivel (los PS, los máximos que tiene). Igual que en combate. */
export const statValues = (pokemon) => STAT_LABELS.map((_, i) => {
    const stat = pokemon?.stats?.[i];
    if (!stat) return null;
    if (i === 0 && pokemon.maxHp) return pokemon.maxHp;
    return statAtLevel(stat, pokemon.level || 1, i === 0);
});

/** Suma de las seis. */
export const statTotal = (pokemon) => statValues(pokemon).reduce((sum, v) => sum + (v || 0), 0);

/** Nombres de los tipos, lleguen como texto, { name } o { type: { name } }. */
export const typeNames = (pokemon) => (pokemon?.types || []).map((t) => t?.type?.name ?? t?.name ?? t).filter(Boolean);

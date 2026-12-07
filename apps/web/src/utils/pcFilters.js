import { typeNames, STAT_LABELS, statValues, statTotal } from "./pokemonStats";

/** Última especie de cada generación (igual que config/pokemon.js en la API). */
const GENERATIONS = [151, 251, 386, 493];
export const generationOf = (id) => {
    const index = GENERATIONS.findIndex((last) => Number(id) <= last);
    return index === -1 ? GENERATIONS.length + 1 : index + 1;
};

export const EMPTY_FILTERS = { text: "", type: "", generation: "", grade: "", shiny: false, favorite: false, legendary: false, canEvolve: false };
/** Cuántos filtros hay puestos (sin contar el texto, que va en el buscador). */
export const countFilters = (f) =>
    [f.type, f.generation, f.grade, f.shiny, f.favorite, f.legendary, f.canEvolve].filter(Boolean).length;
export const hasFilters = (f) => Boolean(f.text || f.type || f.generation || f.grade || f.shiny || f.favorite || f.legendary || f.canEvolve);

/** Aplica los filtros del PC (nombre, tipo, generación, shiny, favoritos). */
export const filterPc = (list, f) => {
    if (!hasFilters(f)) return list;
    const text = f.text.trim().toLowerCase();
    return list.filter((p) => (!text || p.name.toLowerCase().includes(text))
        && (!f.type || typeNames(p).includes(f.type))
        && (!f.generation || generationOf(p.id) === Number(f.generation))
        && (!f.grade || p.grade === f.grade)
        && (!f.shiny || p.shiny)
        && (!f.favorite || p.favorite)
        && (!f.legendary || p.legendary)
        && (!f.canEvolve || p.canEvolve));
};

/** Cómo ordenar el PC: [clave, texto, valor (más alto primero)]. */
export const PC_SORTS = [
    ["arrival", "Llegada", null],
    ["level", "Nivel", (p) => p.level],
    ["dex", "Nº Pokédex", (p) => -Number(p.id)],
    ["name", "Nombre", null],
    ["quality", "Calidad", (p) => p.quality || 0],
    ["value", "Precio de venta", (p) => p.sellPrice || 0],
    ["total", "Total de stats", statTotal],
    ...STAT_LABELS.map((label, i) => [`stat-${i}`, label, (p) => statValues(p)[i] || 0]),
];
export const sortPc = (list, key) => {
    if (key === "arrival") return list;
    if (key === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    const value = PC_SORTS.find(([k]) => k === key)?.[2];
    return value ? [...list].sort((a, b) => value(b) - value(a)) : list;
};


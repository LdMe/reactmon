import { Search, X } from "lucide-react";
import { typeLabel } from "../../components/types/Type";
import { typeNames } from "../../utils/pokemonStats";
import { EMPTY_FILTERS, generationOf, hasFilters } from "../../utils/pcFilters";

/**
 * Buscador y filtros del PC. Los tipos y las generaciones que se ofrecen son los que hay en el PC.
 * shown: cuántos pasan los filtros (de `pc.length`).
 */
const PcFilters = ({ pc, filters, onChange, shown }) => {
    const set = (changes) => onChange({ ...filters, ...changes });
    const types = [...new Set(pc.flatMap(typeNames))].sort((a, b) => typeLabel(a).localeCompare(typeLabel(b)));
    const generations = [...new Set(pc.map((p) => generationOf(p.id)))].sort((a, b) => a - b);
    return (
        <div className="pc-filters">
            <label className="pc-search">
                <Search size={16} aria-hidden="true" />
                <input type="search" placeholder="Buscar por nombre" value={filters.text} onChange={(e) => set({ text: e.target.value })} aria-label="Buscar por nombre" />
            </label>
            <div className="pc-filters__row">
                <select value={filters.type} onChange={(e) => set({ type: e.target.value })} aria-label="Tipo">
                    <option value="">Todos los tipos</option>
                    {types.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
                </select>
                <select value={filters.generation} onChange={(e) => set({ generation: e.target.value })} aria-label="Generación">
                    <option value="">Todas las gen.</option>
                    {generations.map((g) => <option key={g} value={g}>{g}ª gen.</option>)}
                </select>
                <select value={filters.grade} onChange={(e) => set({ grade: e.target.value })} aria-label="Calidad">
                    <option value="">Toda calidad</option>
                    {["S", "A", "B", "C"].map((g) => <option key={g} value={g}>Calidad {g}</option>)}
                </select>
            </div>
            <div className="pc-filters__row">
                <button type="button" className={"chip-toggle" + (filters.shiny ? " active" : "")} aria-pressed={filters.shiny} onClick={() => set({ shiny: !filters.shiny })}>★ Shiny</button>
                <button type="button" className={"chip-toggle" + (filters.favorite ? " active" : "")} aria-pressed={filters.favorite} onClick={() => set({ favorite: !filters.favorite })}>♥ Favoritos</button>
                <button type="button" className={"chip-toggle" + (filters.legendary ? " active" : "")} aria-pressed={filters.legendary} onClick={() => set({ legendary: !filters.legendary })}>Legendarios</button>
                <button type="button" className={"chip-toggle" + (filters.canEvolve ? " active" : "")} aria-pressed={filters.canEvolve} onClick={() => set({ canEvolve: !filters.canEvolve })}>Puede evolucionar</button>
                {hasFilters(filters) &&
                    <button type="button" className="btn-ghost pc-filters__clear" onClick={() => onChange(EMPTY_FILTERS)}>
                        <X size={16} aria-hidden="true" /> {shown}/{pc.length}
                    </button>}
            </div>
        </div>
    );
};

export default PcFilters;

import Modal from "../modal/Modal";
import { typeLabel } from "../../utils/types";
import { typeNames } from "../../utils/pokemonStats";
import { EMPTY_FILTERS, generationOf } from "../../utils/pcFilters";
import "./PcFilters.css";

/** Grupo de botones de los que se elige uno (o ninguno, volviendo a tocar el elegido). */
const ChoiceGroup = ({ title, options, value, onChange }) => (
    <fieldset className="filter-group">
        <legend>{title}</legend>
        <div className="filter-group__chips">
            {options.map(([key, label]) => (
                <button key={key} type="button" className={"chip-toggle" + (value === key ? " active" : "")} aria-pressed={value === key}
                    onClick={() => onChange(value === key ? "" : key)}>
                    {label}
                </button>
            ))}
        </div>
    </fieldset>
);

/**
 * Orden y filtros del PC en una hoja (sale desde abajo en el móvil). Los tipos y las generaciones que se
 * ofrecen son los que hay en el PC. shown: cuántos pasan los filtros (de `pc.length`).
 * sorts: [[clave, texto], ...].
 */
const PcFilters = ({ pc, filters, onChange, sort, sorts, onSort, shown, onClose }) => {
    const set = (changes) => onChange({ ...filters, ...changes });
    const types = [...new Set(pc.flatMap(typeNames))].sort((a, b) => typeLabel(a).localeCompare(typeLabel(b)));
    const generations = [...new Set(pc.map((p) => generationOf(p.id)))].sort((a, b) => a - b);
    const flags = [["shiny", "★ Shiny"], ["favorite", "♥ Favoritos"], ["legendary", "Legendarios"], ["canEvolve", "Puede evolucionar"]];
    return (
        <Modal onClose={onClose} title={<h2>Ordenar y filtrar</h2>} className="pc-filter-sheet"
            footer={<>
                <button type="button" className="btn-ghost" onClick={() => { onChange({ ...EMPTY_FILTERS, text: filters.text }); onSort("arrival"); }}>
                    Quitar todo
                </button>
                <button type="button" className="btn-primary" onClick={onClose}>Ver {shown} de {pc.length}</button>
            </>}>
            <div className="pc-filters">
                <fieldset className="filter-group">
                    <legend>Ordenar por</legend>
                    <div className="filter-group__chips">
                        {sorts.map(([key, label]) => (
                            <button key={key} type="button" className={"chip-toggle" + (sort === key ? " active" : "")} aria-pressed={sort === key}
                                onClick={() => onSort(key)}>
                                {label}
                            </button>
                        ))}
                    </div>
                </fieldset>
                <fieldset className="filter-group">
                    <legend>Mostrar solo</legend>
                    <div className="filter-group__chips">
                        {flags.map(([key, label]) => (
                            <button key={key} type="button" className={"chip-toggle" + (filters[key] ? " active" : "")} aria-pressed={Boolean(filters[key])}
                                onClick={() => set({ [key]: !filters[key] })}>
                                {label}
                            </button>
                        ))}
                    </div>
                </fieldset>
                <ChoiceGroup title="Calidad" value={filters.grade} onChange={(grade) => set({ grade })}
                    options={["S", "A", "B", "C"].map((g) => [g, g])} />
                {types.length > 1 &&
                    <ChoiceGroup title="Tipo" value={filters.type} onChange={(type) => set({ type })}
                        options={types.map((t) => [t, typeLabel(t)])} />}
                {generations.length > 1 &&
                    <ChoiceGroup title="Generación" value={String(filters.generation)} onChange={(generation) => set({ generation })}
                        options={generations.map((g) => [String(g), `${g}ª`])} />}
            </div>
        </Modal>
    );
};

export default PcFilters;

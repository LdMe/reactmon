import { useEffect, useMemo, useRef, useState } from "react";
import { Search, SlidersHorizontal, X, Monitor } from "lucide-react";
import Modal from "../modal/Modal";
import PokeSlot from "./PokeSlot";
import Sprite from "./Sprite";
import PcFilters from "./PcFilters";
import { EMPTY_FILTERS, filterPc, countFilters, PC_SORTS, sortPc } from "../../utils/pcFilters";
import { cap } from "../../utils/battleEvents";
import "./PokemonPicker.css";

/** Con más de estos en el PC sale el buscador y los filtros. */
const SEARCH_FROM = 12;

/**
 * Elegir uno o varios pokemon (del equipo y del PC), igual en todo el juego: mochila, guardería,
 * intercambios, mercado, dominio de gimnasios... Tocar uno lo enseña abajo con su nota y el botón de la
 * acción; los que no se pueden elegir salen apagados y, al tocarlos, dicen por qué.
 *
 *   team, pc        listas de pokemon (pc = null: aún no se ha cargado; con onLoadPc sale un botón para verlo)
 *   status(p, where) → { disabled: true | "motivo", note: "texto", mark: "♥" }   (todo opcional)
 *   multiple, max   elegir varios (como mucho `max`); initial: ids ya elegidos
 *   actionLabel(elegidos) → texto del botón; onConfirm(elegidos): lo que hace (recibe pokemon, no ids)
 *   onChange(elegidos)       cada vez que cambia la elección (para enseñar algo según lo elegido)
 *   confirmDisabled(elegidos) → true: el botón no se puede pulsar (validaciones de la pantalla)
 *   footer          algo más bajo la lista y sobre la barra (opciones de lo elegido, avisos...)
 *   barExtra        otro botón en la barra, antes del principal (p. ej. Cancelar)
 *   inline          dentro de la página (la barra de abajo se queda encima de la barra de pestañas);
 *                   si no, va dentro de una ventana (PokemonPickerSheet)
 */
const PokemonPicker = ({ team = [], pc = [], onLoadPc = null, status = () => ({}), multiple = false, max = Infinity, initial = [],
    actionLabel = () => "Elegir", onConfirm, busy = false, inline = false, teamLabel = "Equipo", pcLabel = "PC",
    onChange = null, confirmDisabled = null, footer = null, barExtra = null }) => {
    const [picked, setPicked] = useState(initial);
    const [focus, setFocus] = useState(null); // { id, where }: el último tocado (para enseñar su nota)
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [sort, setSort] = useState("arrival");
    const [showFilters, setShowFilters] = useState(false);

    const all = useMemo(() => [...team.map((p) => [p, "team"]), ...(pc || []).map((p) => [p, "pc"])], [team, pc]);
    const find = (id) => all.find(([p]) => p._id === id) || null;
    const info = (p, where) => {
        const s = status(p, where) || {};
        return { ...s, blocked: Boolean(s.disabled), reason: typeof s.disabled === "string" ? s.disabled : null };
    };
    const shownPc = pc ? sortPc(filterPc(pc, filters), sort) : [];
    const searchable = (pc?.length || 0) > SEARCH_FROM;
    const filterCount = countFilters(filters);

    const tap = (p, where) => {
        if (busy) return;
        setFocus({ id: p._id, where });
        if (info(p, where).blocked) return;
        if (!multiple) {
            setPicked([p._id]);
            return;
        }
        setPicked((ids) => (ids.includes(p._id) ? ids.filter((id) => id !== p._id) : ids.length >= max ? ids : [...ids, p._id]));
    };
    const stateOf = (p, where) => {
        const i = info(p, where);
        if (picked.includes(p._id)) return multiple ? "picked" : "selected";
        return i.blocked ? "dim" : "";
    };
    const slot = (p, where, variant) => {
        const i = info(p, where);
        return (
            <li key={p._id} className="picker-slot">
                <PokeSlot pokemon={p} variant={variant} state={stateOf(p, where)} onClick={() => tap(p, where)}
                    label={`${cap(p.name)}, nivel ${p.level}${i.note ? `: ${i.note}` : ""}${i.reason ? `: ${i.reason}` : ""}`}
                    title={[cap(p.name), `Nv ${p.level}`, i.note, i.reason].filter(Boolean).join(" · ")} />
                {i.mark && <span className={"picker-slot__mark" + (i.blocked ? " off" : "")} aria-hidden="true">{i.mark}</span>}
            </li>
        );
    };

    const chosen = picked.map(find).filter(Boolean).map(([p]) => p);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const pickedKey = picked.join(",");
    useEffect(() => { onChangeRef.current?.(chosen); }, [pickedKey]); // eslint-disable-line react-hooks/exhaustive-deps
    const focused = focus ? find(focus.id) : null;
    const focusInfo = focused ? info(focused[0], focused[1]) : null;
    const canConfirm = chosen.length > 0 && !busy && !confirmDisabled?.(chosen);

    return (
        <div className={"pokemon-picker" + (inline ? " inline" : "")}>
            {team.length > 0 &&
                <section className="picker-group">
                    <h3>{teamLabel} <small>{team.length}</small></h3>
                    <ul className="picker-grid team">{team.map((p) => slot(p, "team", "team"))}</ul>
                </section>}

            {pc === null && onLoadPc &&
                <button type="button" className="btn-ghost picker-load-pc" onClick={onLoadPc}><Monitor size={18} aria-hidden="true" /> Ver también los del PC</button>}
            {pc && pc.length > 0 &&
                <section className="picker-group">
                    <h3>{pcLabel} <small>{shownPc.length === pc.length ? pc.length : `${shownPc.length} de ${pc.length}`}</small></h3>
                    {searchable &&
                        <div className="pc-toolbar">
                            <label className="pc-search">
                                <Search size={16} aria-hidden="true" />
                                <input type="search" placeholder="Buscar" value={filters.text} onChange={(e) => setFilters({ ...filters, text: e.target.value })} aria-label="Buscar por nombre" />
                                {filters.text && <button type="button" className="btn-ghost pc-search__clear" onClick={() => setFilters({ ...filters, text: "" })} aria-label="Borrar búsqueda"><X size={16} aria-hidden="true" /></button>}
                            </label>
                            <button type="button" className={"pc-toolbar__filters" + (filterCount || sort !== "arrival" ? " active" : "")} onClick={() => setShowFilters(true)}>
                                <SlidersHorizontal size={18} aria-hidden="true" /> Filtros
                                {filterCount > 0 && <span className="tab-badge">{filterCount}</span>}
                            </button>
                        </div>}
                    {shownPc.length === 0
                        ? <p className="muted small">Ninguno cumple los filtros.</p>
                        : <ul className="picker-grid">{shownPc.map((p) => slot(p, "pc", "box"))}</ul>}
                </section>}
            {team.length === 0 && (!pc || pc.length === 0) && pc !== null && <p className="muted">No tienes pokemon que elegir.</p>}

            {footer}

            {/* Abajo: el tocado (con su nota) y la acción */}
            <div className={"picker-bar" + (barExtra ? " has-extra" : "")}>
                <div className="picker-bar__info">
                    {multiple
                        ? <>
                            <strong>{chosen.length === 0 ? "Ninguno elegido" : chosen.length === 1 ? "1 elegido" : `${chosen.length} elegidos`}{Number.isFinite(max) ? ` de ${max}` : ""}</strong>
                            {focused && (focusInfo.reason || focusInfo.note) &&
                                <small className={focusInfo.blocked ? "no" : ""}>{cap(focused[0].name)}: {focusInfo.reason || focusInfo.note}</small>}
                        </>
                        : focused
                        ? <span className="picker-bar__mon">
                            <Sprite pokemon={focused[0]} alt="" className="picker-bar__sprite" />
                            <span>
                                <strong>{cap(focused[0].name)} <span className="muted">Nv {focused[0].level}{focused[1] === "pc" ? " · PC" : ""}</span></strong>
                                {(focusInfo.reason || focusInfo.note) && <small className={focusInfo.blocked ? "no" : "ok"}>{focusInfo.reason || focusInfo.note}</small>}
                            </span>
                        </span>
                        : <span className="muted">Toca un pokemon.</span>}
                </div>
                {barExtra}
                <button type="button" className="btn-primary" disabled={!canConfirm} onClick={() => onConfirm?.(chosen)}>
                    {actionLabel(chosen)}
                </button>
            </div>

            {showFilters && pc &&
                <PcFilters pc={pc} filters={filters} onChange={setFilters} sort={sort} sorts={PC_SORTS} onSort={setSort}
                    shown={shownPc.length} onClose={() => setShowFilters(false)} />}
        </div>
    );
};

/** El selector en una ventana (sale desde abajo en el móvil). title: arriba; intro: texto antes de la lista. */
export const PokemonPickerSheet = ({ title, intro = null, onClose, ...props }) => (
    <Modal onClose={onClose} title={<h2>{title}</h2>} className="picker-sheet">
        {intro && <div className="picker-intro muted small">{intro}</div>}
        <PokemonPicker {...props} />
    </Modal>
);

export default PokemonPicker;

import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useAdmin, speciesLabel } from "./adminUtils";
import { SearchBox } from "./ui";
import Sprite from "../../components/pokemon/Sprite";

/**
 * Buscador de especies con sprite, por nombre, número, tipo o generación.
 * - Con `selected` (lista de nombres) funciona como selección múltiple: tocar añade o quita.
 * - Sin `selected`, cada toque llama a `onPick(especie)`.
 * - Con `only` (nombres, p. ej. los de una zona) empieza mostrando solo esas, con opción de ver todas.
 */
const SpeciesPicker = ({ onPick, selected = null, only = null, onlyLabel = "De la zona" }) => {
    const { data } = useAdmin();
    const [search, setSearch] = useState("");
    const [type, setType] = useState("");
    const [generation, setGeneration] = useState("");
    const [scope, setScope] = useState(only?.length ? "only" : "all");
    const species = useMemo(() => data.species || [], [data.species]);
    const types = data.types || [];
    const generations = data.catalog?.generations || [];

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return species.filter((s) =>
            (scope !== "only" || only?.includes(s.name))
            && (!type || s.types.includes(type))
            && (!generation || s.generation === Number(generation))
            && (!q || s.name.includes(q) || String(s.id) === q.replace("#", "")));
    }, [species, search, type, generation, scope, only]);

    const isSelected = (s) => selected?.includes(s.name);

    return (
        <div className="species-picker">
            {only?.length > 0 && (
                <div className="segmented" role="radiogroup" aria-label="Qué especies mostrar">
                    <button type="button" role="radio" aria-checked={scope === "only"} className={scope === "only" ? "active" : ""} onClick={() => setScope("only")}>
                        {onlyLabel} ({only.length})
                    </button>
                    <button type="button" role="radio" aria-checked={scope === "all"} className={scope === "all" ? "active" : ""} onClick={() => setScope("all")}>
                        Todas ({species.length})
                    </button>
                </div>
            )}
            <div className="species-picker__filters">
                <SearchBox value={search} onChange={setSearch} placeholder="Nombre o número" />
                <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo">
                    <option value="">Todos los tipos</option>
                    {types.map((t) => <option key={t.name} value={t.name}>{t.label}</option>)}
                </select>
                {generations.length > 1 && (
                    <select value={generation} onChange={(e) => setGeneration(e.target.value)} aria-label="Generación">
                        <option value="">Todas las gen.</option>
                        {generations.map((g) => <option key={g.number} value={g.number}>{g.label}</option>)}
                    </select>
                )}
            </div>
            <div className="species-grid" role="list">
                {visible.map((s) => (
                    <button key={s.id} type="button" role="listitem"
                        className={"species-option" + (isSelected(s) ? " selected" : "")}
                        onClick={() => onPick(s)} aria-pressed={selected ? isSelected(s) : undefined}
                        title={`#${s.id} ${speciesLabel(s.name)}`}>
                        {isSelected(s) && <Check className="species-option__check" size={14} aria-hidden="true" />}
                        <Sprite src={s?.sprite || null} id={s?.id} loading="lazy" />
                        <small>#{s.id}</small>
                        <span>{speciesLabel(s.name)}</span>
                    </button>
                ))}
                {visible.length === 0 && <p className="muted">No hay especies con ese filtro.</p>}
            </div>
        </div>
    );
};

export default SpeciesPicker;

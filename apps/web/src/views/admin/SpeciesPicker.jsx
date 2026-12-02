import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useAdmin, speciesLabel } from "./adminUtils";
import { SearchBox } from "./ui";

/**
 * Buscador de especies con sprite, por nombre, número o tipo.
 * - Con `selected` (lista de nombres) funciona como selección múltiple: tocar añade o quita.
 * - Sin `selected`, cada toque llama a `onPick(especie)`.
 */
const SpeciesPicker = ({ onPick, selected = null, filter = null }) => {
    const { data } = useAdmin();
    const [search, setSearch] = useState("");
    const [type, setType] = useState("");
    const species = useMemo(() => data.species || [], [data.species]);
    const types = data.types || [];

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return species.filter((s) =>
            (!filter || filter(s))
            && (!type || s.types.includes(type))
            && (!q || s.name.includes(q) || String(s.id) === q.replace("#", "")));
    }, [species, search, type, filter]);

    const isSelected = (s) => selected?.includes(s.name);

    return (
        <div className="species-picker">
            <div className="species-picker__filters">
                <SearchBox value={search} onChange={setSearch} placeholder="Nombre o número" />
                <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo">
                    <option value="">Todos los tipos</option>
                    {types.map((t) => <option key={t.name} value={t.name}>{t.label}</option>)}
                </select>
            </div>
            <div className="species-grid" role="list">
                {visible.map((s) => (
                    <button key={s.id} type="button" role="listitem"
                        className={"species-option" + (isSelected(s) ? " selected" : "")}
                        onClick={() => onPick(s)} aria-pressed={selected ? isSelected(s) : undefined}
                        title={`#${s.id} ${speciesLabel(s.name)}`}>
                        {isSelected(s) && <Check className="species-option__check" size={14} aria-hidden="true" />}
                        {s.sprite ? <img src={s.sprite} alt="" loading="lazy" /> : <span className="species-option__noimg">?</span>}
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

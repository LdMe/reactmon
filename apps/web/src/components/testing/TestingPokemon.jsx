import { useEffect, useMemo, useState } from "react";
import { Plus, Save, Sparkles, HeartPulse } from "lucide-react";
import adminApi from "../../utils/api/admin";

const api = adminApi.testing;
const cap = (name = "") => name.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
const EMPTY_MOVES = ["", "", "", ""];
const GENDERS = [
    { key: "", label: "Al azar" },
    { key: "male", label: "Macho" },
    { key: "female", label: "Hembra" },
];

/** Cuatro casillas de movimiento con autocompletado (nombre en castellano o en inglés de PokeAPI). */
const MoveInputs = ({ moves, onChange, idPrefix }) => (
    <div className="testing-moves">
        {moves.map((value, i) => (
            <input key={i} list="testing-move-list" value={value} placeholder={`Movimiento ${i + 1}`} aria-label={`Movimiento ${i + 1}`} id={`${idPrefix}-${i}`}
                onChange={(e) => onChange(moves.map((m, j) => (j === i ? e.target.value : m)))} />
        ))}
    </div>
);

const ItemSelect = ({ items, value, onChange }) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Objeto equipado">
        <option value="">Sin objeto</option>
        {items.held.length > 0 && <optgroup label="Para equipar">{items.held.map((i) => <option key={i.key} value={i.key}>{i.name}</option>)}</optgroup>}
        <optgroup label="Otros (bayas, etc.)">{items.other.map((i) => <option key={i.key} value={i.key}>{i.name}</option>)}</optgroup>
    </select>
);

/**
 * Modo prueba, pestaña Pokémon: crear pokemon a medida, editar los del equipo (nivel, movimientos,
 * objeto, sexo) y elegir el próximo salvaje con su nivel y sus movimientos. `run` viene de TestingDock.
 */
const TestingPokemon = ({ run, busy, state }) => {
    const [species, setSpecies] = useState([]);
    const [moveList, setMoveList] = useState([]);
    const [itemList, setItemList] = useState([]);
    const [team, setTeam] = useState([]);

    const [add, setAdd] = useState({ species: "", level: 5, shiny: false, gender: "", heldItem: "", moves: EMPTY_MOVES });
    const [editId, setEditId] = useState("");
    const [edit, setEdit] = useState(null);
    const [wild, setWild] = useState({ species: "", level: "", shiny: false, moves: EMPTY_MOVES });

    const loadTeam = () => api.team().then((data) => Array.isArray(data) && setTeam(data));
    useEffect(() => {
        adminApi.species().then((data) => Array.isArray(data) && setSpecies(data));
        api.moves().then((data) => Array.isArray(data) && setMoveList(data));
        adminApi.items().then((data) => Array.isArray(data) && setItemList(data));
        loadTeam();
    }, []);

    const items = useMemo(() => {
        const sorted = [...itemList].sort((a, b) => a.name.localeCompare(b.name, "es"));
        return { held: sorted.filter((i) => i.kind === "held"), other: sorted.filter((i) => i.kind !== "held") };
    }, [itemList]);

    // Al elegir un pokemon del equipo se rellenan sus datos actuales
    const pick = (id) => {
        setEditId(id);
        const p = team.find((t) => String(t._id) === id);
        setEdit(p ? {
            level: p.level, gender: p.gender || "", heldItem: p.heldItem || "",
            moves: [...p.moves.map((m) => m.label || m.name), ...EMPTY_MOVES].slice(0, 4),
        } : null);
    };
    const filled = (moves) => moves.map((m) => m.trim()).filter(Boolean);

    const submitAdd = (e) => {
        e.preventDefault();
        run(() => api.addPokemon({ ...add, gender: add.gender || null, heldItem: add.heldItem || null, moves: filled(add.moves) }),
            (r) => `${cap(r.added.name)} (nivel ${r.added.level}${r.added.shiny ? ", shiny" : ""}) ${r.added.where === "pc" ? "va al PC" : "se une al equipo"}`,
            { team: true }).then(loadTeam);
    };
    const submitEdit = (e) => {
        e.preventDefault();
        run(() => api.editPokemon(editId, { level: edit.level, gender: edit.gender || null, heldItem: edit.heldItem || null, moves: filled(edit.moves) }),
            "Pokemon actualizado", { team: true })
            .then(loadTeam);
    };
    const submitWild = (e) => {
        e.preventDefault();
        run(() => api.nextWildCustom({ species: wild.species, shiny: wild.shiny, level: wild.level || null, moves: filled(wild.moves) }),
            (r) => `El próximo salvaje será ${r.nextWild?.species}${r.nextWild?.level ? ` de nivel ${r.nextWild.level}` : ""}${r.nextWild?.shiny ? " (shiny)" : ""}`);
    };

    return (
        <>
            <datalist id="testing-species-list">
                {species.map((s) => <option key={s.id} value={s.name}>#{s.id}</option>)}
            </datalist>
            <datalist id="testing-move-list">
                {moveList.map((m) => <option key={m.name} value={m.label}>{m.name}</option>)}
            </datalist>
            <p className="muted small">Movimientos: cualquiera, en castellano (Onda Trueno) o con el nombre de PokeAPI (thunder-wave). Aunque no pueda aprenderlo.</p>

            <section className="testing-section">
                <h3>Añadir pokémon</h3>
                <form className="testing-form" onSubmit={submitAdd}>
                    <div className="testing-row">
                        <input list="testing-species-list" value={add.species} onChange={(e) => setAdd({ ...add, species: e.target.value })} placeholder="Especie (nombre o número)" aria-label="Especie" />
                        <input type="number" min={1} max={100} value={add.level} onChange={(e) => setAdd({ ...add, level: e.target.value })} aria-label="Nivel" className="testing-level" />
                    </div>
                    <div className="testing-row">
                        <select value={add.gender} onChange={(e) => setAdd({ ...add, gender: e.target.value })} aria-label="Sexo">
                            {GENDERS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
                        </select>
                        <ItemSelect items={items} value={add.heldItem} onChange={(heldItem) => setAdd({ ...add, heldItem })} />
                        <label className="check-row"><input type="checkbox" checked={add.shiny} onChange={(e) => setAdd({ ...add, shiny: e.target.checked })} /> Shiny</label>
                    </div>
                    <MoveInputs moves={add.moves} onChange={(moves) => setAdd({ ...add, moves })} idPrefix="add-move" />
                    <p className="muted small">Sin movimientos, los de su nivel. Si el equipo está lleno, va al PC.</p>
                    <button type="submit" className="btn-primary" disabled={busy || !add.species.trim()}><Plus size={16} aria-hidden="true" /> Añadir</button>
                </form>
            </section>

            <section className="testing-section">
                <h3>Editar del equipo</h3>
                <div className="testing-row">
                    <select value={editId} onChange={(e) => pick(e.target.value)} aria-label="Pokemon del equipo">
                        <option value="">Elige un pokemon...</option>
                        {team.map((p) => <option key={p._id} value={String(p._id)}>{cap(p.name)} · nivel {p.level}</option>)}
                    </select>
                    <button type="button" disabled={busy} onClick={() => run(api.heal, "Equipo curado: vida, estado y PP", { team: true }).then(loadTeam)}>
                        <HeartPulse size={16} aria-hidden="true" /> Curar equipo
                    </button>
                </div>
                {edit &&
                    <form className="testing-form" onSubmit={submitEdit}>
                        <div className="testing-row">
                            <label className="testing-inline">Nivel <input type="number" min={1} max={100} value={edit.level} onChange={(e) => setEdit({ ...edit, level: e.target.value })} className="testing-level" /></label>
                            <select value={edit.gender} onChange={(e) => setEdit({ ...edit, gender: e.target.value })} aria-label="Sexo">
                                <option value="">Sin sexo</option>
                                <option value="male">Macho</option>
                                <option value="female">Hembra</option>
                            </select>
                            <ItemSelect items={items} value={edit.heldItem} onChange={(heldItem) => setEdit({ ...edit, heldItem })} />
                        </div>
                        <MoveInputs moves={edit.moves} onChange={(moves) => setEdit({ ...edit, moves })} idPrefix="edit-move" />
                        <p className="muted small">Cambiar el nivel lo cura. Los movimientos nuevos tienen los PP llenos.</p>
                        <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar</button>
                    </form>}
            </section>

            <section className="testing-section">
                <h3>Próximo salvaje a medida</h3>
                <form className="testing-form" onSubmit={submitWild}>
                    <div className="testing-row">
                        <input list="testing-species-list" value={wild.species} onChange={(e) => setWild({ ...wild, species: e.target.value })} placeholder="Especie (nombre o número)" aria-label="Especie del salvaje" />
                        <input type="number" min={1} max={100} value={wild.level} onChange={(e) => setWild({ ...wild, level: e.target.value })} placeholder="Nivel" aria-label="Nivel del salvaje" className="testing-level" />
                        <label className="check-row"><input type="checkbox" checked={wild.shiny} onChange={(e) => setWild({ ...wild, shiny: e.target.checked })} /> Shiny</label>
                    </div>
                    <MoveInputs moves={wild.moves} onChange={(moves) => setWild({ ...wild, moves })} idPrefix="wild-move" />
                    <p className="muted small">Sin nivel, el de la zona. Sin movimientos, los de su nivel. Úsalo para que el rival use el movimiento que quieres probar.</p>
                    <button type="submit" className="btn-primary" disabled={busy || !wild.species.trim()}><Sparkles size={16} aria-hidden="true" /> Elegir</button>
                </form>
                {state?.nextWild &&
                    <p className="muted small">
                        Pendiente: {state.nextWild.species}{state.nextWild.level ? ` (nivel ${state.nextWild.level})` : ""}{state.nextWild.shiny && " (shiny)"}
                        {state.nextWild.moves?.length ? ` · ${state.nextWild.moves.join(", ")}` : ""}
                    </p>}
            </section>
        </>
    );
};

export default TestingPokemon;

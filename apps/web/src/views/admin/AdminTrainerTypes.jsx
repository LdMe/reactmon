import { useEffect, useMemo, useState } from "react";
import { MessageSquareQuote, Plus, Copy, RotateCcw, Save, Trash2 } from "lucide-react";
import adminApi from "../../utils/api/admin";
import { useAction } from "./adminUtils";
import { Field } from "./ui";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import { useConfirm } from "../../components/feedback/useFeedback";

const KINDS = [
    ["intro", "Al empezar el combate"],
    ["win", "Si gana él (el jugador pierde)"],
    ["lose", "Si pierde él (el jugador gana)"],
];
const EMPTY = { name: "", titles: "", sprite: "acetrainer", names: {}, intro: "", win: "", lose: "" };
/** Del tipo de la API al formulario (listas como texto, una por línea; nombres por título). */
const toForm = (t) => ({
    name: t.name, titles: (t.titles || []).join(", "), sprite: t.sprite,
    names: Object.fromEntries(Object.entries(t.names || {}).map(([title, list]) => [title, list.join("\n")])),
    intro: (t.intro || []).join("\n"), win: (t.win || []).join("\n"), lose: (t.lose || []).join("\n"),
});
const titlesOf = (text) => [...new Set(text.split(",").map((t) => t.trim()).filter(Boolean))];
const count = (text) => text.split("\n").filter((l) => l.trim()).length;

/**
 * Frases de los entrenadores por tipo (ver trainerLines.js en la API). El tipo de un entrenador sale del
 * principio de su nombre (su título: "Pescador Tomás"). Al empezar un combate se elige una frase al azar de
 * cada lista. Los predefinidos se pueden cambiar (y volver a los de siempre) y se pueden crear tipos nuevos,
 * vacíos o copiando otro como plantilla.
 */
const AdminTrainerTypes = () => {
    const confirm = useConfirm();
    const [types, setTypes] = useState([]);
    const [appearances, setAppearances] = useState([]);
    const [selected, setSelected] = useState(null); // clave, o "new"
    const [form, setForm] = useState(null);
    const [run, busy] = useAction();

    const load = () => adminApi.trainerTypes().then((list) => Array.isArray(list) && setTypes(list));
    useEffect(() => {
        load();
        adminApi.appearances().then((list) => Array.isArray(list) && setAppearances(list));
    }, []);
    const current = useMemo(() => types.find((t) => t.key === selected) || null, [types, selected]);
    useEffect(() => { if (current) setForm(toForm(current)); }, [current]);

    const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
    const startNew = (from = null) => {
        setSelected("new");
        setForm(from ? { ...toForm(from), name: `${from.name} (copia)`, titles: "", names: {} } : { ...EMPTY });
    };
    const save = async () => {
        if (selected === "new") {
            const res = await run(adminApi.createTrainerType(form), "Tipo creado");
            if (res) { setTypes(res.types); setSelected(res.key); }
            return;
        }
        const res = await run(adminApi.updateTrainerType(selected, form), "Frases guardadas");
        if (res) setTypes(res);
    };
    const remove = async () => {
        const text = current?.custom ? `¿Borrar el tipo ${current.name}?` : `¿Volver a las frases predefinidas de ${current?.name}? Se perderán los cambios.`;
        if (!(await confirm({ title: text, confirmLabel: current?.custom ? "Borrar" : "Volver a las predefinidas", danger: true }))) return;
        const res = await run(adminApi.deleteTrainerType(selected), current?.custom ? "Tipo borrado" : "Vuelve a las predefinidas");
        if (res) { setTypes(res); if (current?.custom) { setSelected(null); setForm(null); } }
    };

    return (
        <div className="admin-settings">
            <section className="panel admin-form">
                <h2><MessageSquareQuote size={20} aria-hidden="true" /> Frases de los entrenadores</h2>
                <p className="muted small">
                    El tipo de un entrenador sale de su título: en <strong>Mundo › Zonas</strong>, a cada entrenador se le elige un título de esta lista («Pescador» + «Tomás» es del tipo Pescador). Al empezar cada combate se elige una frase al azar de cada lista.
                    Escribe <code>{"{jugador}"}</code> para poner el nombre del jugador. Los líderes, el rival y el Equipo Ocaso usan sus frases propias; las que no tengan, las de su tipo.
                </p>
                <div className="type-list">
                    {types.map((t) => (
                        <button key={t.key} type="button" className={"chip-toggle" + (selected === t.key ? " active" : "")} onClick={() => setSelected(t.key)}>
                            <TrainerSprite sprite={t.sprite} size={24} /> {t.name}{t.custom ? " ·nuevo" : t.modified ? " ·cambiado" : ""}
                        </button>
                    ))}
                    <button type="button" className="btn-ghost" onClick={() => startNew()}><Plus size={16} aria-hidden="true" /> Nuevo tipo</button>
                </div>
            </section>

            {form &&
                <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
                    <h3>{selected === "new" ? "Nuevo tipo" : current?.name}</h3>
                    {selected !== "new" && current &&
                        <p className="muted small type-used">
                            {current.usedBy?.length
                                ? <>Lo usan: {current.usedBy.map((u) => `${u.name} (${u.where})`).join(", ")}.</>
                                : "Ningún entrenador de las zonas ni de los gimnasios es de este tipo (los de la Torre y los genéricos también lo usan si su título encaja)."}
                        </p>}
                    <div className="form-grid">
                        <Field label="Nombre">
                            <input type="text" value={form.name} onChange={set("name")} maxLength={40} required />
                        </Field>
                        <Field label="Títulos" hint="Separados por comas: como empieza el nombre del entrenador (p. ej. «Bailarina, Bailarín»)">
                            <input type="text" value={form.titles} onChange={set("titles")} />
                        </Field>
                        <Field label="Aspecto">
                            <div className="sprite-pick">
                                <TrainerSprite sprite={form.sprite} size={48} />
                                <select value={form.sprite} onChange={set("sprite")}>
                                    {appearances.map((a) => <option key={a.key} value={a.key}>{a.name} ({a.key})</option>)}
                                </select>
                            </div>
                        </Field>
                    </div>
                    {/* Nombres: una lista por título (así «Pescadora» lleva nombres de chica). Vacía: los de por defecto */}
                    {titlesOf(form.titles).length > 0 &&
                        <div className="form-grid">
                            {titlesOf(form.titles).map((title) => (
                                <Field key={title} label={`Nombres de «${title}» · ${count(form.names[title] || "")}`} hint="Uno por línea. Sale uno al azar si el entrenador de la zona no tiene nombre. Vacío: unos por defecto">
                                    <textarea rows={5} value={form.names[title] || ""} className="lines-editor"
                                        onChange={(e) => setForm((f) => ({ ...f, names: { ...f.names, [title]: e.target.value } }))} />
                                </Field>
                            ))}
                        </div>}
                    {KINDS.map(([kind, label]) => (
                        <Field key={kind} label={`${label} · ${count(form[kind])} frases`} hint="Una frase por línea" wide>
                            <textarea rows={8} value={form[kind]} onChange={set(kind)} className="lines-editor" />
                        </Field>
                    ))}
                    <div className="settings-save">
                        {selected !== "new" && current &&
                            <button type="button" className="btn-ghost" onClick={() => startNew(current)}><Copy size={16} aria-hidden="true" /> Copiar como tipo nuevo</button>}
                        {selected !== "new" && current && (current.custom || current.modified) &&
                            <button type="button" className={current.custom ? "btn-danger" : "btn-ghost"} disabled={busy} onClick={remove}>
                                {current.custom ? <><Trash2 size={16} aria-hidden="true" /> Borrar</> : <><RotateCcw size={16} aria-hidden="true" /> Volver a las predefinidas</>}
                            </button>}
                        <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar</button>
                    </div>
                </form>}
        </div>
    );
};

export default AdminTrainerTypes;

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Copy, Mail, MessageCircle, Plus, RotateCcw, Save, Trash2, Users, X } from "lucide-react";
import adminApi from "../../utils/api/admin";
import { useAction, useAdmin } from "./adminUtils";
import { Field, NumberInput } from "./ui";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import { useConfirm } from "../../components/feedback/useFeedback";

/**
 * La historia editable (ver story.js en la API): las historias de los encargos, sus personajes, el texto de
 * las cartas, cartas nuevas y las frases de los rumores. Lo predefinido se puede cambiar y volver a como era;
 * lo nuevo, borrar (si ninguna partida lo usa). `part`: errands | people | mail | rumors.
 */
const AdminStory = ({ part }) => {
    const [story, setStory] = useState(null);
    const [appearances, setAppearances] = useState([]);
    useEffect(() => {
        adminApi.story().then((res) => !res?.error && setStory(res));
        adminApi.appearances().then((list) => Array.isArray(list) && setAppearances(list));
    }, []);
    if (!story) return <p className="muted">Cargando...</p>;
    const props = { story, setStory, appearances };
    return (
        <div className="admin-settings admin-story">
            {part === "errands" && <Arcs {...props} />}
            {part === "people" && <People {...props} />}
            {part === "mail" && <Letters {...props} />}
            {part === "rumors" && <Rumors {...props} />}
        </div>
    );
};

// --- Piezas comunes -------------------------------------------------------------------------------------

const SpritePick = ({ value, onChange, appearances, allowNone = false }) => (
    <div className="sprite-pick">
        <TrainerSprite sprite={value || null} size={48} />
        <select value={value || ""} onChange={(e) => onChange(e.target.value || null)}>
            {allowNone && <option value="">Sin aspecto (silueta)</option>}
            {appearances.map((a) => <option key={a.key} value={a.key}>{a.name} ({a.key})</option>)}
        </select>
    </div>
);

/** Objetos con cantidad (adjuntos de las cartas). */
const ItemList = ({ value = [], onChange }) => {
    const { data } = useAdmin();
    const items = data.items || [];
    const set = (i, changes) => onChange(value.map((r, j) => (j === i ? { ...r, ...changes } : r)));
    return (
        <>
            <ul className="reward-list">
                {value.map((r, i) => (
                    <li key={i}>
                        <select value={r.item} onChange={(e) => set(i, { item: e.target.value })} aria-label="Objeto">
                            {items.map((it) => <option key={it.key} value={it.key}>{it.name}</option>)}
                        </select>
                        <NumberInput value={r.quantity} onChange={(quantity) => set(i, { quantity })} min={1} max={99} aria-label="Cantidad" />
                        <button type="button" className="btn-ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Quitar objeto"><X size={16} /></button>
                    </li>
                ))}
            </ul>
            {value.length < 6 &&
                <button type="button" className="btn-ghost add-trainer" onClick={() => onChange([...value, { item: items[0]?.key || "potion", quantity: 1 }])}>
                    <Plus size={16} aria-hidden="true" /> Añadir objeto
                </button>}
        </>
    );
};

/** Etiqueta de estado de algo de la lista. */
const status = (x) => [x.custom ? "nuevo" : x.modified ? "cambiado" : null, x.removed || x.disabled ? "fuera" : null]
    .filter(Boolean).map((s) => <em key={s} className="story-tag">{s}</em>);

/** Guardar / copiar / deshacer o borrar, al pie de cada formulario. */
const Actions = ({ item, isNew, busy, onCopy, onRemove, undoLabel = "Volver a como era" }) => (
    <div className="settings-save">
        {!isNew && onCopy && <button type="button" className="btn-ghost" onClick={onCopy}><Copy size={16} aria-hidden="true" /> Copiar como nuevo</button>}
        {!isNew && item && (item.custom || item.modified) &&
            <button type="button" className={item.custom ? "btn-danger" : "btn-ghost"} disabled={busy} onClick={onRemove}>
                {item.custom ? <><Trash2 size={16} aria-hidden="true" /> Borrar</> : <><RotateCcw size={16} aria-hidden="true" /> {undoLabel}</>}
            </button>}
        <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar</button>
    </div>
);

/** Lógica de lista + formulario de una sección (crear, guardar, deshacer/borrar). */
const useSection = (section, list, setStory, toForm, empty) => {
    const confirm = useConfirm();
    const [selected, setSelected] = useState(null); // clave, o "new"
    const [form, setForm] = useState(null);
    const [run, busy] = useAction();
    const current = useMemo(() => list.find((x) => (x.key || x.id) === selected) || null, [list, selected]);
    useEffect(() => { if (current) setForm(toForm(current)); }, [current]); // eslint-disable-line react-hooks/exhaustive-deps
    const startNew = (from = null) => { setSelected("new"); setForm(from ? { ...toForm(from), name: from.name ? `${from.name} (copia)` : undefined, removed: false, disabled: false } : empty()); };
    const save = async () => {
        if (selected === "new") {
            const res = await run(adminApi.createStory(section, form), "Creado");
            if (res) { setStory(res); setSelected(res.key); }
            return;
        }
        const res = await run(adminApi.updateStory(section, selected, form), "Guardado");
        if (res) setStory(res);
    };
    const remove = async (name) => {
        const custom = current?.custom || section === "letters";
        const title = custom ? `¿Borrar ${name}?` : `¿Volver a como era ${name}? Se pierden los cambios.`;
        if (!(await confirm({ title, confirmLabel: custom ? "Borrar" : "Volver a como era", danger: true }))) return;
        const res = await run(adminApi.deleteStory(section, selected), custom ? "Borrado" : "Vuelve a como era");
        if (res) { setStory(res); if (custom) { setSelected(null); setForm(null); } }
    };
    return { selected, setSelected, form, setForm, current, startNew, save, remove, busy };
};

// --- Historias de los encargos --------------------------------------------------------------------------

const ZONES = [["at", "Donde te lo piden"], ["a", "Zona A (cerca)"], ["b", "Zona B (3 medallas)"], ["c", "Zona C (5 medallas)"]];
const SPEAKERS = [["", "Quien te lo pide"], ["n1", "Secundario 1"], ["n2", "Secundario 2"], ["none", "Nadie (se cuenta)"]];
const NEEDS = [["", "Nada"], ["t", "Pokemon del tipo {t}"], ["u", "Pokemon del tipo {u}"], ["v", "Pokemon del tipo {v}"]];
const emptyStep = () => ({ zone: "at", npc: "", needs: "", hint: "", text: "" });
const emptyChapter = () => ({ title: "", offer: "", thanks: "", outro: "", steps: [emptyStep()] });
const arcForm = (a) => ({
    name: a.name, disabled: Boolean(a.disabled),
    chapters: a.chapters.map((c) => ({
        title: c.title || "", offer: c.offer || "", thanks: c.thanks || "", outro: c.outro || "",
        steps: c.steps.map((s) => ({ zone: s.zone || "at", npc: s.npc || "", needs: s.needs || "", hint: s.hint || "", text: s.text || "" })),
    })),
});

const PlaceholderHelp = () => (
    <details className="story-help">
        <summary>Qué se puede escribir entre llaves</summary>
        <ul className="muted small">
            <li><code>{"{player}"}</code> el jugador · <code>{"{pokemon}"}</code> el pokemon de su equipo que cumple el paso</li>
            <li><code>{"{giver}"}</code> quien te lo pide · <code>{"{o}"}</code> «o» o «a» según sea chico o chica («contentísim{"{o}"}»)</li>
            <li><code>{"{n1}"}</code> <code>{"{n2}"}</code> los secundarios (van en minúscula: «el pescador Anselmo»; al empezar frase se pone mayúscula sola)</li>
            <li><code>{"{at}"}</code> o <code>{"{home}"}</code> donde vive quien te lo pide · <code>{"{a}"}</code> otra zona cerca · <code>{"{b}"}</code> una de 3 medallas · <code>{"{c}"}</code> una de 5</li>
            <li><code>{"{t}"}</code> el tipo de toda la historia · <code>{"{u}"}</code> <code>{"{v}"}</code> otros dos tipos de cada capítulo · <code>{"{region}"}</code> la región</li>
        </ul>
        <p className="muted small">A cada jugador, al empezar la partida, le toca una historia por región con protagonista, secundarios, zonas y tipos al azar. Los capítulos se piden con 0, 3 y 5 medallas de la región. Los cambios de texto también se ven en las partidas en curso.</p>
    </details>
);

const Arcs = ({ story, setStory }) => {
    const s = useSection("arcs", story.arcs, setStory, arcForm, () => ({ name: "", disabled: false, chapters: [emptyChapter(), emptyChapter(), emptyChapter()] }));
    const { form, setForm } = s;
    const setChapter = (i, changes) => setForm((f) => ({ ...f, chapters: f.chapters.map((c, j) => (j === i ? { ...c, ...changes } : c)) }));
    const setStep = (i, k, changes) => setChapter(i, { steps: form.chapters[i].steps.map((st, j) => (j === k ? { ...st, ...changes } : st)) });

    return (
        <>
            <section className="panel admin-form">
                <h2><BookOpen size={20} aria-hidden="true" /> Historias de los encargos</h2>
                <PlaceholderHelp />
                <div className="type-list">
                    {story.arcs.map((a) => (
                        <button key={a.key} type="button" className={"chip-toggle" + (s.selected === a.key ? " active" : "")} onClick={() => s.setSelected(a.key)}>
                            {a.name}{status(a)} <small className="muted">({a.used})</small>
                        </button>
                    ))}
                    <button type="button" className="btn-ghost" onClick={() => s.startNew()}><Plus size={16} aria-hidden="true" /> Nueva historia</button>
                </div>
                <p className="muted small">Entre paréntesis, cuántas partidas la tienen.</p>
            </section>

            {form &&
                <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); s.save(); }}>
                    <div className="form-grid">
                        <Field label="Nombre (solo para el panel)">
                            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={40} required />
                        </Field>
                        <label className="check-row">
                            <input type="checkbox" checked={!form.disabled} onChange={(e) => setForm({ ...form, disabled: !e.target.checked })} />
                            Sale en las partidas nuevas
                        </label>
                    </div>
                    {form.chapters.map((c, i) => (
                        <fieldset key={i} className="story-chapter">
                            <legend>Capítulo {i + 1} <small className="muted">· con {[0, 3, 5][i]} medallas</small></legend>
                            <Field label="Título" wide>
                                <input type="text" value={c.title} onChange={(e) => setChapter(i, { title: e.target.value })} maxLength={60} required />
                            </Field>
                            <Field label="Lo que te piden" hint="Un globo por párrafo (separados por una línea en blanco)" wide>
                                <textarea rows={4} value={c.offer} onChange={(e) => setChapter(i, { offer: e.target.value })} />
                            </Field>
                            <ol className="story-steps">
                                {c.steps.map((st, k) => (
                                    <li key={k}>
                                        <div className="story-step__head">
                                            <strong>Paso {k + 1}</strong>
                                            {c.steps.length > 1 &&
                                                <button type="button" className="btn-ghost" onClick={() => setChapter(i, { steps: c.steps.filter((_, j) => j !== k) })} aria-label="Quitar paso"><X size={16} /></button>}
                                        </div>
                                        <div className="form-grid">
                                            <Field label="Dónde">
                                                <select value={st.zone} onChange={(e) => setStep(i, k, { zone: e.target.value })}>
                                                    {ZONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                                </select>
                                            </Field>
                                            <Field label="Quién habla">
                                                <select value={st.npc} onChange={(e) => setStep(i, k, { npc: e.target.value })}>
                                                    {SPEAKERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                                </select>
                                            </Field>
                                            <Field label="Hace falta">
                                                <select value={st.needs} onChange={(e) => setStep(i, k, { needs: e.target.value })}>
                                                    {NEEDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                                </select>
                                            </Field>
                                        </div>
                                        <Field label="Lo que pone el Diario" wide>
                                            <input type="text" value={st.hint} onChange={(e) => setStep(i, k, { hint: e.target.value })} maxLength={240} required />
                                        </Field>
                                        <Field label="Lo que dicen al hacerlo" wide>
                                            <textarea rows={2} value={st.text} onChange={(e) => setStep(i, k, { text: e.target.value })} />
                                        </Field>
                                    </li>
                                ))}
                            </ol>
                            {c.steps.length < 4 &&
                                <button type="button" className="btn-ghost add-trainer" onClick={() => setChapter(i, { steps: [...c.steps, emptyStep()] })}>
                                    <Plus size={16} aria-hidden="true" /> Añadir paso
                                </button>}
                            <div className="form-grid">
                                <Field label="Las gracias de quien te lo pidió" hint="Opcional: al terminar">
                                    <textarea rows={2} value={c.thanks} onChange={(e) => setChapter(i, { thanks: e.target.value })} />
                                </Field>
                                <Field label="Lo que pasa después" hint="Opcional: se cuenta al final">
                                    <textarea rows={2} value={c.outro} onChange={(e) => setChapter(i, { outro: e.target.value })} />
                                </Field>
                            </div>
                        </fieldset>
                    ))}
                    <Actions item={s.current} isNew={s.selected === "new"} busy={s.busy} onCopy={() => s.startNew(s.current)} onRemove={() => s.remove(s.current?.name)} />
                </form>}
        </>
    );
};

// --- Protagonistas y secundarios ------------------------------------------------------------------------

const personForm = (p) => ({ name: p.name, sprite: p.sprite, f: Boolean(p.f), removed: Boolean(p.removed) });

const PeopleList = ({ section, title, hint, list, setStory, appearances, female }) => {
    const s = useSection(section, list, setStory, personForm, () => ({ name: "", sprite: appearances[0]?.key || "youngster", f: false, removed: false }));
    const { form, setForm } = s;
    return (
        <section className="panel admin-form">
            <h2><Users size={20} aria-hidden="true" /> {title}</h2>
            <p className="muted small">{hint}</p>
            <div className="type-list">
                {list.map((p) => (
                    <button key={p.key} type="button" className={"chip-toggle" + (s.selected === p.key ? " active" : "")} onClick={() => s.setSelected(p.key)}>
                        <TrainerSprite sprite={p.sprite} size={24} /> {p.name}{status(p)} <small className="muted">({p.used})</small>
                    </button>
                ))}
                <button type="button" className="btn-ghost" onClick={() => s.startNew()}><Plus size={16} aria-hidden="true" /> Nuevo</button>
            </div>
            {form &&
                <form className="story-person" onSubmit={(e) => { e.preventDefault(); s.save(); }}>
                    <div className="form-grid">
                        <Field label="Nombre" hint={female ? null : "Con el artículo: «el pescador Anselmo», «la doctora Paz»"}>
                            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={40} required />
                        </Field>
                        <Field label="Aspecto">
                            <SpritePick value={form.sprite} onChange={(sprite) => setForm({ ...form, sprite })} appearances={appearances} />
                        </Field>
                        {female &&
                            <label className="check-row">
                                <input type="checkbox" checked={form.f} onChange={(e) => setForm({ ...form, f: e.target.checked })} /> Es chica (para concordar los textos)
                            </label>}
                        <label className="check-row">
                            <input type="checkbox" checked={!form.removed} onChange={(e) => setForm({ ...form, removed: !e.target.checked })} /> Sale en las partidas nuevas
                        </label>
                    </div>
                    <Actions item={s.current} isNew={s.selected === "new"} busy={s.busy} onRemove={() => s.remove(s.current?.name)} />
                </form>}
        </section>
    );
};

const People = ({ story, setStory, appearances }) => (
    <>
        <PeopleList section="characters" title="Protagonistas" female list={story.characters} setStory={setStory} appearances={appearances}
            hint="Quien te pide los encargos de una región ({giver}). Entre paréntesis, cuántas partidas lo tienen. Quitarlo de las partidas nuevas no lo saca de las que ya lo tienen." />
        <PeopleList section="npcs" title="Secundarios" list={story.npcs} setStory={setStory} appearances={appearances}
            hint="Con quien hablas en los pasos ({n1} y {n2}). Se escriben en minúscula y con artículo." />
    </>
);

// --- Cartas ---------------------------------------------------------------------------------------------

const KIND_LABELS = { all: "A todos, en cuanto abran el Diario", badges: "Con este número de medallas (de cualquier región)", champions: "Con este número de Ligas ganadas" };
const letterForm = (l) => ({
    from: { name: l.from?.name || "", sprite: l.from?.sprite || null }, subject: l.subject || "", body: l.body || "",
    items: (l.items || []).map((i) => ({ ...i })), when: { kind: l.when?.kind || "all", count: l.when?.count || 1 },
    since: l.since ? l.since.slice(0, 10) : "",
});

const LetterFields = ({ form, setForm, appearances }) => (
    <>
        <div className="form-grid">
            <Field label="Quién la manda">
                <input type="text" value={form.from.name} onChange={(e) => setForm({ ...form, from: { ...form.from, name: e.target.value } })} maxLength={40} required />
            </Field>
            <Field label="Aspecto">
                <SpritePick value={form.from.sprite} onChange={(sprite) => setForm({ ...form, from: { ...form.from, sprite } })} appearances={appearances} allowNone />
            </Field>
            <Field label="Asunto">
                <input type="text" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} maxLength={80} required />
            </Field>
        </div>
        <Field label="Texto" hint="{player}: el jugador · {rival}: su rival. Párrafos separados por una línea en blanco" wide>
            <textarea rows={8} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        </Field>
        <p className="muted small">Adjuntos (se recogen al abrirla):</p>
        <ItemList value={form.items} onChange={(items) => setForm({ ...form, items })} />
    </>
);

const Letters = ({ story, setStory, appearances }) => {
    // Listas estables entre renders (si no, el formulario se reiniciaría al escribir)
    const editable = useMemo(() => story.mail.filter((m) => m.editable).map((m) => ({ ...m, key: m.id })), [story.mail]);
    const fixed = story.mail.filter((m) => !m.editable);
    const panelLetters = useMemo(() => story.letters.map((l) => ({ ...l, key: l.id })), [story.letters]);
    const mail = useSection("mail", editable, setStory, letterForm, () => null);
    const letters = useSection("letters", panelLetters, setStory, letterForm,
        () => ({ ...letterForm({}), from: { name: "", sprite: null } }));

    return (
        <>
            <section className="panel admin-form">
                <h2><Mail size={20} aria-hidden="true" /> Cartas nuevas</h2>
                <p className="muted small">Llegan al Diario de cada jugador cuando cumple la condición (y desde la fecha, si pones una). Quien ya la ha recibido la conserva aunque la cambies o la borres.</p>
                <div className="type-list">
                    {story.letters.map((l) => (
                        <button key={l.id} type="button" className={"chip-toggle" + (letters.selected === l.id ? " active" : "")} onClick={() => letters.setSelected(l.id)}>{l.subject}</button>
                    ))}
                    <button type="button" className="btn-ghost" onClick={() => letters.startNew()}><Plus size={16} aria-hidden="true" /> Nueva carta</button>
                </div>
                {letters.form &&
                    <form onSubmit={(e) => { e.preventDefault(); letters.save(); }}>
                        <LetterFields form={letters.form} setForm={letters.setForm} appearances={appearances} />
                        <div className="form-grid">
                            <Field label="Cuándo llega">
                                <select value={letters.form.when.kind} onChange={(e) => letters.setForm({ ...letters.form, when: { ...letters.form.when, kind: e.target.value } })}>
                                    {story.letterKinds.map((k) => <option key={k} value={k}>{KIND_LABELS[k] || k}</option>)}
                                </select>
                            </Field>
                            {letters.form.when.kind !== "all" &&
                                <Field label="Cuántas">
                                    <NumberInput value={letters.form.when.count} min={1} max={50} onChange={(count) => letters.setForm({ ...letters.form, when: { ...letters.form.when, count } })} />
                                </Field>}
                            <Field label="Desde" hint="Vacío: ya">
                                <input type="date" value={letters.form.since} onChange={(e) => letters.setForm({ ...letters.form, since: e.target.value })} />
                            </Field>
                        </div>
                        <Actions item={letters.selected === "new" ? null : { custom: true }} isNew={letters.selected === "new"} busy={letters.busy}
                            onRemove={() => letters.remove(`la carta «${letters.current?.subject}»`)} />
                    </form>}
            </section>

            <section className="panel admin-form">
                <h2><Mail size={20} aria-hidden="true" /> Cartas de la aventura</h2>
                <p className="muted small">Llegan solas cuando pasa algo en la partida. Puedes cambiar su texto, quién la manda y los adjuntos (no cuándo llega).</p>
                <div className="type-list">
                    {editable.map((m) => (
                        <button key={m.id} type="button" className={"chip-toggle" + (mail.selected === m.id ? " active" : "")} onClick={() => mail.setSelected(m.id)}>
                            {m.subject}{m.modified && <em className="story-tag">cambiada</em>}
                        </button>
                    ))}
                </div>
                {mail.form &&
                    <form onSubmit={(e) => { e.preventDefault(); mail.save(); }}>
                        <LetterFields form={mail.form} setForm={mail.setForm} appearances={appearances} />
                        <Actions item={mail.current} isNew={false} busy={mail.busy} onRemove={() => mail.remove(`la carta «${mail.current?.original?.subject}»`)} />
                    </form>}
                <p className="muted small">Se escriben solas (cambian según la región, el rival o lo que haya hecho el jugador): {fixed.map((m) => m.subject).join(" · ")}.</p>
            </section>
        </>
    );
};

// --- Rumores --------------------------------------------------------------------------------------------

const TIMES = [["day", "Si solo sale de día"], ["night", "Si solo sale de noche"], ["any", "Si sale a cualquier hora"]];

const Rumors = ({ story, setStory }) => {
    const confirm = useConfirm();
    const [run, busy] = useAction();
    const toForm = (r) => Object.fromEntries(TIMES.map(([t]) => [t, (r[t] || []).join("\n")]));
    const [form, setForm] = useState(() => toForm(story.rumors));
    const save = async () => {
        const res = await run(adminApi.saveRumors(form), "Frases guardadas");
        if (res) { setStory(res); setForm(toForm(res.rumors)); }
    };
    const reset = async () => {
        if (!(await confirm({ title: "¿Volver a las frases de siempre?", confirmLabel: "Volver", danger: true }))) return;
        const res = await run(adminApi.resetRumors(), "Vuelven las de siempre");
        if (res) { setStory(res); setForm(toForm(res.rumors)); }
    };
    return (
        <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <h2><MessageCircle size={20} aria-hidden="true" /> Lo que te cuentan en los rumores</h2>
            <p className="muted small">Al explorar, alguien te cuenta que ha visto un pokemon poco común en la zona. Se elige una frase al azar según la hora a la que sale. Escribe <code>{"{species}"}</code> donde va el pokemon.</p>
            {TIMES.map(([t, label]) => (
                <Field key={t} label={`${label} · ${form[t].split("\n").filter((l) => l.trim()).length} frases`} hint="Una por línea" wide>
                    <textarea rows={5} className="lines-editor" value={form[t]} onChange={(e) => setForm({ ...form, [t]: e.target.value })} />
                </Field>
            ))}
            <div className="settings-save">
                {story.rumors.modified && <button type="button" className="btn-ghost" disabled={busy} onClick={reset}><RotateCcw size={16} aria-hidden="true" /> Volver a las de siempre</button>}
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar</button>
            </div>
        </form>
    );
};

export default AdminStory;

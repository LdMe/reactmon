import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CalendarDays, PartyPopper, Plus, Repeat, Save, Store, Trash2, X } from "lucide-react";
import { typeLabel } from "../../components/types/Type";
import adminApi from "../../utils/api/admin";
import { useAction, useAdmin, speciesLabel } from "./adminUtils";
import { ConfirmButton, EmptyDetail, Field, MasterDetail, NumberInput } from "./ui";
import SpeciesPicker from "./SpeciesPicker";

const MULTIPLIERS = [
    { key: "xp", label: "Experiencia" },
    { key: "money", label: "Dinero" },
    { key: "capture", label: "Captura" },
    { key: "shiny", label: "Shiny" },
];

const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
// Lunes primero en el formulario
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const TYPES = ["normal", "fire", "water", "grass", "electric", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel"];
const KINDS = [["once", "Una vez (fechas)"], ["weekly", "Cada semana"], ["yearly", "Cada año (temporada)"]];
// Los recurrentes sin límite de fechas se guardan con estas (no se enseñan)
const isOpenDate = (date) => { const y = new Date(date).getUTCFullYear(); return y <= 2020 || y >= 2100; };
const mmdd = (value) => { if (!value) return ""; const [m, d] = value.split("-").map(Number); return `${d} ${MONTHS[m - 1]}`; };

/** Cuándo toca un evento, en pocas palabras (para la lista). */
const whenOf = (e) => {
    const r = e.recurrence || {};
    if (r.kind === "weekly") {
        const days = WEEK_ORDER.filter((d) => r.days?.includes(d)).map((d) => WEEKDAYS[d].toLowerCase());
        return `Cada ${days.join(", ")}`;
    }
    if (r.kind === "yearly") return `Cada año, ${mmdd(r.from)} → ${mmdd(r.to)}`;
    const f = (d) => new Date(d).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
    return `${f(e.start)} → ${f(e.end)}`;
};

/** Date -> valor de <input type="datetime-local"> en hora local. */
const toLocal = (date) => {
    const d = new Date(date);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const newEvent = () => {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 1);
    const end = new Date(start.getTime() + 48 * 3600e3);
    return {
        name: "", description: "", start: toLocal(start), end: toLocal(end), enabled: true,
        recurrence: { kind: "once", days: [], from: "", to: "" },
        multipliers: { xp: 1, money: 1, capture: 1, shiny: 1 }, zones: [], species: [], speciesBoost: 3, types: [], typeBoost: 2, rotateTypes: 0, shopItems: [],
    };
};
const fromEvent = (event) => {
    const recurrence = { kind: "once", days: [], from: "", to: "", ...(event.recurrence || {}) };
    const open = recurrence.kind !== "once";
    return {
        shopItems: [], types: [], typeBoost: 2, rotateTypes: 0, enabled: true, ...event, recurrence: { ...recurrence, from: recurrence.from || "", to: recurrence.to || "" },
        start: open && isOpenDate(event.start) ? "" : toLocal(event.start),
        end: open && isOpenDate(event.end) ? "" : toLocal(event.end),
    };
};

const statusOf = (event, now = Date.now()) => {
    if (event.enabled === false) return "off";
    if (new Date(event.end) < now) return "past";
    if ((event.recurrence?.kind || "once") !== "once") return "recurring";
    return new Date(event.start) <= now ? "active" : "future";
};
const STATUS_LABEL = { past: "Terminado", active: "En curso", future: "Programado", recurring: "Se repite", off: "Apagado" };

const EventForm = ({ event, onSaved }) => {
    const { data } = useAdmin();
    const [form, setForm] = useState(event ? fromEvent(event) : newEvent());
    const [newItem, setNewItem] = useState("");
    const items = data.items || [];
    const itemByKey = Object.fromEntries(items.map((i) => [i.key, i]));
    // Precio sugerido: el de la tienda ×1,5 (como la oferta del día), redondeado a la centena
    const suggestedPrice = (item) => Math.max(100, Math.ceil(((item?.price || 1000) * 1.5) / 100) * 100);
    const addShopItem = () => {
        const item = itemByKey[newItem];
        if (!item || form.shopItems.some((s) => s.item === newItem)) return;
        set("shopItems")([...form.shopItems, { item: newItem, price: suggestedPrice(item), limit: 1 }]);
        setNewItem("");
    };
    const setShopItem = (key, patch) => set("shopItems")(form.shopItems.map((s) => (s.item === key ? { ...s, ...patch } : s)));
    const [run, busy] = useAction();
    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const toggleZone = (name) => set("zones")(form.zones.includes(name) ? form.zones.filter((z) => z !== name) : [...form.zones, name]);
    const toggleType = (t) => set("types")(form.types.includes(t) ? form.types.filter((x) => x !== t) : [...form.types, t]);
    const setRecurrence = (patch) => set("recurrence")({ ...form.recurrence, ...patch });
    const toggleDay = (d) => setRecurrence({ days: form.recurrence.days.includes(d) ? form.recurrence.days.filter((x) => x !== d) : [...form.recurrence.days, d] });
    const once = form.recurrence.kind === "once";
    const toggleSpecies = (s) => set("species")(form.species.includes(s.name) ? form.species.filter((n) => n !== s.name) : [...form.species, s.name]);

    const save = async () => {
        const iso = (value) => (value ? new Date(value).toISOString() : null);
        const body = { ...form, start: iso(form.start), end: iso(form.end) };
        const list = await run(event ? adminApi.updateEvent(event._id, body) : adminApi.createEvent(body), event ? "Evento guardado" : "Evento creado");
        if (list) onSaved(list, form.name);
    };
    const remove = async () => {
        const list = await run(adminApi.deleteEvent(event._id), "Evento borrado");
        if (list) onSaved(list, null);
    };

    return (
        <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <h2 className="admin-form__title"><PartyPopper size={22} aria-hidden="true" /> {form.name || "Evento nuevo"}</h2>
            <fieldset>
                <legend>Datos</legend>
                <div className="form-grid">
                    <Field label="Nombre"><input type="text" value={form.name} onChange={(e) => set("name")(e.target.value)} required maxLength={60} /></Field>
                    <Field label="Activo" hint="Apagado no hace nada ni se anuncia">
                        <label className="check-row"><input type="checkbox" checked={form.enabled !== false} onChange={(e) => set("enabled")(e.target.checked)} /> Encendido</label>
                    </Field>
                    <Field label="Descripción" wide hint="Se muestra a los jugadores en el mapa">
                        <textarea rows={2} value={form.description} onChange={(e) => set("description")(e.target.value)} maxLength={300} />
                    </Field>
                </div>
            </fieldset>
            <fieldset>
                <legend>Cuándo</legend>
                <div className="form-grid">
                    <Field label="Se repite">
                        <select value={form.recurrence.kind} onChange={(e) => setRecurrence({ kind: e.target.value })}>
                            {KINDS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </select>
                    </Field>
                    {form.recurrence.kind === "yearly" && <>
                        <Field label="Desde (MM-DD)" hint="Ej.: 10-25 (25 de octubre)">
                            <input type="text" value={form.recurrence.from} onChange={(e) => setRecurrence({ from: e.target.value })} placeholder="10-25" pattern="\d{2}-\d{2}" required />
                        </Field>
                        <Field label="Hasta (MM-DD)" hint="Incluido. Puede ser del año siguiente (12-20 → 01-06)">
                            <input type="text" value={form.recurrence.to} onChange={(e) => setRecurrence({ to: e.target.value })} placeholder="11-02" pattern="\d{2}-\d{2}" required />
                        </Field>
                    </>}
                    <Field label={once ? "Empieza" : "Válido desde"} hint={once ? undefined : "Opcional: vacío = desde ya"}>
                        <input type="datetime-local" value={form.start} onChange={(e) => set("start")(e.target.value)} required={once} />
                    </Field>
                    <Field label={once ? "Termina" : "Válido hasta"} hint={once ? undefined : "Opcional: vacío = para siempre"}>
                        <input type="datetime-local" value={form.end} onChange={(e) => set("end")(e.target.value)} required={once} />
                    </Field>
                </div>
                {form.recurrence.kind === "weekly" &&
                    <div className="generation-toggles" role="group" aria-label="Días de la semana">
                        <span className="admin-field__label">Días (el día entero, hora de Madrid)</span>
                        {WEEK_ORDER.map((d) => (
                            <label key={d} className="check-row">
                                <input type="checkbox" checked={form.recurrence.days.includes(d)} onChange={() => toggleDay(d)} /> {WEEKDAYS[d]}
                            </label>
                        ))}
                    </div>}
            </fieldset>
            <fieldset>
                <legend>Multiplicadores</legend>
                <div className="form-grid">
                    {MULTIPLIERS.map(({ key, label }) => (
                        <Field key={key} label={`${label} ×`} hint="1 = normal">
                            <NumberInput value={form.multipliers[key]} min={0.1} max={20} step={0.1}
                                onChange={(v) => set("multipliers")({ ...form.multipliers, [key]: v })} />
                        </Field>
                    ))}
                </div>
            </fieldset>
            <fieldset>
                <legend>Pokémon del evento</legend>
                <p className="muted small">Salen además de los de la zona (aunque sean de otra generación) y con más probabilidad.</p>
                <div className="form-grid">
                    <Field label="Cuánto más salen ×" hint="Sobre su rareza">
                        <NumberInput value={form.speciesBoost} min={0.1} max={20} step={0.5} onChange={set("speciesBoost")} />
                    </Field>
                </div>
                <div className="form-grid">
                    <Field label="Tipos: cuánto más salen ×" hint="Los de los tipos marcados, en las zonas del evento">
                        <NumberInput value={form.typeBoost} min={0.1} max={20} step={0.5} onChange={set("typeBoost")} />
                    </Field>
                    <Field label="Tipos por día" hint="0 = todos los marcados a la vez. 1 o más = cada día que toca, solo esos, rotando entre los marcados (igual para todos)">
                        <NumberInput value={form.rotateTypes} min={0} max={17} step={1} onChange={set("rotateTypes")} />
                    </Field>
                </div>
                <div className="generation-toggles" role="group" aria-label="Tipos del evento">
                    <span className="admin-field__label">
                        {form.rotateTypes > 0 ? `Tipos posibles (${form.rotateTypes} cada día)` : "Tipos que salen más"} {form.types.length === 0 && <small className="muted">(ninguno)</small>}
                    </span>
                    {TYPES.map((t) => (
                        <label key={t} className="check-row">
                            <input type="checkbox" checked={form.types.includes(t)} onChange={() => toggleType(t)} /> {typeLabel(t)}
                        </label>
                    ))}
                </div>
                <div className="generation-toggles" role="group" aria-label="Zonas del evento">
                    <span className="admin-field__label">Zonas {form.zones.length === 0 && <small className="muted">(todas)</small>}</span>
                    {(data.zones || []).map((z) => (
                        <label key={z._id} className="check-row">
                            <input type="checkbox" checked={form.zones.includes(z.name)} onChange={() => toggleZone(z.name)} /> {z.name}
                        </label>
                    ))}
                </div>
                <div className="species-chips">
                    {form.species.map((name) => <span key={name} className="species-chip">{speciesLabel(name)}
                        <button type="button" className="btn-ghost" onClick={() => toggleSpecies({ name })} aria-label={`Quitar ${name}`}>×</button></span>)}
                </div>
                <details className="picker-details">
                    <summary>Elegir especies ({form.species.length})</summary>
                    <SpeciesPicker selected={form.species} onPick={toggleSpecies} />
                </details>
            </fieldset>
            <fieldset>
                <legend>Tienda del evento</legend>
                <p className="muted small">Productos estrella: se venden mientras dure el evento, aunque normalmente no estén a la venta (MT de gimnasio, Master Ball...). Si es uno de los de siempre, a menos precio sale como rebaja.</p>
                {form.shopItems.length > 0 &&
                    <ul className="event-shop">
                        {form.shopItems.map((entry) => {
                            const item = itemByKey[entry.item];
                            return (
                                <li key={entry.item} className="event-shop__row">
                                    <strong>{item?.name || entry.item}</strong>
                                    <Field label="Precio" hint={item ? `En la tienda: ${item.price}${item.enabled ? "" : " (no se vende)"}` : undefined}>
                                        <NumberInput value={entry.price} min={1} max={999999} onChange={(price) => setShopItem(entry.item, { price })} />
                                    </Field>
                                    <Field label="Por jugador" hint="0 = sin límite">
                                        <NumberInput value={entry.limit} min={0} max={99} onChange={(limit) => setShopItem(entry.item, { limit })} />
                                    </Field>
                                    <button type="button" className="btn-ghost" onClick={() => set("shopItems")(form.shopItems.filter((s) => s.item !== entry.item))} aria-label={`Quitar ${item?.name || entry.item}`}><X size={16} aria-hidden="true" /></button>
                                </li>
                            );
                        })}
                    </ul>}
                <div className="event-shop__add">
                    <select value={newItem} onChange={(e) => setNewItem(e.target.value)} aria-label="Objeto para la tienda del evento">
                        <option value="">Elige un objeto…</option>
                        {items.filter((i) => !form.shopItems.some((s) => s.item === i.key)).map((i) => <option key={i.key} value={i.key}>{i.name}</option>)}
                    </select>
                    <button type="button" className="btn-accent" onClick={addShopItem} disabled={!newItem}><Store size={16} aria-hidden="true" /> Añadir</button>
                </div>
            </fieldset>
            <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> {event ? "Guardar cambios" : "Crear evento"}</button>
                {event && <ConfirmButton onConfirm={remove} disabled={busy} icon={Trash2} confirmText="¿Borrar el evento?">Borrar evento</ConfirmButton>}
            </div>
        </form>
    );
};

/** Eventos programados: fines de semana de experiencia, pokemon especiales... */
const AdminEvents = () => {
    const [events, setEvents] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [creating, setCreating] = useState(false);
    const load = useCallback(() => adminApi.events().then((list) => Array.isArray(list) && setEvents(list)), []);
    useEffect(() => { load(); }, [load]);
    const selected = events.find((e) => e._id === selectedId) || null;

    const list = (
        <div className="panel admin-list">
            <div className="admin-section-head">
                <h2>Eventos <span className="chip">{events.length}</span></h2>
                <button type="button" className="btn-accent" onClick={() => { setCreating(true); setSelectedId(null); }}><Plus size={16} aria-hidden="true" /> Nuevo</button>
            </div>
            <ul>
                {events.map((e) => {
                    const status = statusOf(e);
                    return (
                        <li key={e._id} className={"admin-row" + (e._id === selectedId ? " active" : "")}>
                            <button type="button" className="admin-row__main" onClick={() => { setSelectedId(e._id); setCreating(false); }}>
                                <span className="admin-row__thumb icon">
                                    {status === "active" ? <PartyPopper size={20} aria-hidden="true" />
                                        : e.recurrence?.kind === "weekly" ? <Repeat size={20} aria-hidden="true" />
                                            : e.recurrence?.kind === "yearly" ? <CalendarDays size={20} aria-hidden="true" />
                                                : <CalendarClock size={20} aria-hidden="true" />}
                                </span>
                                <span className="admin-row__text">
                                    <strong>{e.name}</strong>
                                    <small>{STATUS_LABEL[status]} · {whenOf(e)}{e.rotateTypes > 0 && e.types?.length > e.rotateTypes ? ` · tipo rotando entre ${e.types.length}` : ""}</small>
                                </span>
                            </button>
                        </li>
                    );
                })}
                {events.length === 0 && <li className="muted">Todavía no hay eventos.</li>}
            </ul>
        </div>
    );

    const detail = creating || selected
        ? <EventForm key={selected?._id || "new"} event={creating ? null : selected}
            onSaved={(next, name) => {
                setEvents(next);
                setCreating(false);
                setSelectedId(name ? next.find((e) => e.name === name)?._id || null : null);
            }} />
        : <EmptyDetail icon={PartyPopper} title="Elige un evento" text="O crea uno: experiencia o dinero extra, más shiny, o pokemon especiales en algunas zonas. Pueden ser de unos días, de ciertos días de la semana (el lunes, el fin de semana...) o de una temporada que vuelve cada año (Halloween, Navidad...)." />;

    return <MasterDetail list={list} detail={detail} selected={Boolean(creating || selected)} onBack={() => { setSelectedId(null); setCreating(false); }} backLabel="Todos los eventos" />;
};

export default AdminEvents;

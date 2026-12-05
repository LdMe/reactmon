import { useCallback, useEffect, useState } from "react";
import { CalendarClock, PartyPopper, Plus, Save, Store, Trash2, X } from "lucide-react";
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
    return { name: "", description: "", start: toLocal(start), end: toLocal(end), multipliers: { xp: 1, money: 1, capture: 1, shiny: 1 }, zones: [], species: [], speciesBoost: 3, shopItems: [] };
};

const statusOf = (event, now = Date.now()) => (new Date(event.end) < now ? "past" : new Date(event.start) <= now ? "active" : "future");
const STATUS_LABEL = { past: "Terminado", active: "En curso", future: "Programado" };

const EventForm = ({ event, onSaved }) => {
    const { data } = useAdmin();
    const [form, setForm] = useState(event ? { shopItems: [], ...event, start: toLocal(event.start), end: toLocal(event.end) } : newEvent());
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
    const toggleSpecies = (s) => set("species")(form.species.includes(s.name) ? form.species.filter((n) => n !== s.name) : [...form.species, s.name]);

    const save = async () => {
        const body = { ...form, start: new Date(form.start).toISOString(), end: new Date(form.end).toISOString() };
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
                    <Field label="Empieza"><input type="datetime-local" value={form.start} onChange={(e) => set("start")(e.target.value)} required /></Field>
                    <Field label="Termina"><input type="datetime-local" value={form.end} onChange={(e) => set("end")(e.target.value)} required /></Field>
                    <Field label="Descripción" wide hint="Se muestra a los jugadores en el mapa">
                        <textarea rows={2} value={form.description} onChange={(e) => set("description")(e.target.value)} maxLength={300} />
                    </Field>
                </div>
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
                                <span className="admin-row__thumb icon">{status === "active" ? <PartyPopper size={20} aria-hidden="true" /> : <CalendarClock size={20} aria-hidden="true" />}</span>
                                <span className="admin-row__text">
                                    <strong>{e.name}</strong>
                                    <small>{STATUS_LABEL[status]} · {new Date(e.start).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })} → {new Date(e.end).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}</small>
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
        : <EmptyDetail icon={PartyPopper} title="Elige un evento" text="O crea uno: experiencia o dinero extra, más shiny, o pokemon especiales en algunas zonas durante unos días." />;

    return <MasterDetail list={list} detail={detail} selected={Boolean(creating || selected)} onBack={() => { setSelectedId(null); setCreating(false); }} backLabel="Todos los eventos" />;
};

export default AdminEvents;

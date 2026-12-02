import { useEffect, useState } from "react";
import { Coins, Gauge, RotateCcw, Save, Store, UserPlus } from "lucide-react";
import adminApi from "../../utils/api/admin";
import ItemIcon from "../game/ItemIcon";
import { useAction, useAdmin } from "./adminUtils";
import { Field, NumberInput } from "./ui";

const MULTIPLIERS = [
    { key: "xp", label: "Experiencia", hint: "Puntos de experiencia por combate" },
    { key: "money", label: "Dinero", hint: "Monedas por combate y premio de gimnasio" },
    { key: "capture", label: "Captura", hint: "Probabilidad de capturar con cualquier ball" },
];

/** Ajustes del juego: jugadores nuevos, progresión, multiplicadores y tienda. */
const AdminSettings = () => {
    const { data, reload } = useAdmin();
    const [form, setForm] = useState(null);
    const [run, busy] = useAction();
    const items = data.items || [];

    useEffect(() => {
        if (data.settings) setForm(structuredClone(data.settings));
    }, [data.settings]);

    if (!form) return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;

    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const setMultiplier = (key) => (value) => setForm((f) => ({ ...f, multipliers: { ...f.multipliers, [key]: value } }));
    const setStarting = (key, value) => setForm((f) => ({ ...f, startingItems: { ...f.startingItems, [key]: value } }));
    const shopOf = (item) => ({ price: item.price, enabled: true, ...(form.shop?.[item.key] || {}) });
    const setShop = (item, changes) => setForm((f) => ({ ...f, shop: { ...f.shop, [item.key]: { ...shopOf(item), ...changes } } }));

    const save = async () => {
        // Solo se guardan en la tienda los objetos que cambian respecto al catálogo
        const shop = Object.fromEntries(items
            .map((item) => [item.key, shopOf(item)])
            .filter(([key, entry]) => entry.enabled === false || entry.price !== items.find((i) => i.key === key).price));
        const saved = await run(adminApi.saveSettings({ ...form, shop }), "Ajustes guardados");
        if (saved) reload("settings");
    };

    return (
        <form className="admin-settings" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <section className="panel admin-form">
                <h2><UserPlus size={20} aria-hidden="true" /> Jugadores nuevos</h2>
                <p className="muted small">Se aplica al crear una cuenta y al reiniciar el progreso (Iron Man o desde el panel).</p>
                <div className="form-grid">
                    <Field label="Zona inicial">
                        <select value={form.startZone} onChange={(e) => set("startZone")(e.target.value)}>
                            {(data.zones || []).map((z) => <option key={z._id} value={z.name}>{z.name}</option>)}
                        </select>
                    </Field>
                    <Field label="Dinero inicial"><NumberInput value={form.startingMoney} onChange={set("startingMoney")} min={0} max={999999} /></Field>
                    <Field label="Nivel máximo inicial" hint="Hasta dónde suben sus pokemon antes de la primera medalla">
                        <NumberInput value={form.startingMaxLevel} onChange={set("startingMaxLevel")} min={1} max={100} />
                    </Field>
                </div>
                <h3>Objetos iniciales</h3>
                <div className="bag-grid">
                    {items.map((item) => (
                        <label key={item.key} className="bag-item">
                            <span className={"item-icon kind-" + item.kind}><ItemIcon kind={item.kind} size={20} /></span>
                            <span>{item.name}</span>
                            <NumberInput value={form.startingItems?.[item.key] || 0} min={0} max={99}
                                onChange={(n) => setStarting(item.key, Math.max(0, Math.min(99, Number(n) || 0)))} aria-label={`${item.name} al empezar`} />
                        </label>
                    ))}
                </div>
            </section>

            <section className="panel admin-form">
                <h2><Gauge size={20} aria-hidden="true" /> Progresión</h2>
                <div className="form-grid">
                    <Field label="Medallas para la Liga" hint="0 = una por cada zona con gimnasio">
                        <NumberInput value={form.leagueBadges ?? 0} onChange={set("leagueBadges")} min={0} max={50} />
                    </Field>
                    <Field label="Niveles por gimnasio" hint={`Al ganar un gimnasio de nivel N, el nivel máximo del jugador pasa a N + ${form.gymLevelBonus || 0}`}>
                        <NumberInput value={form.gymLevelBonus} onChange={set("gymLevelBonus")} min={0} max={100} />
                    </Field>
                    {MULTIPLIERS.map(({ key, label, hint }) => (
                        <Field key={key} label={`${label} ×`} hint={hint}>
                            <div className="multiplier">
                                <input type="range" min={0.1} max={5} step={0.1} value={form.multipliers[key]}
                                    onChange={(e) => setMultiplier(key)(Number(e.target.value))} aria-label={`${label} (deslizador)`} />
                                <NumberInput value={form.multipliers[key]} onChange={setMultiplier(key)} min={0.1} max={10} step={0.1} aria-label={label} />
                            </div>
                        </Field>
                    ))}
                </div>
                <div className="form-grid">
                    <Field label="Shiny (%)" hint="Probabilidad de que un salvaje salga shiny">
                        <NumberInput value={Math.round((form.shinyChance ?? 0.01) * 1000) / 10} min={0} max={100} step={0.1}
                            onChange={(v) => set("shinyChance")((Number(v) || 0) / 100)} />
                    </Field>
                </div>
                <button type="button" className="btn-ghost" onClick={() => set("multipliers")({ xp: 1, money: 1, capture: 1 })}>
                    <RotateCcw size={16} aria-hidden="true" /> Multiplicadores a ×1
                </button>
            </section>

            <section className="panel admin-form">
                <h2><Store size={20} aria-hidden="true" /> Tienda</h2>
                <p className="muted small">Precio y si se vende. Los jugadores pueden seguir usando lo que ya tengan.</p>
                <ul className="shop-admin">
                    {items.map((item) => {
                        const entry = shopOf(item);
                        return (
                            <li key={item.key} className={entry.enabled ? "" : "off"}>
                                <span className={"item-icon kind-" + item.kind}><ItemIcon kind={item.kind} size={20} /></span>
                                <span className="shop-admin__name"><strong>{item.name}</strong><small className="muted">{item.description}</small></span>
                                <label className="shop-admin__price">
                                    <Coins size={14} aria-hidden="true" />
                                    <NumberInput value={entry.price} min={0} max={999999} onChange={(price) => setShop(item, { price: Number(price) || 0 })} aria-label={`Precio de ${item.name}`} />
                                    {entry.price !== item.price && <small className="muted">antes {item.price}</small>}
                                </label>
                                <label className="switch">
                                    <input type="checkbox" checked={entry.enabled} onChange={(e) => setShop(item, { enabled: e.target.checked })} />
                                    <span>{entry.enabled ? "A la venta" : "No se vende"}</span>
                                </label>
                            </li>
                        );
                    })}
                </ul>
            </section>

            <div className="settings-save">
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar ajustes</button>
            </div>
        </form>
    );
};

export default AdminSettings;

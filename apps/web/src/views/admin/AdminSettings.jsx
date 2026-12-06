import { useEffect, useState } from "react";
import { Archive, Coins, Gauge, RotateCcw, Save, UserPlus } from "lucide-react";
import adminApi from "../../utils/api/admin";
import ItemIcon from "../game/ItemIcon";
import { useAction, useAdmin } from "./adminUtils";
import { Field, NumberInput } from "./ui";

/** Capacidad del PC (ver storage.js en la API) */
const PC_FIELDS = [
    { key: "base", label: "Huecos al empezar", min: 1, max: 1000 },
    { key: "perBadge", label: "Huecos por medalla", min: 0, max: 500 },
    { key: "maxFree", label: "Máximo gratis", hint: "Lo más que dan las medallas", min: 1, max: 2000 },
    { key: "boxSize", label: "Huecos por caja comprada", min: 1, max: 500 },
    { key: "maxBoxes", label: "Cajas a la venta", hint: "0 = no se pueden comprar", min: 0, max: 50 },
    { key: "boxPrice", label: "Precio de la primera caja", min: 0, max: 9999999 },
    { key: "priceGrowth", label: "Subida de precio por caja ×", hint: "2 = cada caja cuesta el doble que la anterior", min: 1, max: 10, step: 0.1 },
];

const MULTIPLIERS = [
    { key: "xp", label: "Experiencia", hint: "Puntos de experiencia por combate" },
    { key: "money", label: "Dinero", hint: "Monedas por combate y premio de gimnasio" },
    { key: "capture", label: "Captura", hint: "Probabilidad de capturar con cualquier ball" },
];

/** Ajustes del juego: jugadores nuevos, progresión y multiplicadores (la tienda tiene su pestaña). */
/**
 * `part`: qué parte se enseña (el panel las reparte en secciones):
 *   players      jugadores nuevos (zona, dinero, nivel y objetos iniciales)
 *   progression  medallas, niveles por gimnasio, multiplicadores y shiny
 *   prices       capacidad del PC y venta al sistema
 * Solo se guardan los ajustes de la parte que se ve (así no se pisa lo que se haya cambiado en otra pestaña).
 */
const PART_KEYS = {
    players: ["startZone", "startingMoney", "startingMaxLevel", "startingItems"],
    progression: ["leagueBadges", "gymLevelBonus", "multipliers", "shinyChance"],
    prices: ["pc", "economy"],
};
const AdminSettings = ({ part = "players" }) => {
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
    const setEconomy = (key) => (value) => setForm((f) => ({ ...f, economy: { ...f.economy, [key]: value } }));
    const setPc = (key) => (value) => setForm((f) => ({ ...f, pc: { ...f.pc, [key]: value } }));
    const setStarting = (key, value) => setForm((f) => ({ ...f, startingItems: { ...f.startingItems, [key]: value } }));

    const save = async () => {
        const changes = Object.fromEntries(PART_KEYS[part].filter((key) => form[key] !== undefined).map((key) => [key, form[key]]));
        const saved = await run(adminApi.saveSettings(changes), "Ajustes guardados");
        if (saved) reload("settings");
    };

    return (
        <form className="admin-settings" onSubmit={(e) => { e.preventDefault(); save(); }}>
            {part === "players" && <section className="panel admin-form">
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
                            <span className={"item-icon kind-" + item.kind}><ItemIcon item={item} size={20} /></span>
                            <span>{item.name}</span>
                            <NumberInput value={form.startingItems?.[item.key] || 0} min={0} max={99}
                                onChange={(n) => setStarting(item.key, Math.max(0, Math.min(99, Number(n) || 0)))} aria-label={`${item.name} al empezar`} />
                        </label>
                    ))}
                </div>
            </section>}

            {part === "progression" && <section className="panel admin-form">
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
            </section>}

            {part === "prices" && form.pc &&
                <section className="panel admin-form">
                    <h2><Archive size={20} aria-hidden="true" /> PC</h2>
                    <p className="muted small">
                        Capacidad = mín({form.pc.maxFree}, {form.pc.base} + {form.pc.perBadge} × medallas) + {form.pc.boxSize} × cajas compradas.
                        Con todas las cajas: hasta {form.pc.maxFree + form.pc.boxSize * form.pc.maxBoxes} pokemon.
                    </p>
                    <div className="form-grid">
                        {PC_FIELDS.map(({ key, label, hint, min, max, step }) => (
                            <Field key={key} label={label} hint={hint}>
                                <NumberInput value={form.pc[key]} onChange={setPc(key)} min={min} max={max} step={step} />
                            </Field>
                        ))}
                    </div>
                </section>}

            {part === "prices" && form.economy &&
                <section className="panel admin-form">
                    <h2><Coins size={20} aria-hidden="true" /> Venta al sistema</h2>
                    <p className="muted small">Lo que paga el juego al vender, en % del valor del pokemon (rareza × nivel × calidad × shiny) o del precio del objeto en la tienda.</p>
                    <div className="form-grid">
                        <Field label="Pokemon (%)" hint="50 = la mitad de su valor">
                            <NumberInput value={Math.round(form.economy.pokemonSellRate * 100)} min={0} max={100} onChange={(v) => setEconomy("pokemonSellRate")((Number(v) || 0) / 100)} />
                        </Field>
                        <Field label="Peso de la calidad" hint={`Con todas las stats en 1,25 vale ×${form.economy.qualityWeight ?? 4}; en 0,75, ×${(1 / (form.economy.qualityWeight ?? 4)).toFixed(2).replace(".", ",")}`}>
                            <NumberInput value={form.economy.qualityWeight ?? 4} min={1} max={10} step={0.5} onChange={setEconomy("qualityWeight")} />
                        </Field>
                        <Field label="Objetos (%)" hint="50 = la mitad del precio de la tienda">
                            <NumberInput value={Math.round(form.economy.itemSellRate * 100)} min={0} max={100} onChange={(v) => setEconomy("itemSellRate")((Number(v) || 0) / 100)} />
                        </Field>
                    </div>
                </section>}

            <div className="settings-save">
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar ajustes</button>
            </div>
        </form>
    );
};

export default AdminSettings;

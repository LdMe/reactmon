import { useEffect, useState } from "react";
import { Save, Store, History } from "lucide-react";
import adminApi from "../../utils/api/admin";
import { useAction, useAdmin } from "./adminUtils";
import { Field, NumberInput } from "./ui";
import { cap } from "../../utils/battleEvents";

/** Ajustes del mercado (ver market.js en la API): [clave, texto, ayuda, min, max, paso, en %]. */
const FIELDS = [
    ["valueScale", "Valor de mercado ×", "Sobre lo que paga el juego al venderle un pokemon: base de todos los precios del mercado", 0.1, 100, 0.5],
    ["systemOffers", "Ofertas del sistema por tanda", "0 = el mercado no pone pokemon a la venta", 0, 30, 1],
    ["systemPeriodHours", "Horas entre tandas", null, 1, 168, 1],
    ["systemDurationHours", "Horas que dura cada oferta", null, 1, 336, 1],
    ["systemMarkup", "Recargo del sistema ×", "Precio = valor × recargo", 0.5, 10, 0.1],
    ["systemMinLevel", "Nivel mínimo", null, 1, 100, 1],
    ["systemMaxLevel", "Nivel máximo", null, 1, 100, 1],
    ["commission", "Comisión (%)", "Lo que se queda el juego de cada venta entre jugadores", 0, 90, 1, true],
    ["minPriceRate", "Precio mínimo ×", "Respecto al valor del pokemon", 0, 10, 0.1],
    ["maxPriceRate", "Precio máximo ×", "Respecto al valor del pokemon", 0.1, 100, 0.1],
    ["maxListings", "Ofertas a la vez por jugador", null, 0, 50, 1],
    ["listingDays", "Días a la venta", null, 1, 30, 1],
    ["minBadges", "Medallas para vender", null, 0, 50, 1],
];
const STATUS = { open: "A la venta", sold: "Vendido", cancelled: "Retirado", expired: "Caducado" };

/** Mercado: ajustes y las últimas ofertas de jugadores (precio frente a valor, para detectar abusos). */
const AdminMarket = () => {
    const { data, reload } = useAdmin();
    const [form, setForm] = useState(null);
    const [history, setHistory] = useState(null);
    const [run, busy] = useAction();

    useEffect(() => { if (data.settings?.market) setForm({ ...data.settings.market }); }, [data.settings]);
    useEffect(() => { adminApi.market().then((res) => Array.isArray(res) && setHistory(res)); }, []);

    if (!form) return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;
    const set = (key, percent) => (value) => setForm((f) => ({ ...f, [key]: percent ? (Number(value) || 0) / 100 : value }));
    const save = async () => {
        const saved = await run(adminApi.saveSettings({ market: form }), "Mercado guardado");
        if (saved) reload("settings");
    };

    return (
        <div className="admin-settings">
            <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
                <h2><Store size={20} aria-hidden="true" /> Mercado</h2>
                <p className="muted small">Las ofertas del sistema son las mismas para todos y salen por tandas. Las de jugadores, entre el precio mínimo y el máximo según el valor del pokemon.</p>
                <div className="form-grid">
                    {FIELDS.map(([key, label, hint, min, max, step, percent]) => (
                        <Field key={key} label={label} hint={hint}>
                            <NumberInput value={percent ? Math.round(form[key] * 100) : form[key]} onChange={set(key, percent)} min={min} max={max} step={step} />
                        </Field>
                    ))}
                </div>
                <div className="settings-save">
                    <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar</button>
                </div>
            </form>

            <section className="panel admin-form">
                <h2><History size={20} aria-hidden="true" /> Últimas ventas de jugadores</h2>
                {!history ? <p className="muted">Cargando...</p> : history.length === 0 ? <p className="muted">Todavía no hay ninguna.</p> : (
                    <div className="table-scroll">
                        <table className="prize-table">
                            <thead><tr><th>Pokemon</th><th>Vende</th><th>Compra</th><th>Precio</th><th>× valor</th><th>Estado</th></tr></thead>
                            <tbody>
                                {history.map((l) => (
                                    <tr key={l._id} className={l.ratio >= 2.5 ? "warn" : ""}>
                                        <td>{cap(l.pokemon?.name)} Nv. {l.pokemon?.level}{l.pokemon?.shiny ? " ★" : ""}{l.pokemon?.grade ? ` (${l.pokemon.grade})` : ""}</td>
                                        <td>{l.seller}</td>
                                        <td>{l.buyer || "—"}</td>
                                        <td>{l.price}</td>
                                        <td>{l.ratio ?? "—"}</td>
                                        <td>{STATUS[l.status]}{l.soldAt ? ` · ${new Date(l.soldAt).toLocaleDateString()}` : ""}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className="muted small">En rojo, las vendidas a 2,5 veces su valor o más: si se repiten entre los mismos jugadores, puede ser alguien pasándose dinero entre cuentas.</p>
            </section>
        </div>
    );
};

export default AdminMarket;

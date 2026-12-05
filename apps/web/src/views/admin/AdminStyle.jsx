import { useEffect, useState } from "react";
import { Save, Shirt } from "lucide-react";
import adminApi from "../../utils/api/admin";
import { useAction, useAdmin } from "./adminUtils";
import { Field, NumberInput } from "./ui";
import TrainerSprite from "../../components/trainer/TrainerSprite";

const RARITIES = [["common", "Comunes"], ["rare", "Raros"], ["epic", "Épicos"]];

/**
 * Estilo (ver style.js en la API): precio de los aspectos por rareza, descuento del destacado del día
 * y, por aspecto, un precio propio o quitarlo de la venta. Los iniciales y los premios no se venden.
 */
const AdminStyle = () => {
    const { data, reload } = useAdmin();
    const [form, setForm] = useState(null);
    const [appearances, setAppearances] = useState([]);
    const [run, busy] = useAction();

    useEffect(() => { if (data.settings?.style) setForm(structuredClone(data.settings.style)); }, [data.settings]);
    useEffect(() => { adminApi.appearances().then((list) => Array.isArray(list) && setAppearances(list)); }, []);
    if (!form) return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;

    const setPrice = (rarity) => (value) => setForm((f) => ({ ...f, prices: { ...f.prices, [rarity]: value } }));
    const setItem = (key, changes) => setForm((f) => ({ ...f, items: { ...f.items, [key]: { ...(f.items[key] || {}), ...changes } } }));
    const save = async () => {
        const saved = await run(adminApi.saveSettings({ style: form }), "Estilo guardado");
        if (saved) reload("settings");
    };

    return (
        <form className="admin-settings" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <section className="panel admin-form">
                <h2><Shirt size={20} aria-hidden="true" /> Estilo</h2>
                <p className="muted small">Aspectos de entrenador que se compran en el Armario. Los protagonistas son gratis y los premios no se venden.</p>
                <div className="form-grid">
                    {RARITIES.map(([rarity, label]) => (
                        <Field key={rarity} label={`Precio: ${label.toLowerCase()}`}>
                            <NumberInput value={form.prices[rarity]} onChange={setPrice(rarity)} min={0} max={9999999} step={500} />
                        </Field>
                    ))}
                    <Field label="Descuento del destacado (%)" hint="Un aspecto raro o épico al día, el mismo para todos">
                        <NumberInput value={Math.round(form.featuredDiscount * 100)} min={0} max={90}
                            onChange={(v) => setForm((f) => ({ ...f, featuredDiscount: (Number(v) || 0) / 100 }))} />
                    </Field>
                </div>
            </section>

            {RARITIES.map(([rarity, label]) => (
                <section key={rarity} className="panel admin-form">
                    <h3>{label}</h3>
                    <div className="table-scroll">
                        <table className="prize-table">
                            <thead><tr><th></th><th>Aspecto</th><th>Precio propio</th><th>A la venta</th></tr></thead>
                            <tbody>
                                {appearances.filter((a) => a.rarity === rarity).map((a) => {
                                    const item = form.items[a.key] || {};
                                    return (
                                        <tr key={a.key}>
                                            <td><TrainerSprite sprite={a.key} size={40} /></td>
                                            <td>{a.name} <small className="muted">({a.key})</small></td>
                                            <td>
                                                <input type="number" min={0} value={item.price ?? ""} placeholder={String(form.prices[rarity])}
                                                    onChange={(e) => setItem(a.key, { price: e.target.value === "" ? undefined : Number(e.target.value) })} aria-label={`Precio de ${a.name}`} />
                                            </td>
                                            <td>
                                                <input type="checkbox" checked={item.forSale !== false} onChange={(e) => setItem(a.key, { forSale: e.target.checked })} aria-label={`${a.name} a la venta`} />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            ))}

            <div className="settings-save">
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar</button>
            </div>
        </form>
    );
};

export default AdminStyle;

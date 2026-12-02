import { useEffect, useMemo, useState } from "react";
import { Coins, Gift, Save, Target } from "lucide-react";
import adminApi from "../../utils/api/admin";
import { useAction, useUnsaved } from "./adminUtils";
import { Field, NumberInput } from "./ui";

/**
 * Misiones diarias: cuántas hay, cuántas a la vez y cuántas se pueden cambiar; y cada tipo de
 * misión (activo, cuánto sale, objetivo, dinero y probabilidad de objeto).
 */
const AdminMissions = () => {
    const [catalog, setCatalog] = useState(null);
    const [form, setForm] = useState(null);
    const [run, busy] = useAction();

    const toForm = (c) => ({
        dailyMax: c.dailyMax, active: c.active, rerolls: c.rerolls,
        kinds: Object.fromEntries(c.kindList.map(({ key, enabled, weight, min, max, money, itemChance }) => [key, { enabled, weight, min, max, money, itemChance }])),
    });
    useEffect(() => {
        adminApi.missions().then((c) => {
            if (c?.error) return;
            setCatalog(c);
            setForm(toForm(c));
        });
    }, []);
    const original = useMemo(() => (catalog ? toForm(catalog) : null), [catalog]);
    const dirty = useUnsaved(form, original);

    if (!form) return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;

    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const setKind = (key, changes) => setForm((f) => ({ ...f, kinds: { ...f.kinds, [key]: { ...f.kinds[key], ...changes } } }));
    const totalWeight = Object.values(form.kinds).filter((k) => k.enabled).reduce((sum, k) => sum + (Number(k.weight) || 0), 0) || 1;

    const save = async () => {
        const saved = await run(adminApi.saveMissions(form), "Misiones guardadas");
        if (saved) {
            setCatalog(saved);
            setForm(toForm(saved));
        }
    };

    return (
        <form className="admin-settings" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <section className="panel admin-form">
                <h2><Target size={20} aria-hidden="true" /> Misiones del día</h2>
                <p className="muted small">
                    Cada jugador tiene unas pocas misiones a la vez. Al cobrar una sale otra, hasta el máximo del día; las siguientes
                    piden algo más y pagan más. Las que no le convengan las puede cambiar por otras con los cambios del día.
                    Los cambios se aplican a las misiones que salgan a partir de ahora.
                </p>
                <div className="form-grid">
                    <Field label="Misiones al día" hint="Contando las ya completadas">
                        <NumberInput value={form.dailyMax} min={1} max={200} onChange={set("dailyMax")} />
                    </Field>
                    <Field label="A la vez"><NumberInput value={form.active} min={1} max={6} onChange={set("active")} /></Field>
                    <Field label="Cambios al día" hint="Misiones que puede descartar">
                        <NumberInput value={form.rerolls} min={0} max={50} onChange={set("rerolls")} />
                    </Field>
                </div>
            </section>

            <section className="panel admin-form">
                <h2>Tipos de misión</h2>
                <p className="muted small">
                    «Cuánto sale» es el peso: una con 10 sale el doble que una con 5. El objetivo se elige entre el mínimo y el máximo;
                    el dinero es por cada unidad del objetivo (y sube con el nivel máximo del jugador).
                </p>
                <ul className="mission-kinds">
                    {catalog.kindList.map((k) => {
                        const value = form.kinds[k.key];
                        const share = value.enabled ? Math.round((100 * (Number(value.weight) || 0)) / totalWeight) : 0;
                        return (
                            <li key={k.key} className={"mission-kind" + (value.enabled ? "" : " off")}>
                                <label className="mission-kind__head">
                                    <input type="checkbox" checked={value.enabled} onChange={(e) => setKind(k.key, { enabled: e.target.checked })} />
                                    <span>
                                        <strong>{k.label}</strong>
                                        <small className="muted">{k.description} Ej.: «{k.example}»</small>
                                    </span>
                                    {value.enabled && <span className="chip" title="Probabilidad de que salga cuando sale una misión nueva">{share} %</span>}
                                </label>
                                {value.enabled && (
                                    <div className="mission-kind__fields">
                                        <Field label="Cuánto sale"><NumberInput value={value.weight} min={0} max={100} step={0.5} onChange={(v) => setKind(k.key, { weight: v })} /></Field>
                                        <Field label={k.absolute ? "Racha mínima" : "Objetivo mínimo"}><NumberInput value={value.min} min={1} max={999} onChange={(v) => setKind(k.key, { min: v })} /></Field>
                                        <Field label={k.absolute ? "Racha máxima" : "Objetivo máximo"}><NumberInput value={value.max} min={1} max={999} onChange={(v) => setKind(k.key, { max: v })} /></Field>
                                        <Field label={<><Coins size={13} aria-hidden="true" /> Dinero por unidad</>}><NumberInput value={value.money} min={0} max={100000} step={10} onChange={(v) => setKind(k.key, { money: v })} /></Field>
                                        <Field label={<><Gift size={13} aria-hidden="true" /> Objeto (%)</>}><NumberInput value={value.itemChance} min={0} max={100} step={5} onChange={(v) => setKind(k.key, { itemChance: v })} /></Field>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </section>

            <div className={"form-actions" + (dirty ? " dirty" : "")}>
                {dirty && <span className="form-actions__note">Cambios sin guardar</span>}
                <button type="submit" className="btn-primary" disabled={busy || !dirty}><Save size={16} aria-hidden="true" /> Guardar misiones</button>
                {dirty && <button type="button" className="btn-ghost" onClick={() => setForm(original)}>Descartar</button>}
            </div>
        </form>
    );
};

export default AdminMissions;

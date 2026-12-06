import { useEffect, useMemo, useState } from "react";
import { Coins, Plus, Save, Store, Trash2, Lock } from "lucide-react";
import adminApi from "../../utils/api/admin";
import ItemIcon, { itemSprite, remoteItemSprite } from "../game/ItemIcon";
import { remoteFallback } from "../../utils/sprites";
import { useAction, useAdmin, useUnsaved, confirmDiscard } from "./adminUtils";
import { ConfirmButton, EmptyDetail, Field, MasterDetail, NumberInput } from "./ui";
import "../game/Game.css";

/** Qué puede hacer un objeto creado en el panel (ver items.js en el API). */
const KINDS = [
    { key: "heal", label: "Curar PS", hint: "Pociones, bebidas, bayas..." },
    { key: "cure", label: "Curar estado", hint: "Quita veneno, sueño, parálisis..." },
    { key: "revive", label: "Revivir", hint: "Levanta a un pokemon debilitado" },
    { key: "ball", label: "Ball", hint: "Para capturar salvajes" },
    { key: "level", label: "Subir nivel", hint: "Como un Caramelo raro (fuera de combate)" },
    { key: "pp", label: "Recuperar PP", hint: "Como un Elixir: PP de todos los movimientos" },
];
const KIND_LABEL = { ...Object.fromEntries(KINDS.map((k) => [k.key, k.label])), evolve: "Evolución" };
const SUGGESTED_ICON = { heal: "potion", cure: "full-heal", revive: "revive", ball: "poke-ball", level: "rare-candy", pp: "elixir" };
/** MT, evolutivos y para equipar: no se venden siempre, sino como oferta del día (ver dailyOffer en el API). */
const SPECIAL_KINDS = ["tm", "evolve", "held"];
const EMPTY_ITEM = { name: "", kind: "heal", icon: "potion", price: 500, amount: 50, cures: false, fraction: 0.5, multiplier: 1.5, levels: 1, description: "", enabled: true };

/** Lo mismo que describeItem en el API: la descripción que se pone si no se escribe una. */
const autoDescription = (item) => {
    switch (item.kind) {
        case "heal": {
            const hp = Number(item.amount) ? `Cura ${item.amount} PS` : "Cura todos los PS";
            return item.cures ? `${hp} y cualquier estado alterado.` : `${hp}.`;
        }
        case "cure": return "Cura cualquier estado alterado.";
        case "revive": return Number(item.fraction) >= 1 ? "Revive a un pokemon debilitado con todos sus PS." : `Revive a un pokemon debilitado con el ${Math.round(Number(item.fraction || 0.5) * 100)} % de sus PS.`;
        case "ball": return `Para capturar pokemon salvajes (×${item.multiplier} sobre una Poké Ball).`;
        case "level": return Number(item.levels) > 1 ? `Sube ${item.levels} niveles a un pokemon.` : "Sube un nivel a un pokemon.";
        case "pp": return Number(item.amount) ? `Devuelve ${item.amount} PP a cada movimiento.` : "Devuelve todos los PP de cada movimiento.";
        default: return "";
    }
};

/** Tarjeta tal y como la verán los jugadores en la tienda. */
const ShopPreview = ({ item }) => (
    <article className="item-card shop-preview" aria-label="Vista previa en la tienda">
        <div className="item-card__head">
            <span className={"item-icon kind-" + item.kind}><ItemIcon item={item} /></span>
            <div>
                <strong>{item.name || "Nombre del objeto"}</strong>
                <small className="muted">Tienes 0</small>
            </div>
            <span className="price"><Coins size={14} aria-hidden="true" /> {item.price || 0}</span>
        </div>
        <p className="item-card__desc">{item.description || autoDescription(item)}</p>
    </article>
);

/** Objeto del juego: solo precio y si se vende. */
const BuiltinForm = ({ item, onSaved, onDraft }) => {
    const { data } = useAdmin();
    const original = useMemo(() => ({ price: item.price, enabled: item.enabled }), [item]);
    const [form, setForm] = useState(original);
    useEffect(() => setForm(original), [original]);
    const dirty = useUnsaved(form, original, onDraft);
    const [run, busy] = useAction();
    const base = data.items?.find((i) => i.key === item.key)?.basePrice ?? item.basePrice;

    const save = async () => {
        const shop = { ...(data.settings?.shop || {}), [item.key]: { price: Number(form.price) || 0, enabled: form.enabled } };
        if (await run(adminApi.saveSettings({ shop }), "Tienda guardada")) onSaved(item.key);
    };

    return (
        <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <h2 className="admin-form__title"><span className={"item-icon kind-" + item.kind}><ItemIcon item={item} /></span> {item.name}</h2>
            <p className="form-note"><Lock size={16} aria-hidden="true" /> Objeto del juego: su efecto no se puede cambiar. {item.description}</p>
            <div className="form-grid">
                <Field label="Precio" hint={base !== undefined && base !== Number(form.price) ? `Precio original: ${base}` : undefined}>
                    <NumberInput value={form.price} min={0} max={999999} onChange={(price) => setForm((f) => ({ ...f, price }))} />
                </Field>
                <label className="check-row wide-check">
                    <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} />
                    <span>{SPECIAL_KINDS.includes(item.kind)
                        ? (form.enabled ? "Puede salir como oferta del día (un día cualquiera, ×1,5 de precio y uno por jugador)" : "No sale como oferta del día (quien lo tenga lo puede seguir usando)")
                        : (form.enabled ? "A la venta" : "No se vende (quien lo tenga lo puede seguir usando)")}</span>
                </label>
            </div>
            <ShopPreview item={{ ...item, price: form.price }} />
            <div className={"form-actions" + (dirty ? " dirty" : "")}>
                {dirty && <span className="form-actions__note">Cambios sin guardar</span>}
                <button type="submit" className="btn-primary" disabled={busy || !dirty}><Save size={16} aria-hidden="true" /> Guardar</button>
                {dirty && <button type="button" className="btn-ghost" onClick={() => setForm(original)}>Descartar</button>}
            </div>
        </form>
    );
};

/** Objeto creado en el panel: todo editable. */
const CustomForm = ({ item, icons, onSaved, onDeleted, onDraft }) => {
    const original = useMemo(() => (item ? { ...EMPTY_ITEM, ...item, description: item.description === autoDescription(item) ? "" : item.description } : EMPTY_ITEM), [item]);
    const [form, setForm] = useState(original);
    useEffect(() => setForm(original), [original]);
    const dirty = useUnsaved(form, original, onDraft);
    const [run, busy] = useAction();
    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const setKind = (kind) => setForm((f) => ({
        ...f, kind,
        // Si el icono era el sugerido para el tipo anterior, se cambia por el del nuevo
        icon: f.icon === SUGGESTED_ICON[f.kind] ? SUGGESTED_ICON[kind] : f.icon,
    }));

    const save = async () => {
        const body = { ...form, description: form.description.trim() };
        const result = await run(item ? adminApi.updateItem(item.key, body) : adminApi.createItem(body), item ? "Objeto guardado" : "Objeto creado");
        if (result) onSaved(result.key);
    };
    const remove = async () => {
        if (await run(adminApi.deleteItem(item.key), "Objeto borrado")) onDeleted();
    };

    return (
        <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <h2 className="admin-form__title"><span className={"item-icon kind-" + form.kind}><ItemIcon item={form} /></span> {form.name || "Objeto nuevo"}</h2>

            <fieldset>
                <legend>Qué hace</legend>
                <div className="kind-cards" role="radiogroup" aria-label="Tipo de objeto">
                    {KINDS.map((k) => (
                        <button key={k.key} type="button" role="radio" aria-checked={form.kind === k.key}
                            className={"kind-card" + (form.kind === k.key ? " active" : "")} onClick={() => setKind(k.key)}>
                            <span className={"item-icon kind-" + k.key}><ItemIcon kind={k.key} size={18} /></span>
                            <strong>{k.label}</strong>
                            <small>{k.hint}</small>
                        </button>
                    ))}
                </div>
                <div className="form-grid">
                    {form.kind === "heal" && <>
                        <Field label="PS que cura" hint="0 = todos">
                            <NumberInput value={form.amount} min={0} max={999} onChange={set("amount")} />
                        </Field>
                        <label className="check-row wide-check">
                            <input type="checkbox" checked={form.cures} onChange={(e) => set("cures")(e.target.checked)} />
                            También cura los estados alterados (como Restaurar todo)
                        </label>
                    </>}
                    {form.kind === "revive" && (
                        <Field label="PS al revivir (%)" hint="50 = la mitad, como Revivir; 100 = todos, como Revivir máximo">
                            <NumberInput value={Math.round(Number(form.fraction) * 100)} min={10} max={100} step={5} onChange={(v) => set("fraction")((Number(v) || 50) / 100)} />
                        </Field>
                    )}
                    {form.kind === "ball" && (
                        <Field label="Multiplicador de captura" hint="Poké Ball 1 · Super Ball 1,5 · Ultra Ball 2 · 255 captura casi seguro">
                            <NumberInput value={form.multiplier} min={0.5} max={255} step={0.5} onChange={set("multiplier")} />
                        </Field>
                    )}
                    {form.kind === "pp" && (
                        <Field label="PP que devuelve a cada movimiento" hint="0 = todos (como el Elixir máximo)">
                            <NumberInput value={form.amount} min={0} max={99} onChange={set("amount")} />
                        </Field>
                    )}
                    {form.kind === "level" && (
                        <Field label="Niveles que sube" hint="Sin pasar del nivel máximo del entrenador">
                            <NumberInput value={form.levels} min={1} max={10} onChange={set("levels")} />
                        </Field>
                    )}
                </div>
            </fieldset>

            <fieldset>
                <legend>Tienda</legend>
                <div className="form-grid">
                    <Field label="Nombre"><input type="text" value={form.name} onChange={(e) => set("name")(e.target.value)} required maxLength={30} /></Field>
                    <Field label="Precio"><NumberInput value={form.price} min={1} max={999999} onChange={set("price")} /></Field>
                    <Field label="Descripción" wide hint="Vacía: se escribe sola según lo que hace">
                        <input type="text" value={form.description} onChange={(e) => set("description")(e.target.value)} maxLength={160} placeholder={autoDescription(form)} />
                    </Field>
                    <label className="check-row wide-check">
                        <input type="checkbox" checked={form.enabled} onChange={(e) => set("enabled")(e.target.checked)} />
                        <span>{form.enabled ? "A la venta" : "No se vende (se puede dar desde Jugadores o en el inicio)"}</span>
                    </label>
                </div>
            </fieldset>

            <fieldset>
                <legend>Icono</legend>
                <div className="icon-picker" role="radiogroup" aria-label="Icono">
                    {icons.map((icon) => (
                        <button key={icon} type="button" role="radio" aria-checked={form.icon === icon} title={icon.replace(/-/g, " ")}
                            className={"icon-option" + (form.icon === icon ? " active" : "")} onClick={() => set("icon")(icon)}>
                            <img src={itemSprite(icon)} onError={remoteFallback(remoteItemSprite(icon))} alt={icon} loading="lazy" />
                        </button>
                    ))}
                </div>
            </fieldset>

            <ShopPreview item={form} />

            <div className={"form-actions" + (dirty ? " dirty" : "")}>
                {dirty && <span className="form-actions__note">{item ? "Cambios sin guardar" : "Sin crear todavía"}</span>}
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> {item ? "Guardar cambios" : "Crear objeto"}</button>
                {dirty && item && <button type="button" className="btn-ghost" onClick={() => setForm(original)}>Descartar</button>}
                {item && !dirty && <ConfirmButton onConfirm={remove} disabled={busy} icon={Trash2} confirmText="Quien lo tenga lo perderá de la mochila. ¿Borrar?">Borrar objeto</ConfirmButton>}
            </div>
        </form>
    );
};

/** Tienda: objetos del juego (precio y venta) y objetos propios (todo). */
const AdminShop = () => {
    const { data, reload } = useAdmin();
    const items = data.items || [];
    const [icons, setIcons] = useState([]);
    const [selectedKey, setSelectedKey] = useState(null);
    const [creating, setCreating] = useState(false);
    const [draft, setDraft] = useState(null);
    useEffect(() => { adminApi.itemOptions().then((o) => !o?.error && setIcons(o.icons)); }, []);
    const selected = items.find((i) => i.key === selectedKey) || null;

    const open = (key, isNew = false) => {
        if (!confirmDiscard(draft)) return;
        setDraft(null);
        setSelectedKey(key);
        setCreating(isNew);
    };
    const afterSave = async (key) => {
        setDraft(null);
        await reload("items", "settings");
        setCreating(false);
        setSelectedKey(key);
    };

    const groups = [
        { title: "Creados en el panel", list: items.filter((i) => i.custom) },
        { title: "Del juego", list: items.filter((i) => !i.custom) },
    ];
    const row = (raw) => {
        const item = draft && raw.key === selectedKey && !creating ? { ...raw, ...draft, unsaved: true } : raw;
        return (
            <li key={item.key} className={"admin-row" + (item.key === selectedKey ? " active" : "") + (item.enabled ? "" : " off")}>
                <button type="button" className="admin-row__main" onClick={() => item.key !== selectedKey && open(item.key)}>
                    <span className={"admin-row__thumb item-icon kind-" + item.kind}><ItemIcon item={item} size={20} /></span>
                    <span className="admin-row__text">
                        <strong>{item.name} {item.unsaved && <span className="unsaved-dot" title="Cambios sin guardar" aria-label="Cambios sin guardar" />}</strong>
                        <small><Coins size={12} aria-hidden="true" /> {item.price} · {KIND_LABEL[item.kind] || item.kind}{item.enabled ? "" : " · no se vende"}</small>
                    </span>
                </button>
            </li>
        );
    };

    const list = (
        <div className="panel admin-list">
            <div className="admin-section-head">
                <h2>Objetos <span className="chip">{items.length}</span></h2>
                <button type="button" className="btn-accent" onClick={() => open(null, true)}><Plus size={16} aria-hidden="true" /> Nuevo</button>
            </div>
            {creating && (
                <ul><li className="admin-row active"><span className="admin-row__main">
                    <span className="admin-row__thumb icon"><Plus size={20} aria-hidden="true" /></span>
                    <span className="admin-row__text"><strong>{draft?.name || "Objeto nuevo"}</strong><small>Sin crear todavía</small></span>
                </span></li></ul>
            )}
            {groups.map((g) => (g.list.length > 0 || g.title === "Creados en el panel") && (
                <div key={g.title} className="admin-list__group">
                    <h3 className="admin-list__group-title">{g.title}</h3>
                    {g.list.length === 0
                        ? <p className="muted small">Todavía ninguno. Crea pociones, balls o caramelos con su icono, efecto y precio.</p>
                        : <ul>{g.list.map(row)}</ul>}
                </div>
            ))}
        </div>
    );

    const detail = creating || selected
        ? (creating || selected.custom
            ? <CustomForm key={selected?.key || "new"} item={creating ? null : selected} icons={icons} onSaved={afterSave} onDraft={setDraft}
                onDeleted={() => { setDraft(null); reload("items", "settings"); setSelectedKey(null); }} />
            : <BuiltinForm key={selected.key} item={selected} onSaved={afterSave} onDraft={setDraft} />)
        : <EmptyDetail icon={Store} title="Elige un objeto" text="Cambia el precio o deja de vender los del juego, o crea los tuyos: qué hacen, su icono y su precio." />;

    return <MasterDetail list={list} detail={detail} selected={Boolean(creating || selected)} onBack={() => open(null)} backLabel="Todos los objetos" />;
};

export default AdminShop;

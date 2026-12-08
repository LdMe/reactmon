import { useCallback, useEffect, useMemo, useState } from "react";
import { Dices, PackageOpen, Plus, Save, Trash2, X } from "lucide-react";
import adminApi from "../../utils/api/admin";
import { useAction, useAdmin, speciesLabel, useUnsaved, confirmDiscard } from "./adminUtils";
import { ConfirmButton, Field, MasterDetail, NumberInput } from "./ui";
import SpeciesPicker from "./SpeciesPicker";
import Modal from "../../components/modal/Modal";
import PackArt from "../../components/packs/PackArt";
import { PackCardFace } from "../../components/packs/PackCard";
import { itemSprite, remoteItemSprite, remoteFallback } from "../../utils/sprites";
import Sprite from "../../components/pokemon/Sprite";
import "../../components/packs/Packs.css";
import Loading from "../../components/feedback/Loading";

const TIERS = [["common", "Común"], ["rare", "Raro"], ["epic", "Épico"]];
const SOURCES = [
    ["zone", "Zona del jugador", "De los que salen en la zona donde está"],
    ["fixed-zone", "Una zona", "De los que salen en la zona que elijas"],
    ["types", "Tipos", "Cualquier especie de esos tipos"],
    ["list", "Lista", "Una de las especies que elijas"],
    ["any", "Cualquiera", "Cualquier especie del juego"],
];
const EMPTY_PACK = {
    name: "", description: "", tier: "common", color: "#2a75bb", icon: "poke-ball", order: 50,
    money: { min: 100, max: 200 }, draws: { min: 1, max: 2 }, prizes: [],
    pokemon: { chance: 0, source: "zone", zone: "", types: [], species: [], levelOffset: 3, shinyMultiplier: 2 },
    appearance: { chance: 0 },
};
const toForm = (p) => (p ? {
    name: p.name, description: p.description || "", tier: p.tier, color: p.color, icon: p.icon, order: p.order ?? 0,
    money: { ...p.money }, draws: { ...p.draws }, prizes: (p.prizes || []).map((x) => ({ ...x })),
    pokemon: { ...EMPTY_PACK.pokemon, ...p.pokemon, types: [...(p.pokemon?.types || [])], species: [...(p.pokemon?.species || [])] },
    appearance: { chance: p.appearance?.chance ?? 0 },
} : structuredClone(EMPTY_PACK));
const pct = (x) => (x >= 0.1 ? `${Math.round(x * 100)} %` : `${(x * 100).toFixed(1)} %`);

/** Rango mínimo-máximo en una línea. */
const RangeField = ({ label, value, onChange, min = 0, max, hint, step = 1 }) => (
    <Field label={label} hint={hint}>
        <span className="range-field">
            <NumberInput value={value.min} min={min} max={max} step={step} onChange={(v) => onChange({ ...value, min: v })} aria-label={`${label} (mínimo)`} />
            <span aria-hidden="true">a</span>
            <NumberInput value={value.max} min={min} max={max} step={step} onChange={(v) => onChange({ ...value, max: v })} aria-label={`${label} (máximo)`} />
        </span>
    </Field>
);

const PackForm = ({ pack, icons, onSaved, onDeleted, onDraft }) => {
    const { data } = useAdmin();
    const original = useMemo(() => toForm(pack), [pack]);
    const [form, setForm] = useState(original);
    useEffect(() => setForm(original), [original]);
    const dirty = useUnsaved(form, original, onDraft);
    const [run, busy] = useAction();
    const [picking, setPicking] = useState(false);
    const [trial, setTrial] = useState(null);
    const items = data.items || [];
    const types = data.types || [];
    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const setPokemon = (changes) => setForm((f) => ({ ...f, pokemon: { ...f.pokemon, ...changes } }));
    const setPrize = (i, changes) => setForm((f) => ({ ...f, prizes: f.prizes.map((p, j) => (j === i ? { ...p, ...changes } : p)) }));
    const totalWeight = form.prizes.reduce((sum, p) => sum + (Number(p.weight) || 0), 0) || 1;
    const itemOf = (key) => items.find((i) => i.key === key);

    const save = async () => {
        const res = await run(pack ? adminApi.updatePack(pack.key, form) : adminApi.createPack(form), pack ? "Sobre guardado" : "Sobre creado");
        if (res) onSaved(res);
    };
    const remove = async () => {
        const res = await run(adminApi.deletePack(pack.key), "Sobre borrado");
        if (res) onDeleted(res);
    };
    const simulate = async () => {
        const res = await run(adminApi.simulatePack(pack.key));
        if (res) setTrial(res.contents);
    };

    return (
        <form className="panel admin-form pack-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <div className="pack-form__head">
                <PackArt pack={form} size="md" />
                <div>
                    <h2>{form.name || "Sobre nuevo"}</h2>
                    <p className="muted small">
                        {form.money.min}-{form.money.max} monedas · {form.draws.min === form.draws.max ? form.draws.min : `${form.draws.min}-${form.draws.max}`} premio{form.draws.max === 1 ? "" : "s"}
                        {form.pokemon.chance > 0 && ` · pokemon ${form.pokemon.chance} %`}
                    </p>
                    {pack && <button type="button" className="btn-ghost" onClick={simulate} disabled={busy || dirty}
                        title={dirty ? "Guarda antes de probar" : "Abre uno de prueba (no da nada)"}><Dices size={16} aria-hidden="true" /> Probar</button>}
                </div>
            </div>
            {trial && (
                <div className="pack-trial">
                    <div className="admin-section-head"><h3>Prueba</h3><button type="button" className="btn-ghost" onClick={() => setTrial(null)} aria-label="Cerrar la prueba"><X size={16} /></button></div>
                    <div className="pack-cards">
                        {trial.map((prize, i) => (
                            <span key={i} className={`pack-card revealed rarity-${prize.kind === "pokemon" ? "pokemon" : prize.rarity || "common"}`}>
                                <span className="pack-card__inner"><span className="pack-card__front">
                                    {prize.kind === "pokemon"
                                        ? <><Sprite src={null} id={null} /><strong>{speciesLabel(prize.name)}</strong><small>pokemon</small></>
                                        : <PackCardFace prize={prize} />}
                                </span></span>
                            </span>
                        ))}
                    </div>
                    <button type="button" className="btn-ghost" onClick={simulate} disabled={busy}><Dices size={16} aria-hidden="true" /> Otra prueba</button>
                </div>
            )}

            <fieldset>
                <legend>Sobre</legend>
                <div className="form-grid">
                    <Field label="Nombre"><input type="text" value={form.name} onChange={(e) => set("name")(e.target.value)} required maxLength={40} /></Field>
                    <Field label="Color">
                        <span className="color-field">
                            <input type="color" value={form.color} onChange={(e) => set("color")(e.target.value)} aria-label="Color del sobre" />
                            <code>{form.color}</code>
                        </span>
                    </Field>
                    <Field label="Descripción" wide hint="Se ve en la mochila">
                        <input type="text" value={form.description} onChange={(e) => set("description")(e.target.value)} maxLength={200} />
                    </Field>
                </div>
                <div className="segmented" role="radiogroup" aria-label="Nivel del sobre">
                    {TIERS.map(([key, label]) => (
                        <button key={key} type="button" role="radio" aria-checked={form.tier === key} className={form.tier === key ? "active" : ""} onClick={() => set("tier")(key)}>{label}</button>
                    ))}
                </div>
                <p className="muted small">El nivel solo cambia el aspecto: brillo azul (raro) o dorado (épico).</p>
                <details className="picker-details">
                    <summary>Icono</summary>
                    <div className="icon-picker" role="radiogroup" aria-label="Icono">
                        {icons.map((icon) => (
                            <button key={icon} type="button" role="radio" aria-checked={form.icon === icon} title={icon.replace(/-/g, " ")}
                                className={"icon-option" + (form.icon === icon ? " active" : "")} onClick={() => set("icon")(icon)}>
                                <img src={itemSprite(icon)} onError={remoteFallback(remoteItemSprite(icon))} alt={icon} loading="lazy" />
                            </button>
                        ))}
                    </div>
                </details>
            </fieldset>

            <fieldset>
                <legend>Contenido</legend>
                <div className="form-grid">
                    <RangeField label="Dinero" value={form.money} onChange={set("money")} max={1000000} step={50} hint="Siempre trae algo de dinero" />
                    <RangeField label="Premios por sobre" value={form.draws} onChange={set("draws")} max={10} hint="Cuántos objetos se sortean de la tabla" />
                </div>
                <table className="prize-table">
                    <thead>
                        <tr><th>Objeto</th><th>Cantidad</th><th>Peso</th><th>Sale</th><th><span className="sr-only">Quitar</span></th></tr>
                    </thead>
                    <tbody>
                        {form.prizes.map((p, i) => (
                            <tr key={i}>
                                <td>
                                    <span className="prize-table__item">
                                        <img src={itemSprite(itemOf(p.item)?.icon || p.item)} onError={remoteFallback(remoteItemSprite(itemOf(p.item)?.icon || p.item))} alt="" />
                                        <select value={p.item} onChange={(e) => setPrize(i, { item: e.target.value })} aria-label="Objeto">
                                            {items.map((it) => <option key={it.key} value={it.key}>{it.name}</option>)}
                                        </select>
                                    </span>
                                </td>
                                <td>
                                    <span className="range-field">
                                        <NumberInput value={p.min} min={1} max={99} onChange={(v) => setPrize(i, { min: v })} aria-label="Cantidad mínima" />
                                        <span aria-hidden="true">a</span>
                                        <NumberInput value={p.max} min={1} max={99} onChange={(v) => setPrize(i, { max: v })} aria-label="Cantidad máxima" />
                                    </span>
                                </td>
                                <td><NumberInput value={p.weight} min={0} max={1000} onChange={(v) => setPrize(i, { weight: v })} aria-label="Peso" /></td>
                                <td className="prize-table__chance">{pct((Number(p.weight) || 0) / totalWeight)}</td>
                                <td><button type="button" className="btn-ghost danger" onClick={() => set("prizes")(form.prizes.filter((_, j) => j !== i))} aria-label="Quitar premio"><Trash2 size={16} /></button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {form.prizes.length === 0 && <p className="form-note">Sin premios: solo dará dinero (y pokemon, si tiene).</p>}
                <button type="button" className="btn-ghost add-trainer" onClick={() => set("prizes")([...form.prizes, { item: items[0]?.key || "potion", min: 1, max: 1, weight: 5 }])}>
                    <Plus size={16} aria-hidden="true" /> Añadir premio
                </button>
                <p className="muted small">«Sale» es la probabilidad de cada objeto en cada premio sorteado (según su peso).</p>
            </fieldset>

            <fieldset>
                <legend>Aspecto de entrenador</legend>
                <div className="form-grid">
                    <Field label="Probabilidad (%)" hint="De que traiga un aspecto del Armario: comunes en los sobres comunes, comunes y raros en los raros, raros y épicos en los épicos. Si ya lo tiene, la mitad de su precio en monedas.">
                        <NumberInput value={form.appearance.chance} min={0} max={100} step={0.5} onChange={(v) => setForm((f) => ({ ...f, appearance: { chance: v } }))} />
                    </Field>
                </div>
            </fieldset>

            <fieldset>
                <legend>Pokemon</legend>
                <div className="form-grid">
                    <Field label="Probabilidad (%)" hint="De que el sobre traiga además un pokemon. 0 = nunca">
                        <NumberInput value={form.pokemon.chance} min={0} max={100} step={0.5} onChange={(v) => setPokemon({ chance: v })} />
                    </Field>
                    {form.pokemon.chance > 0 && <>
                        <Field label="Niveles por debajo" hint="Del mejor de su equipo (nunca más que su nivel máximo)">
                            <NumberInput value={form.pokemon.levelOffset} min={0} max={50} onChange={(v) => setPokemon({ levelOffset: v })} />
                        </Field>
                        <Field label="Shiny ×" hint="Sobre la probabilidad normal de shiny">
                            <NumberInput value={form.pokemon.shinyMultiplier} min={1} max={100} step={0.5} onChange={(v) => setPokemon({ shinyMultiplier: v })} />
                        </Field>
                    </>}
                </div>
                {form.pokemon.chance > 0 && <>
                    <div className="kind-cards" role="radiogroup" aria-label="De dónde sale el pokemon">
                        {SOURCES.map(([key, label, hint]) => (
                            <button key={key} type="button" role="radio" aria-checked={form.pokemon.source === key}
                                className={"kind-card no-icon" + (form.pokemon.source === key ? " active" : "")} onClick={() => setPokemon({ source: key })}>
                                <strong>{label}</strong><small>{hint}</small>
                            </button>
                        ))}
                    </div>
                    {form.pokemon.source === "fixed-zone" && (
                        <Field label="Zona">
                            <select value={form.pokemon.zone} onChange={(e) => setPokemon({ zone: e.target.value })}>
                                <option value="">Elige una zona</option>
                                {(data.zones || []).map((z) => <option key={z._id} value={z.name}>{z.name}</option>)}
                            </select>
                        </Field>
                    )}
                    {form.pokemon.source === "types" && (
                        <div className="type-toggles" role="group" aria-label="Tipos del pokemon">
                            {types.map((t) => {
                                const on = form.pokemon.types.includes(t.name);
                                return (
                                    <button key={t.name} type="button" className={"type-toggle" + (on ? " active" : "")} aria-pressed={on}
                                        onClick={() => setPokemon({ types: on ? form.pokemon.types.filter((x) => x !== t.name) : [...form.pokemon.types, t.name] })}>
                                        <span className={t.name + " type__name"}>{t.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {form.pokemon.source === "list" && <>
                        <div className="species-chips">
                            {form.pokemon.species.length === 0 && <p className="muted">Lista vacía: añade especies.</p>}
                            {form.pokemon.species.map((name) => (
                                <span key={name} className="species-chip">{speciesLabel(name)}
                                    <button type="button" className="btn-ghost" onClick={() => setPokemon({ species: form.pokemon.species.filter((n) => n !== name) })} aria-label={`Quitar ${name}`}>×</button>
                                </span>
                            ))}
                            <button type="button" className="chip-toggle" onClick={() => setPicking(true)}><Plus size={14} aria-hidden="true" /> Especies</button>
                        </div>
                        {picking && (
                            <Modal onClose={() => setPicking(false)}>
                                <h3>Pokemon que pueden salir</h3>
                                <SpeciesPicker selected={form.pokemon.species}
                                    onPick={(sp) => setPokemon({ species: form.pokemon.species.includes(sp.name) ? form.pokemon.species.filter((n) => n !== sp.name) : [...form.pokemon.species, sp.name] })} />
                            </Modal>
                        )}
                    </>}
                    <p className="muted small">Nunca salen legendarios ni míticos (salvo que estén en la lista). Si el jugador no tiene sitio en el equipo ni en el PC, recibe 800 monedas.</p>
                </>}
            </fieldset>

            <div className={"form-actions" + (dirty ? " dirty" : "")}>
                {dirty && <span className="form-actions__note">{pack ? "Cambios sin guardar" : "Sin crear todavía"}</span>}
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> {pack ? "Guardar cambios" : "Crear sobre"}</button>
                {dirty && pack && <button type="button" className="btn-ghost" onClick={() => setForm(original)}>Descartar</button>}
                {pack && !dirty && <ConfirmButton onConfirm={remove} disabled={busy} icon={Trash2} confirmText="Los jugadores que lo tengan lo perderán. ¿Borrar?">Borrar sobre</ConfirmButton>}
            </div>
        </form>
    );
};

/** De dónde salen los sobres: misiones (por tramos), gimnasio, Liga, Torre, estadio y Pokédex. */
const SourcesForm = ({ packs, sources, onSaved }) => {
    const original = useMemo(() => structuredClone(sources), [sources]);
    const [form, setForm] = useState(original);
    useEffect(() => setForm(original), [original]);
    const dirty = useUnsaved(form, original);
    const [run, busy] = useAction();
    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const packSelect = ({ value, onChange, label, allowNone = true }) => (
        <select value={value || ""} onChange={(e) => onChange(e.target.value)} aria-label={label}>
            {allowNone && <option value="">Ninguno</option>}
            {packs.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
        </select>
    );
    const setStep = (i, changes) => set("missions")(form.missions.map((s, j) => (j === i ? { ...s, ...changes } : s)));
    const save = async () => {
        const res = await run(adminApi.savePackSources(form), "Guardado");
        if (res) onSaved(res);
    };

    return (
        <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <h2><PackageOpen size={20} aria-hidden="true" /> De dónde salen los sobres</h2>
            <p className="muted small">Elige un sobre de la lista para editarlo, o crea uno nuevo.</p>
            <fieldset>
                <legend>Misiones</legend>
                <p className="muted small">Según cuántas misiones lleva completadas el jugador ese día: las últimas dan mejores sobres.</p>
                <ul className="source-steps">
                    {form.missions.map((step, i) => (
                        <li key={i}>
                            <span>Desde la</span>
                            <NumberInput value={step.from + 1} min={1} max={200} disabled={i === 0} onChange={(v) => setStep(i, { from: Math.max(0, (Number(v) || 1) - 1) })} aria-label="Desde la misión número" />
                            <span>ª:</span>
                            {packSelect({ value: step.pack, allowNone: false, onChange: (v) => setStep(i, { pack: v }), label: "Sobre" })}
                            {i > 0 && <button type="button" className="btn-ghost danger" onClick={() => set("missions")(form.missions.filter((_, j) => j !== i))} aria-label="Quitar tramo"><Trash2 size={16} /></button>}
                        </li>
                    ))}
                </ul>
                <button type="button" className="btn-ghost add-trainer" onClick={() => set("missions")([...form.missions, { from: (form.missions.at(-1)?.from || 0) + 5, pack: packs[0]?.key }])}>
                    <Plus size={16} aria-hidden="true" /> Añadir tramo
                </button>
                <label className="check-row">
                    <input type="checkbox" checked={form.typedMissions} onChange={(e) => set("typedMissions")(e.target.checked)} />
                    Las misiones de un tipo («derrota pokemon de tipo agua») dan el sobre de ese tipo, si hay uno solo de ese tipo
                </label>
            </fieldset>
            <fieldset>
                <legend>Combates importantes y premios</legend>
                <div className="form-grid">
                    <Field label="Ganar un gimnasio" hint="La primera vez (con la medalla)">{packSelect({ value: form.gym, onChange: set("gym"), label: "Gimnasio" })}</Field>
                    <Field label="Revancha de gimnasio" hint="Ya tienes la medalla: se puede repetir">{packSelect({ value: form.gymRematch, onChange: set("gymRematch"), label: "Revancha de gimnasio" })}</Field>
                    <Field label="Ganar la Liga">{packSelect({ value: form.league, onChange: set("league"), label: "Liga" })}</Field>
                    <Field label="Torre: cada cuántos de racha">
                        <span className="range-field">
                            <NumberInput value={form.tower.every} min={1} max={100} onChange={(v) => set("tower")({ ...form.tower, every: v })} aria-label="Cada cuántos" />
                            {packSelect({ value: form.tower.pack, onChange: (v) => set("tower")({ ...form.tower, pack: v }), label: "Sobre de la Torre" })}
                        </span>
                    </Field>
                    <Field label="Estadio" hint="Primera victoria del día">{packSelect({ value: form.pvp, onChange: set("pvp"), label: "Estadio" })}</Field>
                    <Field label="Premios de la Pokédex" hint="Además de su dinero y objetos">{packSelect({ value: form.pokedex, onChange: set("pokedex"), label: "Pokédex" })}</Field>
                </div>
            </fieldset>
            <div className={"form-actions" + (dirty ? " dirty" : "")}>
                {dirty && <span className="form-actions__note">Cambios sin guardar</span>}
                <button type="submit" className="btn-primary" disabled={busy || !dirty}><Save size={16} aria-hidden="true" /> Guardar</button>
                {dirty && <button type="button" className="btn-ghost" onClick={() => setForm(original)}>Descartar</button>}
            </div>
        </form>
    );
};

/** Sobres: tipos (lista y editor) y de dónde salen. */
const AdminPacks = () => {
    const [state, setState] = useState(null);
    const [icons, setIcons] = useState([]);
    const [selectedKey, setSelectedKey] = useState(null);
    const [creating, setCreating] = useState(false);
    const [draft, setDraft] = useState(null);
    const [sourcesOpen, setSourcesOpen] = useState(false);
    const load = useCallback(() => adminApi.packs().then((s) => !s?.error && setState(s)), []);
    useEffect(() => {
        load();
        adminApi.itemOptions().then((o) => !o?.error && setIcons(o.icons));
    }, [load]);

    if (!state) return <Loading />;
    const selected = state.packs.find((p) => p.key === selectedKey) || null;
    const open = (key, isNew = false, sources = false) => {
        if (!confirmDiscard(draft)) return;
        setDraft(null);
        setSelectedKey(key);
        setCreating(isNew);
        setSourcesOpen(sources);
    };
    const afterSave = (res) => {
        setDraft(null);
        setState(res);
        setCreating(false);
        if (res.key) setSelectedKey(res.key);
    };

    const list = (
        <div className="panel admin-list">
            <div className="admin-section-head">
                <h2>Sobres <span className="chip">{state.packs.length}</span></h2>
                <button type="button" className="btn-accent" onClick={() => open(null, true)}><Plus size={16} aria-hidden="true" /> Nuevo</button>
            </div>
            <ul>
                <li className={"admin-row" + (sourcesOpen ? " active" : "")}>
                    <button type="button" className="admin-row__main" onClick={() => open(null, false, true)}>
                        <span className="admin-row__thumb icon"><PackageOpen size={20} aria-hidden="true" /></span>
                        <span className="admin-row__text"><strong>De dónde salen</strong><small>Misiones, gimnasios, Liga, Torre, estadio y Pokédex</small></span>
                    </button>
                </li>
                {creating && (
                    <li className="admin-row active"><span className="admin-row__main">
                        <span className="admin-row__thumb icon"><Plus size={20} aria-hidden="true" /></span>
                        <span className="admin-row__text"><strong>{draft?.name || "Sobre nuevo"}</strong><small>Sin crear todavía</small></span>
                    </span></li>
                )}
                {state.packs.map((raw) => {
                    const p = draft && raw.key === selectedKey && !creating ? { ...raw, ...draft, unsaved: true } : raw;
                    return (
                        <li key={p.key} className={"admin-row" + (p.key === selectedKey ? " active" : "")}>
                            <button type="button" className="admin-row__main" onClick={() => p.key !== selectedKey && open(p.key)}>
                                <PackArt pack={p} size="xs" />
                                <span className="admin-row__text">
                                    <strong>{p.name} {p.unsaved && <span className="unsaved-dot" title="Cambios sin guardar" aria-label="Cambios sin guardar" />}</strong>
                                    <small>{p.money.min}-{p.money.max} monedas · {p.prizes.length} premios{p.pokemon?.chance > 0 ? ` · pokemon ${p.pokemon.chance} %` : ""}</small>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );

    const detail = creating || selected
        ? <PackForm key={selected?.key || "new"} pack={creating ? null : selected} icons={icons} onSaved={afterSave} onDraft={setDraft}
            onDeleted={(res) => { setDraft(null); setState(res); setSelectedKey(null); }} />
        : <SourcesForm packs={state.packs} sources={state.sources} onSaved={setState} />;

    return <MasterDetail list={list} detail={detail} selected={Boolean(creating || selected || sourcesOpen)} onBack={() => open(null)} backLabel="Todos los sobres" />;
};

export default AdminPacks;

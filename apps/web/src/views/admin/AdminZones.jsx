import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Map as MapIcon, Plus, Save, Shield, Trash2, Users, Lock, Leaf, UserPlus, X } from "lucide-react";
import Modal from "../../components/modal/Modal";
import adminApi from "../../utils/api/admin";
import { useAction, useAdmin, zoneImage, speciesLabel } from "./adminUtils";
import { ConfirmButton, EmptyDetail, Field, MasterDetail, NumberInput } from "./ui";
import SpeciesPicker from "./SpeciesPicker";

const EMPTY_ZONE = {
    name: "", description: "", image: "", habitat: "", species: [],
    requiredLevel: null, requiredBadges: 0, wildLevel: { min: null, max: null },
    generations: null, rarity: {}, trainers: [], spawn: [],
};

const percent = (chance) => (chance >= 0.1 ? `${Math.round(chance * 100)} %` : `${(chance * 100).toFixed(1)} %`);

/** Requisitos de una zona en una línea ("Nivel 20 · 2 medallas"). */
const requirementText = (zone) => {
    const parts = [];
    if (zone.requirements.level > 0) parts.push(`Nivel ${zone.requirements.level}`);
    if (zone.requirements.badges > 0) parts.push(`${zone.requirements.badges} medalla${zone.requirements.badges === 1 ? "" : "s"}`);
    return parts.join(" · ") || "Libre";
};

const ZoneForm = ({ zone, onSaved, onDeleted }) => {
    const { data, goTo } = useAdmin();
    const allGenerations = useMemo(() => (data.catalog?.generations || []).map((g) => g.number), [data.catalog]);
    const initial = (z) => (z ? { ...EMPTY_ZONE, ...z } : { ...EMPTY_ZONE, generations: allGenerations });
    const [form, setForm] = useState(initial(zone));
    const [ownList, setOwnList] = useState(Boolean(zone?.species?.length));
    const [trainerPicking, setTrainerPicking] = useState(null);
    const [dirty, setDirty] = useState(false);
    const [run, busy] = useAction();
    useEffect(() => {
        setForm(initial(zone));
        setOwnList(Boolean(zone?.species?.length));
        setDirty(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [zone]);
    const rarities = data.catalog?.rarities || [];
    const rarityLabel = (key) => rarities.find((r) => r.key === key)?.label || key;

    const set = (key) => (value) => { setForm((f) => ({ ...f, [key]: value })); if (["species", "habitat", "generations"].includes(key)) setDirty(true); };
    const setWild = (key) => (value) => setForm((f) => ({ ...f, wildLevel: { ...f.wildLevel, [key]: value } }));
    const toggleGeneration = (n) => set("generations")(form.generations.includes(n) ? form.generations.filter((g) => g !== n) : [...form.generations, n].sort());
    const setRarity = (name, tier) => setForm((f) => {
        const rarity = { ...f.rarity };
        if (tier) rarity[name] = tier; else delete rarity[name];
        return { ...f, rarity };
    });
    const setTrainer = (i, changes) => setForm((f) => ({ ...f, trainers: f.trainers.map((t, j) => (j === i ? { ...t, ...changes } : t)) }));
    const zoneSpeciesNames = (form.spawn || []).map((e) => e.name);
    const habitats = data.habitats || [];
    const habitat = habitats.find((h) => h.name === form.habitat);
    const speciesByName = useMemo(() => new Map((data.species || []).map((s) => [s.name, s])), [data.species]);
    const toggleSpecies = (s) => {
        setDirty(true);
        setForm((f) => ({
            ...f,
            species: f.species.includes(s.name) ? f.species.filter((n) => n !== s.name) : [...f.species, s.name],
        }));
    };

    const save = async () => {
        const body = {
            name: form.name, description: form.description, image: form.image, habitat: form.habitat,
            species: ownList ? form.species : [],
            requiredLevel: form.requiredLevel || null, requiredBadges: form.requiredBadges || 0,
            wildLevel: { min: form.wildLevel.min || null, max: form.wildLevel.max || null },
            generations: form.generations, rarity: form.rarity,
            trainers: form.trainers.map(({ title, name, species }) => ({ title, name, species })),
        };
        const zones = await run(zone ? adminApi.updateZone(zone._id, body) : adminApi.createZone(body), zone ? "Zona guardada" : "Zona creada");
        if (zones) onSaved(zones, form.name);
    };

    const remove = async () => {
        const zones = await run(adminApi.deleteZone(zone._id), "Zona borrada");
        if (zones) onDeleted(zones);
    };

    return (
        <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <div className="zone-preview" style={{ backgroundImage: `url("${zoneImage({ ...form, name: form.name || "nueva" })}")` }}>
                <div>
                    <h2>{form.name || "Zona nueva"}</h2>
                    {zone && <span className="chip"><Users size={13} aria-hidden="true" /> {zone.players === 1 ? "1 jugador aquí" : `${zone.players} jugadores aquí`}</span>}
                </div>
            </div>

            <fieldset>
                <legend>Datos</legend>
                <div className="form-grid">
                    <Field label="Nombre">
                        <input type="text" value={form.name} onChange={(e) => set("name")(e.target.value)} required maxLength={60} />
                    </Field>
                    <Field label="Imagen" hint="URL o ruta (/mi-zona.png). Vacía: /nombre-de-la-zona.png">
                        <input type="text" value={form.image} onChange={(e) => set("image")(e.target.value)} placeholder={zoneImage({ name: form.name || "nueva" })} />
                    </Field>
                    <Field label="Descripción" wide>
                        <textarea rows={2} value={form.description} onChange={(e) => set("description")(e.target.value)} maxLength={300}
                            placeholder="Se muestra a los jugadores en la lista de zonas" />
                    </Field>
                </div>
            </fieldset>

            <fieldset>
                <legend>Acceso</legend>
                <div className="form-grid">
                    <Field label="Nivel máximo necesario"
                        hint={zone?.gym ? `Vacío: el nivel del gimnasio (${zone.gym.maxLevel})` : "Vacío: sin requisito de nivel"}>
                        <NumberInput value={form.requiredLevel} onChange={set("requiredLevel")} min={1} max={100} allowEmpty
                            placeholder={zone?.gym ? String(zone.gym.maxLevel) : "Sin requisito"} />
                    </Field>
                    <Field label="Medallas necesarias">
                        <NumberInput value={form.requiredBadges} onChange={set("requiredBadges")} min={0} max={50} />
                    </Field>
                </div>
                {zone && (
                    <p className="form-note">
                        <Shield size={16} aria-hidden="true" />
                        {zone.gym
                            ? <>Gimnasio: <strong>{zone.gym.name}</strong> (nivel {zone.gym.maxLevel}). <button type="button" className="link-button" onClick={() => goTo("gyms", zone.gym._id)}>Editar gimnasio</button></>
                            : <>Sin gimnasio. <button type="button" className="link-button" onClick={() => goTo("gyms")}>Crear uno en Gimnasios</button></>}
                    </p>
                )}
            </fieldset>

            <fieldset>
                <legend>Pokémon salvajes</legend>
                <div className="form-grid">
                    <Field label="Nivel mínimo" hint="Vacío: según el equipo del jugador">
                        <NumberInput value={form.wildLevel.min} onChange={setWild("min")} min={1} max={100} allowEmpty placeholder="Automático" />
                    </Field>
                    <Field label="Nivel máximo">
                        <NumberInput value={form.wildLevel.max} onChange={setWild("max")} min={1} max={100} allowEmpty placeholder="Automático" />
                    </Field>
                    <Field label="Hábitat" hint={ownList ? "Con lista propia, el hábitat solo es informativo" : "Los salvajes salen de este hábitat"}>
                        <select value={form.habitat} onChange={(e) => set("habitat")(e.target.value)}>
                            <option value="">Sin hábitat</option>
                            {habitats.map((h) => <option key={h.name} value={h.name}>{h.label.charAt(0).toUpperCase() + h.label.slice(1)} ({h.species.length} especies)</option>)}
                        </select>
                    </Field>
                </div>

                <div className="segmented" role="radiogroup" aria-label="Origen de los salvajes">
                    <button type="button" role="radio" aria-checked={!ownList} className={!ownList ? "active" : ""} onClick={() => setOwnList(false)}>
                        <Leaf size={15} aria-hidden="true" /> Los del hábitat
                    </button>
                    <button type="button" role="radio" aria-checked={ownList} className={ownList ? "active" : ""}
                        onClick={() => { setOwnList(true); if (form.species.length === 0) set("species")(habitat?.species || []); }}>
                        <Plus size={15} aria-hidden="true" /> Lista propia
                    </button>
                </div>

                {allGenerations.length > 1 && (
                    <div className="generation-toggles" role="group" aria-label="Generaciones que pueden aparecer">
                        <span className="admin-field__label">Generaciones</span>
                        {(data.catalog?.generations || []).map((g) => (
                            <label key={g.number} className="check-row">
                                <input type="checkbox" checked={form.generations.includes(g.number)} onChange={() => toggleGeneration(g.number)}
                                    disabled={form.generations.length === 1 && form.generations.includes(g.number)} />
                                {g.label}
                            </label>
                        ))}
                    </div>
                )}

                {ownList && (
                    <>
                        <div className="species-chips">
                            {form.species.length === 0 && <p className="muted">Lista vacía: añade especies.</p>}
                            {form.species.map((name) => {
                                const s = speciesByName.get(name);
                                return (
                                    <span key={name} className="species-chip">
                                        {s?.sprite && <img src={s.sprite} alt="" loading="lazy" />}
                                        {speciesLabel(name)}
                                        <button type="button" className="btn-ghost" onClick={() => toggleSpecies({ name })} aria-label={`Quitar ${name}`}>×</button>
                                    </span>
                                );
                            })}
                        </div>
                        <details className="picker-details">
                            <summary>Añadir o quitar especies ({form.species.length})</summary>
                            <SpeciesPicker selected={form.species} onPick={toggleSpecies} only={habitat?.species} onlyLabel="Del hábitat" />
                        </details>
                    </>
                )}

                <div className="spawn-table">
                    <div className="admin-section-head">
                        <h3>Qué sale y con qué probabilidad</h3>
                        <small className="muted">Ahora mismo (cambia de día a noche)</small>
                    </div>
                    {dirty && <p className="form-note">Guarda para recalcular la lista con los cambios de especies, hábitat o generaciones.</p>}
                    {!dirty && (form.spawn || []).length === 0 && <p className="form-note warn">Sin especies: en esta zona no saldrán salvajes.</p>}
                    <ul>
                        {(form.spawn || []).slice().sort((x, y) => y.chance - x.chance).map((entry) => {
                            const s = speciesByName.get(entry.name);
                            const custom = form.rarity[entry.name];
                            return (
                                <li key={entry.name} className={"spawn-row rarity-" + (custom || entry.rarity)}>
                                    {s?.sprite ? <img src={s.sprite} alt="" loading="lazy" /> : <span className="species-option__noimg">?</span>}
                                    <span className="spawn-row__name">{speciesLabel(entry.name)}<small>#{entry.id} · gen. {entry.generation}</small></span>
                                    <select value={custom || ""} onChange={(e) => setRarity(entry.name, e.target.value)} aria-label={`Rareza de ${entry.name}`}>
                                        <option value="">Auto ({rarityLabel(entry.rarity)})</option>
                                        {rarities.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                                    </select>
                                    <strong className="spawn-row__chance">{percent(entry.chance)}</strong>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="muted small">La rareza «Auto» sale de lo difícil que es capturar la especie. Si el nivel del salvaje es bajo, sale su forma anterior.</p>
                </div>
            </fieldset>

            <fieldset>
                <legend>Entrenadores de la zona</legend>
                <p className="muted small">Al buscar entrenador en esta zona sale uno de estos con pokemon de su lista (al nivel de siempre). Sin ninguno, sale un entrenador cualquiera con pokemon de la zona.</p>
                <div className="zone-trainers">
                    {form.trainers.map((trainer, i) => (
                        <article key={i} className="zone-trainer">
                            <div className="zone-trainer__fields">
                                <input type="text" value={trainer.title} placeholder="Tipo (Pescador, Montañera...)" maxLength={30}
                                    onChange={(e) => setTrainer(i, { title: e.target.value })} aria-label="Tipo de entrenador" />
                                <input type="text" value={trainer.name} placeholder="Nombre" maxLength={30}
                                    onChange={(e) => setTrainer(i, { name: e.target.value })} aria-label="Nombre del entrenador" />
                                <button type="button" className="btn-ghost danger" onClick={() => set("trainers")(form.trainers.filter((_, j) => j !== i))} aria-label="Quitar entrenador"><Trash2 size={16} /></button>
                            </div>
                            <div className="species-chips">
                                {trainer.species.map((name) => {
                                    const s = speciesByName.get(name);
                                    return (
                                        <span key={name} className="species-chip">
                                            {s?.sprite && <img src={s.sprite} alt="" loading="lazy" />}
                                            {speciesLabel(name)}
                                            <button type="button" className="btn-ghost" onClick={() => setTrainer(i, { species: trainer.species.filter((n) => n !== name) })} aria-label={`Quitar ${name}`}><X size={14} /></button>
                                        </span>
                                    );
                                })}
                                <button type="button" className="chip-button" onClick={() => setTrainerPicking(i)}><Plus size={14} aria-hidden="true" /> Especies</button>
                            </div>
                        </article>
                    ))}
                </div>
                <button type="button" className="btn-ghost add-trainer" onClick={() => set("trainers")([...form.trainers, { title: "", name: "", species: [] }])}>
                    <UserPlus size={16} aria-hidden="true" /> Añadir entrenador
                </button>
                {trainerPicking !== null && form.trainers[trainerPicking] && (
                    <Modal onClose={() => setTrainerPicking(null)}>
                        <h3>Pokemon de {form.trainers[trainerPicking].name || "este entrenador"}</h3>
                        <p className="muted small">Lleva de 2 a 6 elegidos al azar de esta lista.</p>
                        <SpeciesPicker selected={form.trainers[trainerPicking].species} only={zoneSpeciesNames}
                            onPick={(sp) => {
                                const current = form.trainers[trainerPicking].species;
                                setTrainer(trainerPicking, { species: current.includes(sp.name) ? current.filter((n) => n !== sp.name) : [...current, sp.name] });
                            }} />
                    </Modal>
                )}
            </fieldset>

            <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> {zone ? "Guardar cambios" : "Crear zona"}</button>
                {zone && (
                    <ConfirmButton onConfirm={remove} disabled={busy} icon={Trash2}
                        confirmText={zone.players ? `Sus ${zone.players} jugadores irán a la zona inicial. ¿Borrar?` : "¿Borrar la zona?"}>
                        Borrar zona
                    </ConfirmButton>
                )}
            </div>
        </form>
    );
};

/** Zonas: lista ordenable y editor. */
const AdminZones = ({ focusId }) => {
    const { data, reload } = useAdmin();
    const [run, busy] = useAction();
    const zones = data.zones || [];
    const [selectedId, setSelectedId] = useState(focusId || null);
    const [creating, setCreating] = useState(false);
    useEffect(() => { if (focusId) setSelectedId(focusId); }, [focusId]);
    const selected = zones.find((z) => z._id === selectedId) || null;

    const afterSave = (list, name) => {
        reload("zones", "gyms", "settings");
        const saved = list.find((z) => z.name === name);
        setCreating(false);
        if (saved) setSelectedId(saved._id);
    };

    const move = async (index, delta) => {
        const ids = zones.map((z) => z._id);
        const [moved] = ids.splice(index, 1);
        ids.splice(index + delta, 0, moved);
        if (await run(adminApi.reorderZones(ids))) reload("zones");
    };

    const list = (
        <div className="panel admin-list">
            <div className="admin-section-head">
                <h2>Zonas <span className="chip">{zones.length}</span></h2>
                <button type="button" className="btn-accent" onClick={() => { setCreating(true); setSelectedId(null); }}>
                    <Plus size={16} aria-hidden="true" /> Nueva
                </button>
            </div>
            <p className="muted small">El orden es el de la lista de zonas del juego.</p>
            <ul>
                {zones.map((zone, index) => (
                    <li key={zone._id} className={"admin-row" + (zone._id === selectedId ? " active" : "")}>
                        <button type="button" className="admin-row__main" onClick={() => { setSelectedId(zone._id); setCreating(false); }}>
                            <img className="admin-row__thumb" src={zoneImage(zone)} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
                            <span className="admin-row__text">
                                <strong>{zone.name}</strong>
                                <small>
                                    {zone.gym ? <><Shield size={12} aria-hidden="true" /> {zone.gym.name}</> : "Sin gimnasio"}
                                    {" · "}<Lock size={12} aria-hidden="true" /> {requirementText(zone)}
                                    {" · "}<Users size={12} aria-hidden="true" /> {zone.players}
                                </small>
                            </span>
                        </button>
                        <span className="admin-row__order">
                            <button type="button" className="btn-ghost" disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`Subir ${zone.name}`}><ArrowUp size={16} /></button>
                            <button type="button" className="btn-ghost" disabled={busy || index === zones.length - 1} onClick={() => move(index, 1)} aria-label={`Bajar ${zone.name}`}><ArrowDown size={16} /></button>
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );

    const detail = creating || selected
        ? <ZoneForm key={selected?._id || "new"} zone={creating ? null : selected} onSaved={afterSave}
            onDeleted={() => { reload("zones", "gyms"); setSelectedId(null); }} />
        : <EmptyDetail icon={MapIcon} title="Elige una zona" text="O crea una nueva: nombre, de dónde salen los salvajes y qué hace falta para entrar." />;

    return (
        <MasterDetail list={list} detail={detail} selected={Boolean(creating || selected)}
            onBack={() => { setSelectedId(null); setCreating(false); }} backLabel="Todas las zonas" />
    );
};

export default AdminZones;

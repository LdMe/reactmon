import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Map as MapIcon, Plus, Save, Shield, Trash2, Users, Lock, Leaf, UserPlus, X, Sun, Moon, Upload } from "lucide-react";
import Modal from "../../components/modal/Modal";
import adminApi from "../../utils/api/admin";
import { useAction, useAdmin, zoneImage, speciesLabel, useUnsaved, confirmDiscard, playLevel } from "./adminUtils";
import { ConfirmButton, EmptyDetail, Field, MasterDetail, NumberInput } from "./ui";
import SpeciesPicker from "./SpeciesPicker";
import Sprite from "../../components/pokemon/Sprite";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import { getRegions } from "../../utils/api/regions";
import ZoneBackdrop from "../../components/zone/ZoneBackdrop";
import { prepareImage } from "../../utils/imageUpload";
import { dayImage } from "../../utils/zoneArt";

/** Horarios automáticos de las especies en una zona (ver spawns.js en la API) */
const TIME_PROFILE_LABELS = { day: "solo de día", night: "solo de noche", "more-day": "más de día", "more-night": "más de noche" };

/** Campo de imagen: URL o ruta escrita a mano, o subir un archivo (se reduce y se pasa a WebP). */
const ImageField = ({ label, hint, value, onChange, placeholder }) => {
    const { notify } = useAdmin();
    const [uploading, setUploading] = useState(false);
    const upload = async (file) => {
        if (!file) return;
        setUploading(true);
        try {
            const result = await adminApi.uploadImage(await prepareImage(file));
            if (result.error) notify(result.error, "error");
            else {
                onChange(result.url);
                notify("Imagen subida: guarda la zona para usarla");
            }
        } catch (e) {
            notify(e.message || "No se ha podido preparar la imagen", "error");
        } finally {
            setUploading(false);
        }
    };
    return (
        <Field label={label} hint={hint}>
            <div className="image-field">
                <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
                <label className={"btn image-field__upload" + (uploading ? " busy" : "")}>
                    <Upload size={16} aria-hidden="true" /> {uploading ? "Subiendo..." : "Subir"}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={uploading}
                        onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                {value && <button type="button" className="btn-ghost" onClick={() => onChange("")} aria-label={`Quitar ${label.toLowerCase()}`}><X size={16} /></button>}
            </div>
        </Field>
    );
};

const EMPTY_ZONE = {
    name: "", description: "", image: "", nightImage: "", habitat: "", species: [],
    requiredLevel: null, requiredBadges: 0, requiredChampion: false, wildLevel: { min: null, max: null }, trainerLevel: { min: null, max: null },
    generations: null, rarity: {}, timeRarity: { day: {}, night: {} }, trainers: [], spawn: [],
};

const percent = (chance) => (chance >= 0.1 ? `${Math.round(chance * 100)} %` : `${(chance * 100).toFixed(1)} %`);

/** Requisitos de una zona en una línea ("Nivel 20 · 2 medallas"). */
const requirementText = (zone) => {
    const parts = [];
    if (zone.requirements.level > 0) parts.push(`Nivel ${zone.requirements.level}`);
    if (zone.requirements.badges > 0) parts.push(`${zone.requirements.badges} medalla${zone.requirements.badges === 1 ? "" : "s"}`);
    return parts.join(" · ") || "Libre";
};

const ZoneForm = ({ zone, onSaved, onDeleted, onDraft }) => {
    const { data, goTo } = useAdmin();
    const allGenerations = useMemo(() => (data.catalog?.generations || []).map((g) => g.number), [data.catalog]);
    const initial = (z) => (z ? { ...EMPTY_ZONE, ...z } : { ...EMPTY_ZONE, generations: allGenerations });
    const original = useMemo(() => ({ ...initial(zone), ownList: Boolean(zone?.species?.length) }), [zone, allGenerations]); // eslint-disable-line react-hooks/exhaustive-deps
    const [form, setForm] = useState(initial(zone));
    const [ownList, setOwnList] = useState(Boolean(zone?.species?.length));
    const dirty = useUnsaved({ ...form, ownList }, original, onDraft);
    // Sin imagen propia, la imagen sale del nombre: al renombrar se conserva la que tenía
    const imageFor = (f) => f.image || (zone && !zone.image && f.name !== zone.name ? zoneImage(zone) : "");
    const discard = () => { setForm(initial(zone)); setOwnList(Boolean(zone?.species?.length)); };
    const [trainerPicking, setTrainerPicking] = useState(null);
    // Tipos de entrenador (pestaña Entrenadores): el título de cada entrenador se elige de sus títulos
    const [trainerTypes, setTrainerTypes] = useState([]);
    useEffect(() => { adminApi.trainerTypes().then((list) => Array.isArray(list) && setTrainerTypes(list)); }, []);
    const [regions, setRegions] = useState([]);
    useEffect(() => { getRegions().then((data) => Array.isArray(data?.regions) && setRegions(data.regions)); }, []);
    const typeOfTitle = (title) => trainerTypes.find((t) => (t.titles || []).includes(title)) || null;
    // Vista previa de lo que sale con los cambios sin guardar (de día y de noche)
    const [preview, setPreview] = useState({ now: null, spawn: zone?.spawn || [], loading: false });
    const [time, setTime] = useState(null);
    const [run, busy] = useAction();
    useEffect(() => {
        setForm(initial(zone));
        setOwnList(Boolean(zone?.species?.length));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [zone]);
    const previewKey = JSON.stringify([form.name, form.habitat, ownList ? form.species : [], form.generations, form.rarity, form.timeRarity]);
    useEffect(() => {
        let cancelled = false;
        setPreview((p) => ({ ...p, loading: true }));
        const timer = setTimeout(async () => {
            const result = await adminApi.previewZone({
                name: form.name, habitat: form.habitat, species: ownList ? form.species : [], generations: form.generations, rarity: form.rarity, timeRarity: form.timeRarity,
            });
            if (!cancelled && !result?.error) setPreview({ now: result.now, spawn: result.spawn, loading: false });
        }, 300);
        return () => { cancelled = true; clearTimeout(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [previewKey]);
    const shownTime = time || preview.now || "day";
    const rarities = data.catalog?.rarities || [];
    const rarityLabel = (key) => rarities.find((r) => r.key === key)?.label || key;

    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const setWild = (key) => (value) => setForm((f) => ({ ...f, wildLevel: { ...f.wildLevel, [key]: value } }));
    const setTrainerLevel = (key) => (value) => setForm((f) => ({ ...f, trainerLevel: { ...(f.trainerLevel || {}), [key]: value } }));
    const toggleGeneration = (n) => set("generations")(form.generations.includes(n) ? form.generations.filter((g) => g !== n) : [...form.generations, n].sort());
    /**
     * Rareza de una especie en el momento que se está viendo (día o noche). "" = automática; "none" = no sale.
     * Si tenía una rareza para los dos momentos (zonas antiguas), primero se reparte entre día y noche.
     */
    const timeRarityOf = (f) => ({ day: { ...(f.timeRarity?.day || {}) }, night: { ...(f.timeRarity?.night || {}) } });
    const chosenRarity = (name, time) => form.timeRarity?.[time]?.[name] ?? form.rarity?.[name] ?? "";
    const setRarity = (name, time, tier) => setForm((f) => {
        const rarity = { ...f.rarity };
        const timeRarity = timeRarityOf(f);
        if (rarity[name]) {
            for (const t of ["day", "night"]) timeRarity[t][name] ??= rarity[name];
            delete rarity[name];
        }
        if (tier) timeRarity[time][name] = tier; else delete timeRarity[time][name];
        return { ...f, rarity, timeRarity };
    });
    const setTrainer = (i, changes) => setForm((f) => ({ ...f, trainers: f.trainers.map((t, j) => (j === i ? { ...t, ...changes } : t)) }));
    const zoneSpeciesNames = preview.spawn.map((e) => e.name);
    const habitats = data.habitats || [];
    const habitat = habitats.find((h) => h.name === form.habitat);
    const speciesByName = useMemo(() => new Map((data.species || []).map((s) => [s.name, s])), [data.species]);
    const toggleSpecies = (s) => {
        setForm((f) => ({
            ...f,
            species: f.species.includes(s.name) ? f.species.filter((n) => n !== s.name) : [...f.species, s.name],
        }));
    };

    const save = async () => {
        const body = {
            name: form.name, description: form.description, image: imageFor(form), nightImage: form.nightImage, habitat: form.habitat,
            species: ownList ? form.species : [],
            requiredLevel: form.requiredLevel || null, requiredBadges: form.requiredBadges || 0, requiredChampion: Boolean(form.requiredChampion),
            wildLevel: { min: form.wildLevel.min || null, max: form.wildLevel.max || null },
            trainerLevel: { min: form.trainerLevel?.min || null, max: form.trainerLevel?.max || null },
            generations: form.generations, rarity: form.rarity, timeRarity: form.timeRarity, region: form.region || undefined,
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
            <div className="zone-preview">
                <ZoneBackdrop zone={{ ...form, image: imageFor(form), name: form.name || "nueva" }} night={shownTime === "night"} />
                <div className="segmented zone-preview__time" role="radiogroup" aria-label="Ver la zona de día o de noche">
                    {[["day", "Día", Sun], ["night", "Noche", Moon]].map(([key, label, Icon]) => (
                        <button key={key} type="button" role="radio" aria-checked={shownTime === key} className={shownTime === key ? "active" : ""} onClick={() => setTime(key)}>
                            <Icon size={14} aria-hidden="true" /> {label}
                        </button>
                    ))}
                </div>
                <div className="zone-preview__text">
                    <h2>{form.name || "Zona nueva"}</h2>
                    {zone && <span className="chip"><Users size={13} aria-hidden="true" /> {zone.players === 1 ? "1 jugador aquí" : `${zone.players} jugadores aquí`}</span>}
                    {shownTime === "night" && !form.nightImage && <span className="chip">Sin imagen de noche: se oscurece la de día</span>}
                </div>
            </div>

            <fieldset>
                <legend>Datos</legend>
                <div className="form-grid">
                    <Field label="Nombre">
                        <input type="text" value={form.name} onChange={(e) => set("name")(e.target.value)} required maxLength={60} />
                    </Field>
                    <ImageField label="Imagen de día" hint="Sube una o escribe una URL o ruta (/mi-zona.png). Vacía: /nombre-de-la-zona.png"
                        value={form.image} onChange={(v) => { set("image")(v); setTime("day"); }}
                        placeholder={zone && !zone.image ? zoneImage(zone) : zoneImage({ name: form.name || "nueva" })} />
                    <ImageField label="Imagen de noche" hint="De 21:00 a 7:00. Vacía: la de día oscurecida con estrellas"
                        value={form.nightImage} onChange={(v) => { set("nightImage")(v); setTime("night"); }} placeholder="Sin imagen de noche" />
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
                        hint={zone?.gym ? `Nivel real del jugador. Vacío: el del combate de su gimnasio (${playLevel(zone.gym.maxLevel, 0, data.levels)})` : "Nivel real del jugador. Vacío: sin requisito de nivel"}>
                        <NumberInput value={form.requiredLevel} onChange={set("requiredLevel")} min={1} max={100} allowEmpty
                            placeholder={zone?.gym ? String(playLevel(zone.gym.maxLevel, 0, data.levels)) : "Sin requisito"} />
                    </Field>
                    <Field label="Región" hint="Los jugadores solo ven las zonas de la región en la que están">
                        <select value={form.region || ""} onChange={(e) => set("region")(e.target.value)}>
                            <option value="">Según su generación</option>
                            {regions.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
                        </select>
                    </Field>
                    <Field label="Medallas necesarias" hint="De su región">
                        <NumberInput value={form.requiredBadges} onChange={set("requiredBadges")} min={0} max={50} />
                    </Field>
                    <label className="check-row wide-check">
                        <input type="checkbox" checked={Boolean(form.requiredChampion)} onChange={(e) => set("requiredChampion")(e.target.checked)} />
                        Hay que haber ganado la Liga de su región (zonas del final)
                    </label>
                </div>
                {zone && (
                    <p className="form-note">
                        <Shield size={16} aria-hidden="true" />
                        {zone.gym
                            ? <>Gimnasio: <strong>{zone.gym.name}</strong> (nivel {playLevel(zone.gym.maxLevel, 0, data.levels)}; escrito {zone.gym.maxLevel}). <button type="button" className="link-button" onClick={() => goTo("gyms", zone.gym._id)}>Editar gimnasio</button></>
                            : <>Sin gimnasio. <button type="button" className="link-button" onClick={() => goTo("gyms")}>Crear uno en Gimnasios</button></>}
                    </p>
                )}
            </fieldset>

            <fieldset>
                <legend>Pokémon salvajes</legend>
                <div className="form-grid">
                    <Field label="Nivel mínimo" hint="Vacío (lo normal): del nivel del gimnasio de la zona − 15 al nivel máximo del jugador, sin pasar de su pokemon más alto. Con rango, escrito como los gimnasios (5–60) y se pasa a la curva de cada región">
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
                                        <Sprite src={s?.sprite || null} id={s?.id} loading="lazy" />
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

                <div className={"spawn-table" + (preview.loading ? " loading" : "")}>
                    <div className="admin-section-head">
                        <h3>Qué sale y con qué probabilidad</h3>
                        <div className="segmented" role="radiogroup" aria-label="Momento del día">
                            {[["day", "Día", Sun], ["night", "Noche", Moon]].map(([key, label, Icon]) => (
                                <button key={key} type="button" role="radio" aria-checked={shownTime === key} className={shownTime === key ? "active" : ""} onClick={() => setTime(key)}>
                                    <Icon size={15} aria-hidden="true" /> {label}{preview.now === key && <small>ahora</small>}
                                </button>
                            ))}
                        </div>
                    </div>
                    <p className="muted small">
                        De 7:00 a 21:00 es de día. La rareza se elige para el momento que estés viendo: cambia de pestaña para
                        ponerle otra de noche, o «No sale» para que solo aparezca de día o solo de noche.
                        Se actualiza sin guardar.
                    </p>
                    {!preview.loading && preview.spawn.length === 0 && <p className="form-note warn">Sin especies: en esta zona no saldrán salvajes.</p>}
                    {!preview.loading && preview.spawn.length > 0 && preview.spawn.every((e) => !e[shownTime]) &&
                        <p className="form-note warn">{shownTime === "day" ? "De día" : "De noche"} no sale ninguno: los jugadores no encontrarán salvajes a esa hora.</p>}
                    <ul>
                        {preview.spawn.slice().sort((x, y) => y[shownTime] - x[shownTime] || x.id - y.id).map((entry) => {
                            const s = speciesByName.get(entry.name);
                            const chosen = chosenRarity(entry.name, shownTime);
                            const effective = entry[`${shownTime}Rarity`] || entry.rarity;
                            const other = shownTime === "day" ? entry.night : entry.day;
                            // Cuánto más (o menos) sale que en el otro momento; si en el otro no sale, cuenta como más
                            const change = other ? entry[shownTime] / other : entry[shownTime] > 0 ? Infinity : 1;
                            const otherTime = shownTime === "day" ? "night" : "day";
                            const otherChosen = chosenRarity(entry.name, otherTime);
                            return (
                                <li key={entry.name} className={"spawn-row rarity-" + effective + (effective === "none" ? " off" : "")}>
                                    <Sprite src={s?.sprite || null} id={s?.id ?? entry.id} loading="lazy" />
                                    <span className="spawn-row__name">
                                        {speciesLabel(entry.name)}
                                        <small>
                                            #{entry.id} · gen. {entry.generation}
                                            {otherChosen === "none" && ` · solo de ${shownTime === "day" ? "día" : "noche"}`}
                                            {/* Horario automático de la especie en esta zona (si no se elige a mano) */}
                                            {!chosen && !otherChosen && entry.timeProfile && entry.timeProfile !== "both" && ` · ${TIME_PROFILE_LABELS[entry.timeProfile]}`}
                                            {otherChosen && otherChosen !== "none" && otherChosen !== chosen && ` · de ${otherTime === "day" ? "día" : "noche"}: ${rarityLabel(otherChosen).toLowerCase()}`}
                                        </small>
                                    </span>
                                    <select value={chosen} onChange={(e) => setRarity(entry.name, shownTime, e.target.value)}
                                        aria-label={`Rareza de ${entry.name} de ${shownTime === "day" ? "día" : "noche"}`}>
                                        <option value="">Auto ({!chosen && effective === "none" ? "no sale" : rarityLabel(entry.autoRarity || entry.rarity)})</option>
                                        {rarities.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                                        <option value="none">No sale {shownTime === "day" ? "de día" : "de noche"}</option>
                                    </select>
                                    <strong className="spawn-row__chance" title={`De día ${percent(entry.day)} · de noche ${percent(entry.night)}`}>
                                        {effective === "none" ? "—" : percent(entry[shownTime])}
                                        {effective !== "none" && change > 1.3 && <small className="up">▲</small>}
                                        {effective !== "none" && change < 0.77 && <small className="down">▼</small>}
                                    </strong>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="muted small">
                        «Auto» sale de lo difícil que es capturar la especie, y cada especie tiene en cada zona su horario (solo de día,
                        solo de noche, más de día, más de noche o igual), fijo y sorteado según la especie. En cada zona hay alguna solo
                        de día y otra solo de noche. Una rareza elegida a mano vale tal cual. Los iniciales no salen salvajes.
                        ▲▼: sale más o menos que en el otro momento del día. Si el nivel del salvaje es bajo, sale su forma anterior.
                    </p>
                </div>
            </fieldset>

            <fieldset>
                <legend>Entrenadores de la zona</legend>
                <p className="muted small">Al buscar entrenador en esta zona sale uno de estos con pokemon de su lista. Sin ninguno, sale un entrenador cualquiera con pokemon de la zona.</p>
                <p className="muted small">Sin rango (lo normal), sus pokemon salen del nivel del gimnasio de la zona − 15 al nivel máximo del jugador, sin pasar en más de 5 a la media de sus tres mejores, y tirando hacia arriba: son más duros que los salvajes. Con un rango (escrito como los gimnasios, 5–60, y pasado a la curva de cada región), se adaptan al equipo del jugador sin salir de él.</p>
                <div className="form-grid">
                    <Field label="Nivel mínimo de los entrenadores" hint="Vacío: sin mínimo">
                        <NumberInput value={form.trainerLevel?.min ?? null} onChange={setTrainerLevel("min")} min={1} max={100} allowEmpty placeholder="Sin mínimo" />
                    </Field>
                    <Field label="Nivel máximo de los entrenadores" hint="Vacío: sin máximo">
                        <NumberInput value={form.trainerLevel?.max ?? null} onChange={setTrainerLevel("max")} min={1} max={100} allowEmpty placeholder="Sin máximo" />
                    </Field>
                </div>
                <div className="zone-trainers">
                    {form.trainers.map((trainer, i) => (
                        <article key={i} className="zone-trainer">
                            <div className="zone-trainer__fields">
                                <TrainerSprite sprite={typeOfTitle(trainer.title)?.sprite || null} size={40} />
                                {/* El título decide su tipo: frases y aspecto (pestaña Entrenadores) */}
                                <select value={trainer.title} onChange={(e) => setTrainer(i, { title: e.target.value })} aria-label="Tipo de entrenador">
                                    <option value="">Elige el tipo...</option>
                                    {trainer.title && !typeOfTitle(trainer.title) && <option value={trainer.title}>{trainer.title} (sin tipo: frases genéricas)</option>}
                                    {trainerTypes.map((t) => (
                                        <optgroup key={t.key} label={t.name}>
                                            {(t.titles || []).map((title) => <option key={title} value={title}>{title}</option>)}
                                        </optgroup>
                                    ))}
                                </select>
                                <input type="text" value={trainer.name} placeholder="Nombre (o varios: Tomás, Jon). Vacío: uno de su tipo" maxLength={200}
                                    onChange={(e) => setTrainer(i, { name: e.target.value })} aria-label="Nombre del entrenador"
                                    title="Si pones varios separados por comas, cada vez sale uno al azar. Vacío: uno de los nombres de su título (pestaña Entrenadores)" />
                                <button type="button" className="btn-ghost danger" onClick={() => set("trainers")(form.trainers.filter((_, j) => j !== i))} aria-label="Quitar entrenador"><Trash2 size={16} /></button>
                            </div>
                            <div className="species-chips">
                                {trainer.species.map((name) => {
                                    const s = speciesByName.get(name);
                                    return (
                                        <span key={name} className="species-chip">
                                            <Sprite src={s?.sprite || null} id={s?.id} loading="lazy" />
                                            {speciesLabel(name)}
                                            <button type="button" className="btn-ghost" onClick={() => setTrainer(i, { species: trainer.species.filter((n) => n !== name) })} aria-label={`Quitar ${name}`}><X size={14} /></button>
                                        </span>
                                    );
                                })}
                                <button type="button" className="chip-toggle" onClick={() => setTrainerPicking(i)}><Plus size={14} aria-hidden="true" /> Especies</button>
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

            <div className={"form-actions" + (dirty ? " dirty" : "")}>
                {dirty && <span className="form-actions__note">Cambios sin guardar</span>}
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> {zone ? "Guardar cambios" : "Crear zona"}</button>
                {dirty && zone && <button type="button" className="btn-ghost" onClick={discard}>Descartar</button>}
                {zone && !dirty && (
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
    // Borrador del formulario abierto: la lista enseña los cambios antes de guardar
    const [draft, setDraft] = useState(null);
    const open = (id, isNew = false) => {
        if (!confirmDiscard(draft)) return;
        setDraft(null);
        setSelectedId(id);
        setCreating(isNew);
    };
    const withDraft = (zone) => (draft && zone._id === selectedId && !creating
        ? { ...zone, name: draft.name || zone.name, image: draft.image || zone.image || zoneImage(zone), unsaved: true }
        : zone);

    const afterSave = (list, name) => {
        setDraft(null);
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
                <button type="button" className="btn-accent" onClick={() => open(null, true)}>
                    <Plus size={16} aria-hidden="true" /> Nueva
                </button>
            </div>
            <p className="muted small">El orden es el de la lista de zonas del juego.</p>
            <ul>
                {creating && (
                    <li className="admin-row active">
                        <span className="admin-row__main">
                            <span className="admin-row__thumb icon"><Plus size={20} aria-hidden="true" /></span>
                            <span className="admin-row__text"><strong>{draft?.name || "Zona nueva"}</strong><small>Sin crear todavía</small></span>
                        </span>
                    </li>
                )}
                {zones.map(withDraft).map((zone, index) => (
                    <li key={zone._id} className={"admin-row" + (zone._id === selectedId ? " active" : "")}>
                        <button type="button" className="admin-row__main" onClick={() => zone._id !== selectedId && open(zone._id)}>
                            <img className="admin-row__thumb" src={dayImage(zone)} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
                            <span className="admin-row__text">
                                <strong>{zone.name} {zone.unsaved && <span className="unsaved-dot" title="Cambios sin guardar" aria-label="Cambios sin guardar" />}</strong>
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
        ? <ZoneForm key={selected?._id || "new"} zone={creating ? null : selected} onSaved={afterSave} onDraft={setDraft}
            onDeleted={() => { reload("zones", "gyms"); setSelectedId(null); }} />
        : <EmptyDetail icon={MapIcon} title="Elige una zona" text="O crea una nueva: nombre, de dónde salen los salvajes y qué hace falta para entrar." />;

    return (
        <MasterDetail list={list} detail={detail} selected={Boolean(creating || selected)}
            onBack={() => open(null)} backLabel="Todas las zonas" />
    );
};

export default AdminZones;

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Crown, Plus, Save, Shield, Trash2, UserPlus, X, MapPin } from "lucide-react";
import adminApi from "../../utils/api/admin";
import Modal from "../../components/modal/Modal";
import { useAction, useAdmin, speciesLabel, useUnsaved, confirmDiscard, playLevel, playLevelsText } from "./adminUtils";
import { ConfirmButton, EmptyDetail, Field, MasterDetail, NumberInput } from "./ui";
import SpeciesPicker from "./SpeciesPicker";
import Sprite from "../../components/pokemon/Sprite";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import { getRegions } from "../../utils/api/regions";

const MAX_TEAM = 6;
const EMPTY_REWARDS = { levelBonus: null, items: [], pokemon: { species: "", level: 0 }, pack: "" };
const EMPTY_GYM = { name: "", maxLevel: 10, types: [], zone: null, trainers: [], league: false, leader: "", sprite: "", dialogue: { before: "", after: "", win: "" }, rewards: EMPTY_REWARDS };

const TrainerCard = ({ trainer, index, total, isLeader, speciesById, onChange, onMove, onRemove, onAddPokemon }) => {
    const setPokemon = (i, changes) => onChange({ ...trainer, pokemons: trainer.pokemons.map((p, j) => (j === i ? { ...p, ...changes } : p)) });
    const removePokemon = (i) => onChange({ ...trainer, pokemons: trainer.pokemons.filter((_, j) => j !== i) });
    return (
        <article className={"admin-trainer-card" + (isLeader ? " leader" : "")}>
            <header>
                <span className="admin-trainer-card__step">{isLeader ? <><Crown size={14} aria-hidden="true" /> Líder</> : `Combate ${index + 1}`}</span>
                <input type="text" value={trainer.name} placeholder={isLeader ? "Nombre del líder" : "Nombre del entrenador"}
                    onChange={(e) => onChange({ ...trainer, name: e.target.value })} aria-label="Nombre del entrenador" maxLength={60} />
                <span className="admin-trainer-card__tools">
                    <button type="button" className="btn-ghost" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Antes"><ArrowUp size={16} /></button>
                    <button type="button" className="btn-ghost" disabled={index === total - 1} onClick={() => onMove(1)} aria-label="Después"><ArrowDown size={16} /></button>
                    <button type="button" className="btn-ghost danger" onClick={onRemove} aria-label="Quitar entrenador"><Trash2 size={16} /></button>
                </span>
            </header>
            <ul className="trainer-team">
                {trainer.pokemons.map((p, i) => {
                    const s = speciesById.get(p.id);
                    return (
                        <li key={i}>
                            <Sprite src={s?.sprite || null} id={s?.id} loading="lazy" />
                            <span className="trainer-team__name">{speciesLabel(s?.name || p.name)}</span>
                            <label>
                                <span>Nv.</span>
                                <NumberInput value={p.level} onChange={(level) => setPokemon(i, { level })} min={1} max={100} aria-label={`Nivel de ${p.name}`} />
                            </label>
                            <button type="button" className="btn-ghost" onClick={() => removePokemon(i)} aria-label={`Quitar ${p.name}`}><X size={16} /></button>
                        </li>
                    );
                })}
                {trainer.pokemons.length < MAX_TEAM && (
                    <li className="trainer-team__add">
                        <button type="button" className="btn-ghost" onClick={onAddPokemon}><Plus size={16} aria-hidden="true" /> Añadir pokemon ({trainer.pokemons.length}/{MAX_TEAM})</button>
                    </li>
                )}
            </ul>
        </article>
    );
};

const GymForm = ({ gym, onSaved, onDeleted, onDraft }) => {
    const { data } = useAdmin();
    const original = useMemo(() => (gym ? { ...EMPTY_GYM, ...gym, zone: gym.zone?._id || null, rewards: { ...EMPTY_REWARDS, ...gym.rewards } } : EMPTY_GYM), [gym]);
    const [packs, setPacks] = useState([]);
    useEffect(() => { adminApi.packs().then((s) => !s?.error && setPacks(s.packs || [])); }, []);
    const [appearances, setAppearances] = useState([]);
    const [regions, setRegions] = useState([]);
    useEffect(() => { getRegions().then((data) => Array.isArray(data?.regions) && setRegions(data.regions)); }, []);
    useEffect(() => { adminApi.appearances().then((list) => Array.isArray(list) && setAppearances(list)); }, []);
    const [form, setForm] = useState(original);
    const [picking, setPicking] = useState(null); // índice del entrenador al que se añade un pokemon
    const [run, busy] = useAction();
    useEffect(() => { setForm(original); }, [original]);
    const dirty = useUnsaved(form, original, onDraft);

    const speciesById = useMemo(() => new Map((data.species || []).map((s) => [s.id, s])), [data.species]);
    const zones = data.zones || [];
    const types = data.types || [];
    const bonus = data.settings?.gymLevelBonus ?? 10;
    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const setDialogue = (key) => (e) => setForm((f) => ({ ...f, dialogue: { ...f.dialogue, [key]: e.target.value } }));
    const setRewards = (changes) => setForm((f) => ({ ...f, rewards: { ...f.rewards, ...changes } }));
    const items = data.items || [];
    const rewardItems = form.rewards.items || [];
    const setRewardItem = (i, changes) => setRewards({ items: rewardItems.map((r, j) => (j === i ? { ...r, ...changes } : r)) });

    const setTrainer = (i, trainer) => setForm((f) => ({ ...f, trainers: f.trainers.map((t, j) => (j === i ? trainer : t)) }));
    const moveTrainer = (i, delta) => setForm((f) => {
        const trainers = [...f.trainers];
        const [moved] = trainers.splice(i, 1);
        trainers.splice(i + delta, 0, moved);
        return { ...f, trainers };
    });
    const addTrainer = () => setForm((f) => ({ ...f, trainers: [...f.trainers, { name: "", pokemons: [] }] }));
    const removeTrainer = (i) => setForm((f) => ({ ...f, trainers: f.trainers.filter((_, j) => j !== i) }));
    const toggleType = (name) => set("types")(form.types.includes(name) ? form.types.filter((t) => t !== name) : [...form.types, name]);

    const addPokemon = (species) => {
        const trainer = form.trainers[picking];
        if (!trainer || trainer.pokemons.length >= MAX_TEAM) return;
        setTrainer(picking, { ...trainer, pokemons: [...trainer.pokemons, { id: species.id, name: species.name, level: form.maxLevel || 10 }] });
        if (trainer.pokemons.length + 1 >= MAX_TEAM) setPicking(null);
    };

    const save = async () => {
        const body = {
            name: form.name, maxLevel: form.maxLevel, types: form.types, zone: form.league ? null : form.zone || null, league: form.league,
            ...(form.league ? { region: form.region || "auria" } : {}),
            leader: form.leader, sprite: form.sprite || null, dialogue: form.dialogue,
            rewards: { ...form.rewards, levelBonus: form.rewards.levelBonus === "" ? null : form.rewards.levelBonus },
            trainers: form.trainers.map((t) => ({ name: t.name, pokemons: t.pokemons.map(({ id, level }) => ({ id, level })) })),
        };
        const gyms = await run(gym ? adminApi.updateGym(gym._id, body) : adminApi.createGym(body), gym ? "Gimnasio guardado" : "Gimnasio creado");
        if (gyms) onSaved(gyms, form.name);
    };

    const remove = async () => {
        if (await run(adminApi.deleteGym(gym._id), "Gimnasio borrado")) onDeleted();
    };

    const pickingTrainer = picking !== null ? form.trainers[picking] : null;
    // Especies que salen en la zona del gimnasio (para elegirlas sin tener que saberlas de antemano)
    const zoneSpecies = zones.find((z) => z._id === form.zone)?.spawn?.map((e) => e.name) || null;

    return (
        <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <h2 className="admin-form__title"><Shield size={22} aria-hidden="true" /> {form.name || "Gimnasio nuevo"}</h2>

            <fieldset>
                <legend>Datos</legend>
                <div className="form-grid">
                    <Field label="Nombre">
                        <input type="text" value={form.name} onChange={(e) => set("name")(e.target.value)} required maxLength={60} />
                    </Field>
                    <Field label="Zona" hint={form.league ? "La Liga no está en ninguna zona" : undefined}>
                        <select value={form.league ? "" : form.zone || ""} onChange={(e) => set("zone")(e.target.value || null)} disabled={form.league}>
                            <option value="">Sin zona (no se puede jugar)</option>
                            {zones.map((z) => {
                                const taken = z.gym && z.gym._id !== gym?._id;
                                return <option key={z._id} value={z._id} disabled={taken}>{z.name}{taken ? ` (ya tiene ${z.gym.name})` : ""}</option>;
                            })}
                        </select>
                    </Field>
                    <label className="check-row wide-check">
                        <input type="checkbox" checked={form.league} onChange={(e) => set("league")(e.target.checked)} />
                        Es la Liga Pokémon (Alto Mando y campeón: se entra con las medallas de su región)
                    </label>
                    {form.league &&
                        <Field label="Región de la Liga" hint="Una Liga por región">
                            <select value={form.region || "auria"} onChange={(e) => set("region")(e.target.value)}>
                                {regions.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
                            </select>
                        </Field>}
                    <Field label="Nivel del gimnasio (escrito)" wide
                        hint={`Escrito en la escala de siempre (5 a 60, la Liga a 60); el juego lo pasa a su curva: hasta 50 en la primera región, 75 en la segunda y 100 en la tercera. ${playLevelsText(form.maxLevel, form.rewards.levelBonus ?? (form.league ? 0 : bonus), data.levels)}. Los equipos se colocan solos: el líder, de 5 por debajo al nivel del combate (su estrella, justo a ese nivel); los demás, de 10 a 5 por debajo.`}>
                        <NumberInput value={form.maxLevel} onChange={set("maxLevel")} min={1} max={100} />
                    </Field>
                </div>
                <div className="type-toggles" role="group" aria-label="Tipos del gimnasio">
                    {types.map((t) => (
                        <button key={t.name} type="button" className={"type-toggle" + (form.types.includes(t.name) ? " active" : "")}
                            aria-pressed={form.types.includes(t.name)} onClick={() => toggleType(t.name)}>
                            <span className={t.name + " type__name"}>{t.label}</span>
                        </button>
                    ))}
                </div>
            </fieldset>

            <fieldset>
                <legend>Historia y premios</legend>
                <div className="form-grid">
                    <Field label="Líder" hint="Nombre que aparece en sus frases">
                        <input type="text" value={form.leader} onChange={(e) => set("leader")(e.target.value)} maxLength={60} />
                    </Field>
                    <Field label="Aspecto del líder" hint="Se ve en el combate y es el premio de la medalla. Por defecto, el de su nombre (si lo tiene).">
                        <div className="sprite-pick">
                            <TrainerSprite sprite={form.sprite || gym?.defaultSprite || null} size={48} />
                            <select value={form.sprite || ""} onChange={(e) => set("sprite")(e.target.value)}>
                                <option value="">Por defecto{gym?.defaultSprite ? ` (${gym.defaultSprite})` : ""}</option>
                                {appearances.map((a) => <option key={a.key} value={a.key}>{a.name} ({a.key})</option>)}
                            </select>
                        </div>
                    </Field>
                    <Field label="Sube el nivel máximo" hint={`Niveles sobre el del gimnasio. Vacío: ${bonus} (Ajustes); 0: no sube.`}>
                        <input type="number" min={0} max={50} value={form.rewards.levelBonus ?? ""} placeholder={String(bonus)}
                            onChange={(e) => setRewards({ levelBonus: e.target.value === "" ? null : Number(e.target.value) })} />
                    </Field>
                    <Field label="Dice al empezar" wide>
                        <input type="text" value={form.dialogue.before} onChange={setDialogue("before")} maxLength={200} />
                    </Field>
                    <Field label="Dice al perder" wide>
                        <input type="text" value={form.dialogue.after} onChange={setDialogue("after")} maxLength={200} />
                    </Field>
                    <Field label="Dice si gana" wide hint="Vacío: una frase al azar de su tipo de entrenador (pestaña Frases)">
                        <input type="text" value={form.dialogue.win || ""} onChange={setDialogue("win")} maxLength={200} />
                    </Field>
                </div>
                <p className="muted small">Premios de la primera victoria, además de la medalla y el dinero:</p>
                <ul className="reward-list">
                    {rewardItems.map((r, i) => (
                        <li key={i}>
                            <select value={r.item} onChange={(e) => setRewardItem(i, { item: e.target.value })} aria-label="Objeto de premio">
                                {items.map((it) => <option key={it.key} value={it.key}>{it.name}</option>)}
                            </select>
                            <NumberInput value={r.quantity} onChange={(quantity) => setRewardItem(i, { quantity })} min={1} max={99} aria-label="Cantidad" />
                            <button type="button" className="btn-ghost" onClick={() => setRewards({ items: rewardItems.filter((_, j) => j !== i) })} aria-label="Quitar objeto"><X size={16} /></button>
                        </li>
                    ))}
                </ul>
                {rewardItems.length < 10 && (
                    <button type="button" className="btn-ghost add-trainer" onClick={() => setRewards({ items: [...rewardItems, { item: items[0]?.key || "potion", quantity: 1 }] })}>
                        <Plus size={16} aria-hidden="true" /> Añadir objeto de premio
                    </button>
                )}
                <div className="form-grid">
                    <Field label="Pokemon de regalo" hint="Nombre en inglés de PokeAPI (p. ej. lapras). Vacío: ninguno.">
                        <input type="text" value={form.rewards.pokemon?.species || ""} onChange={(e) => setRewards({ pokemon: { ...form.rewards.pokemon, species: e.target.value.trim().toLowerCase() } })} />
                    </Field>
                    <Field label="Nivel del regalo" hint="0: el del gimnasio">
                        <NumberInput value={form.rewards.pokemon?.level || 0} onChange={(level) => setRewards({ pokemon: { ...form.rewards.pokemon, level } })} min={0} max={100} />
                    </Field>
                    <Field label="Sobre de premio">
                        <select value={form.rewards.pack || ""} onChange={(e) => setRewards({ pack: e.target.value })}>
                            <option value="">Ninguno</option>
                            {packs.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
                        </select>
                    </Field>
                </div>
            </fieldset>

            <fieldset>
                <legend>Entrenadores</legend>
                <p className="muted small">Se lucha contra ellos en orden; el último es el líder. Entre combate y combate el jugador no se cura.</p>
                {form.trainers.length === 0 && <p className="form-note warn">Sin entrenadores el gimnasio no se puede jugar.</p>}
                <div className="trainer-list">
                    {form.trainers.map((trainer, i) => (
                        <TrainerCard key={i} trainer={trainer} index={i} total={form.trainers.length} isLeader={i === form.trainers.length - 1 && form.trainers.length > 1}
                            speciesById={speciesById} onChange={(t) => setTrainer(i, t)} onMove={(d) => moveTrainer(i, d)}
                            onRemove={() => removeTrainer(i)} onAddPokemon={() => setPicking(i)} />
                    ))}
                </div>
                {form.trainers.length < 10 && (
                    <button type="button" className="btn-ghost add-trainer" onClick={addTrainer}><UserPlus size={16} aria-hidden="true" /> Añadir entrenador</button>
                )}
            </fieldset>

            <div className={"form-actions" + (dirty ? " dirty" : "")}>
                {dirty && <span className="form-actions__note">Cambios sin guardar</span>}
                <button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> {gym ? "Guardar cambios" : "Crear gimnasio"}</button>
                {dirty && gym && <button type="button" className="btn-ghost" onClick={() => setForm(original)}>Descartar</button>}
                {gym && !dirty && <ConfirmButton onConfirm={remove} disabled={busy} icon={Trash2} confirmText="¿Borrar el gimnasio?">Borrar gimnasio</ConfirmButton>}
            </div>

            {pickingTrainer && (
                <Modal onClose={() => setPicking(null)}>
                    <h3>Añadir a {pickingTrainer.name || `Entrenador ${picking + 1}`} <span className="chip">{pickingTrainer.pokemons.length}/{MAX_TEAM}</span></h3>
                    <p className="muted small">Entra con nivel {form.maxLevel || 10}; luego puedes cambiarlo.</p>
                    <SpeciesPicker onPick={addPokemon} only={zoneSpecies} />
                </Modal>
            )}
        </form>
    );
};

/** Gimnasios: lista y editor (datos, zona, tipos y entrenadores). */
const AdminGyms = ({ focusId }) => {
    const { data, reload } = useAdmin();
    const gyms = data.gyms || [];
    const [selectedId, setSelectedId] = useState(focusId || null);
    const [creating, setCreating] = useState(false);
    useEffect(() => { if (focusId) setSelectedId(focusId); }, [focusId]);
    const selected = gyms.find((g) => g._id === selectedId) || null;
    const speciesById = useMemo(() => new Map((data.species || []).map((s) => [s.id, s])), [data.species]);
    // Borrador del formulario abierto: la lista enseña los cambios antes de guardar
    const [draft, setDraft] = useState(null);
    const open = (id, isNew = false) => {
        if (!confirmDiscard(draft)) return;
        setDraft(null);
        setSelectedId(id);
        setCreating(isNew);
    };
    const withDraft = (gym) => (draft && gym._id === selectedId && !creating
        ? { ...gym, name: draft.name || gym.name, maxLevel: draft.maxLevel, league: draft.league, trainers: draft.trainers,
            zone: draft.league ? null : (data.zones || []).find((z) => z._id === draft.zone) || null, unsaved: true }
        : gym);

    const afterSave = (list, name) => {
        setDraft(null);
        reload("gyms", "zones");
        const saved = list.find((g) => g.name === name);
        setCreating(false);
        if (saved) setSelectedId(saved._id);
    };

    const list = (
        <div className="panel admin-list">
            <div className="admin-section-head">
                <h2>Gimnasios <span className="chip">{gyms.length}</span></h2>
                <button type="button" className="btn-accent" onClick={() => open(null, true)}>
                    <Plus size={16} aria-hidden="true" /> Nuevo
                </button>
            </div>
            <ul>
                {creating && (
                    <li className="admin-row active">
                        <span className="admin-row__main">
                            <span className="admin-row__thumb icon"><Plus size={20} aria-hidden="true" /></span>
                            <span className="admin-row__text"><strong>{draft?.name || "Gimnasio nuevo"}</strong><small>Sin crear todavía</small></span>
                        </span>
                    </li>
                )}
                {gyms.map(withDraft).map((gym) => {
                    const leader = gym.trainers.at(-1);
                    const ace = leader?.pokemons.at(-1);
                    const playable = (gym.zone || gym.league) && gym.trainers.length > 0;
                    return (
                        <li key={gym._id} className={"admin-row" + (gym._id === selectedId ? " active" : "") + (playable ? "" : " warn")}>
                            <button type="button" className="admin-row__main" onClick={() => gym._id !== selectedId && open(gym._id)}>
                                {ace
                                    ? <Sprite className="admin-row__thumb sprite" src={speciesById.get(ace.id)?.sprite || null} id={ace.id} loading="lazy" />
                                    : <span className="admin-row__thumb icon"><Shield size={20} aria-hidden="true" /></span>}
                                <span className="admin-row__text">
                                    <strong>{gym.name} {gym.league && <span className="chip">Liga</span>} {gym.unsaved && <span className="unsaved-dot" title="Cambios sin guardar" aria-label="Cambios sin guardar" />}</strong>
                                    <small>
                                        Nivel {playLevel(gym.maxLevel, 0, data.levels)} <small className="muted">(escrito {gym.maxLevel})</small> · {gym.trainers.length} entrenador{gym.trainers.length === 1 ? "" : "es"}
                                        {" · "}<MapPin size={12} aria-hidden="true" /> {gym.zone?.name || "sin zona"}
                                    </small>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );

    const detail = creating || selected
        ? <GymForm key={selected?._id || "new"} gym={creating ? null : selected} onSaved={afterSave} onDraft={setDraft}
            onDeleted={() => { reload("gyms", "zones"); setSelectedId(null); }} />
        : <EmptyDetail icon={Shield} title="Elige un gimnasio" text="O crea uno nuevo: zona, nivel y los entrenadores con sus pokemon." />;

    return (
        <MasterDetail list={list} detail={detail} selected={Boolean(creating || selected)}
            onBack={() => open(null)} backLabel="Todos los gimnasios" />
    );
};

export default AdminGyms;

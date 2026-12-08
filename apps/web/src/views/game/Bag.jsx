import { useContext, useEffect, useState } from "react";
import { Coins, Backpack, ShoppingBag } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { getPc } from "../../utils/fetchPokemons";
import { getBag, getItems, applyItem, getPacks, getEvolveTargets, sellItem, getLureTypes } from "../../utils/api/game";
import Type from "../../components/types/Type";
import PackShelf from "../../components/packs/PackShelf";
import { describeEvent, cap, STATUS_NAMES } from "../../utils/battleEvents";
import ItemIcon from "./ItemIcon";
import StatGains from "../../components/pokemon/StatGains";
import { ITEM_CATEGORIES, categoryOf } from "../../utils/itemCategories";
import "./Game.css";
import { PokemonPickerSheet } from "../../components/pokemon/PokemonPicker";
import LearnMoveModal from "../../components/pokemon/LearnMoveModal";
import EvolutionModal from "../../components/pokemon/EvolutionModal";
import ForgetMoveModal from "../../components/pokemon/ForgetMoveModal";
import { MoveCard } from "../../components/moves/MoveInfo";
import { Toast } from "../../components/feedback/Feedback";
import { useConfirm } from "../../components/feedback/useFeedback";
import EmptyState from "../../components/feedback/EmptyState";
import { ScreenInfo } from "../../context/shellContext";

const LEARN_KINDS = ["tm", "hm", "reminder"];
/** Se usan en la zona, no sobre un pokemon */
const FIELD_KINDS = ["incense", "lure"];
const FILTER_KEY = "reactmon.bagFilter";
const knows = (p, move) => (p.activeMoves || []).some((m) => m?.name === move);
/** ¿Puede aprender el movimiento de la MT/MO? (lo aprende de alguna forma y no lo sabe ya) */
const canLearn = (p, move) => !knows(p, move) && (p.moves || []).some((m) => (m.name ?? m.move?.name) === move);
/** Movimientos que la Escama corazón le haría recordar (igual que relearnableMoves en el servidor). */
const relearnCount = (p) => {
    const known = new Set((p.activeMoves || []).map((m) => m?.name).filter(Boolean));
    return new Set((p.moves || [])
        .filter((m) => m.method === "level-up" && (m.level ?? 0) <= p.level && !known.has(m.name))
        .map((m) => m.name)).size;
};

/** "PP 40/75": los que quedan y los máximos sumando todos los movimientos. */
const ppSummary = (p) => {
    const moves = (p.activeMoves || []).filter((m) => m?.pp);
    const left = moves.reduce((sum, m) => sum + (p.movePp?.[m.name] ?? m.pp), 0);
    return `PP ${left}/${moves.reduce((sum, m) => sum + m.pp, 0)}`;
};

/** Qué pasa con el objeto al usarlo: se equipa, se gasta o se queda. */
const usageOf = (item) => {
    if (item.kind === "ball") return { chip: "Para capturar", text: "Se usan en combate, al capturar." };
    if (item.kind === "held") return { chip: "Se equipa", action: "Dar", text: "Se lo das a un pokemon: lo lleva puesto y hace efecto en combate. Puedes quitárselo desde Mi equipo y vuelve a la mochila." };
    if (item.kind === "breeding") return { chip: "Se equipa", action: "Dar", text: "Se lo das a un pokemon y lo dejas en la guardería: hace efecto (y se gasta) cuando sale el huevo." };
    if (item.kind === "hm") return { chip: "No se gasta", action: "Usar" };
    if (item.kind === "rod") return { chip: "Para pescar", text: "Se usa en los sitios de pesca, desde el mapa. No se gasta." };
    if (item.kind === "incense") return { chip: "En la zona", action: "Usar aquí" };
    if (item.kind === "lure") return { chip: "En la zona", action: "Elegir tipo" };
    return { chip: "Se gasta", action: "Usar" };
};

/** Mochila: usar objetos fuera de combate (curar, piedras evolutivas...) o dárselos a un pokemon. */
const Bag = ({ onFinish }) => {
    const confirm = useConfirm();
    const { misPokemons, getMisPokemons, getMaxLevel } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    const [bag, setBag] = useState(null);
    const [catalog, setCatalog] = useState({});
    const [selected, setSelected] = useState(null);
    const [message, setMessage] = useState(null);
    const [gains, setGains] = useState(null); // subida de estadísticas tras un caramelo
    const [learning, setLearning] = useState(null); // { key, item, pokemon }: MT, MO o Escama corazón
    const [evolveTargets, setEvolveTargets] = useState({}); // objeto evolutivo -> { [pokemonId]: especie | null }
    const [evolution, setEvolution] = useState(null); // { from, to }: ventana de evolución
    const [learnQueue, setLearnQueue] = useState([]); // movimientos nuevos (caramelos) con cuatro ya aprendidos
    const [field, setField] = useState(null); // { zone, types, lure, trail }: para el Incienso y el Cebo
    const [busy, setBusy] = useState(false);
    const [pc, setPc] = useState(null); // pokemon del PC (completos), solo si se piden: también se les pueden dar objetos
    const loadPc = () => getPc({ full: true }).then((list) => Array.isArray(list) && setPc(list.map((p) => ({ ...p, inPc: true }))));

    // Qué se ve: "all" o una categoría (se recuerda al volver a la mochila)
    const [filter, setFilterState] = useState(() => sessionStorage.getItem(FILTER_KEY) || "all");
    const setFilter = (key) => {
        setFilterState(key);
        sessionStorage.setItem(FILTER_KEY, key);
        setSelected(null);
    };
    const [packs, setPacks] = useState([]);
    useEffect(() => {
        getPacks().then((data) => Array.isArray(data) && setPacks(data));
        getBag().then((data) => !data.error && setBag(data));
        getItems().then((data) => !data.error && setCatalog(Object.fromEntries(data.map((i) => [i.key, i]))));
    }, []);

    const select = (key) => {
        const next = selected === key ? null : key;
        setSelected(next);
        // Objetos evolutivos: el servidor dice a quién le sirve cada uno
        if (next && catalog[next]?.kind === "evolve" && !evolveTargets[next]) {
            getEvolveTargets(next).then((data) => !data?.error && setEvolveTargets((t) => ({ ...t, [next]: data })));
        }
        // Incienso y Cebo: qué tipos salen en la zona y qué hay activo
        if (next && FIELD_KINDS.includes(catalog[next]?.kind)) {
            getLureTypes().then((data) => !data?.error && setField(data));
        }
    };

    /** Incienso (sin tipo) o Cebo (con el tipo elegido) en la zona actual. */
    const handleField = async (key, type = null) => {
        const data = await applyItem(key, null, type ? { type } : {});
        if (data.error) return setMessage({ type: "error", text: data.error });
        setBag(data.bag);
        setSelected(null);
        const e = data.event;
        setMessage({ type: "ok", text: e.type === "lure"
            ? `Has puesto un Cebo en ${e.zone}: en los próximos ${e.left} encuentros saldrán muchos más pokemon de ese tipo.`
            : `Has encendido un Incienso en ${e.zone}: los próximos ${e.left} pokemon salvajes saldrán más raros (y con más posibilidades de ser shiny).` });
    };

    /** Vende `quantity` (o todos) al sistema. */
    const handleSell = async (key, quantity) => {
        const item = catalog[key];
        if (quantity > 1 && !(await confirm({ title: `¿Vender ${quantity} × ${item.name}?`, message: `Te dan ${item.sellPrice * quantity} monedas.`, confirmLabel: "Vender", danger: true }))) return;
        const data = await sellItem(key, quantity);
        if (data.error) return setMessage({ type: "error", text: data.error });
        setBag(data.bag);
        if ((data.bag.items?.[key] || 0) === 0) setSelected(null);
        setMessage({ type: "ok", text: `Has vendido ${quantity} × ${item.name} por ${data.earned} monedas.` });
        refreshUserData();
    };

    const handleUse = async (key, pokemon, extra = {}) => {
        const data = await applyItem(key, pokemon._id, extra);
        if (data.error) {
            if (learning) return data.error;
            setMessage({ type: "error", text: data.error });
            return;
        }
        setLearning(null);
        setBag(data.bag);
        setSelected(null);
        setEvolveTargets({}); // el equipo ha cambiado
        if (pokemon.inPc) loadPc();
        const event = data.event;
        const inner = event.events || [event];
        const text = event.type === "level-item"
            ? inner.map(describeEvent).filter(Boolean).join(" ") || `${cap(pokemon.name)} sube de nivel.`
            : describeEvent(event.type === "evolve" ? event : { ...event, pokemon: pokemon.name });
        setMessage({ type: "ok", text });
        // Caramelos: lo que han subido las estadísticas entre todos los niveles
        const ups = inner.filter((e) => e.type === "level-up" && e.stats?.length);
        setGains(ups.length ? {
            pokemon: ups.at(-1).pokemon, level: ups.at(-1).level,
            stats: ups.at(-1).stats.map((st) => ({ ...st, gain: ups.reduce((sum, u) => sum + (u.stats.find((x) => x.stat === st.stat)?.gain || 0), 0) })),
        } : null);
        // Evolución (piedra o caramelo): primero la animación, después los movimientos nuevos
        const evolved = inner.find((e) => e.type === "evolve");
        if (evolved && data.pokemon) setEvolution({ from: { ...pokemon, name: evolved.from }, to: data.pokemon });
        const team = await getMisPokemons();
        const learns = inner.filter((e) => e.type === "learn-move");
        if (learns.length) {
            const fresh = (Array.isArray(team) ? team : []).find((p) => p._id === pokemon._id);
            if (fresh) setLearnQueue(learns.filter((e) => fresh.pendingMoves?.includes(e.move)).map((e) => ({ move: e.move, label: e.moveLabel || e.move })));
        }
        refreshUserData();
    };

    const owned = Object.entries(bag?.items || {}).filter(([key, count]) => count > 0 && catalog[key]);
    // Solo las categorías de las que hay algo; si la elegida se queda vacía, se ve todo
    const categories = ITEM_CATEGORIES
        .map((c) => ({ ...c, count: owned.filter(([key]) => categoryOf(catalog[key]) === c.key).length }))
        .filter((c) => c.count > 0);
    const activeFilter = categories.some((c) => c.key === filter) ? filter : "all";
    const shown = activeFilter === "all" ? owned : owned.filter(([key]) => categoryOf(catalog[key]) === activeFilter);
    /**
     * Cada pokemon del equipo frente a un objeto: { ok, note }. Se enseñan todos, y los que no
     * pueden usarlo salen apagados con el motivo (ya lo sabe, no puede aprenderlo, PS al máximo...).
     */
    const fitFor = (item, p) => {
        const hpNote = `${p.hp}/${p.maxHp} PS`;
        switch (item.kind) {
            case "heal": {
                if (p.hp === 0) return { ok: false, note: "Debilitado" };
                const ok = p.hp < p.maxHp || Boolean(item.cures && p.status);
                return { ok, note: ok ? hpNote : "PS al máximo" };
            }
            case "cure":
                if (p.hp === 0) return { ok: false, note: "Debilitado" };
                return p.status && (!item.status || item.status === p.status)
                    ? { ok: true, note: STATUS_NAMES[p.status]?.label || p.status }
                    : { ok: false, note: p.status ? "No le sirve" : "Sin problemas de estado" };
            case "revive": return p.hp === 0 ? { ok: true, note: "Debilitado" } : { ok: false, note: "No está debilitado" };
            case "level": return p.level < getMaxLevel() ? { ok: true, note: `Nv. ${p.level}` } : { ok: false, note: "En tu nivel máximo" };
            case "pp": {
                const ok = (p.activeMoves || []).some((m) => (p.movePp?.[m.name] ?? m.pp) < m.pp);
                return { ok, note: ok ? ppSummary(p) : "PP al máximo" };
            }
            case "tm":
            case "hm":
                if (knows(p, item.move)) return { ok: false, note: "Ya lo sabe" };
                return canLearn(p, item.move) ? { ok: true, note: "Puede aprenderlo" } : { ok: false, note: "No puede aprenderlo" };
            case "reminder": {
                const n = relearnCount(p);
                return n > 0 ? { ok: true, note: `${n} para recordar` } : { ok: false, note: "Nada que recordar" };
            }
            case "vitamin": {
                const m = Number(p.stats?.[item.stat]?.multiplier) || 1;
                const shown = `×${m.toFixed(2).replace(".", ",")}`;
                return m < 1 ? { ok: true, note: `${shown} → mejora` } : { ok: false, note: `${shown}: ya en la media` };
            }
            case "breeding":
            case "held":
                if (p.heldItem === item.key) return { ok: false, note: "Ya lo lleva" };
                return { ok: true, note: p.heldItem ? `Cambia ${catalog[p.heldItem]?.name || p.heldItem}` : "Sin objeto" };
            case "evolve": {
                const targets = evolveTargets[item.key];
                if (!targets) return { ok: false, note: "..." };
                const into = targets[p._id];
                return into ? { ok: true, note: `Evoluciona en ${cap(into)}` } : { ok: false, note: "No le hace efecto" };
            }
            default: return { ok: true, note: hpNote };
        }
    };

    // Objeto elegido que se usa sobre un pokemon: hoja con su efecto y el selector
    const sheetItem = selected && catalog[selected] && !FIELD_KINDS.includes(catalog[selected].kind) ? { key: selected, ...catalog[selected] } : null;
    const sheetUsage = sheetItem ? usageOf(sheetItem) : null;
    const sheetLoading = sheetItem?.kind === "evolve" && !evolveTargets[sheetItem.key];
    const sheetNone = sheetItem && !sheetLoading && [...misPokemons, ...(sheetItem.kind === "evolve" ? [] : pc || [])].every((p) => !fitFor(sheetItem, p).ok);

    const learnNext = learnQueue[0];
    const learner = learnNext && misPokemons.find((p) => p.pendingMoves?.includes(learnNext.move));

    return (
        <section className="page game-page">
            <ScreenInfo><p>Usa objetos sobre los pokemon de tu equipo o dáselos para que los lleven. Los sobres se abren aquí mismo.</p></ScreenInfo>
            <PackShelf packs={packs} onChanged={async (next) => {
                setPacks(next);
                // Lo que traía: dinero y objetos a la mochila, el pokemon al equipo
                getBag().then((data) => !data.error && setBag(data));
                await getMisPokemons();
                refreshUserData();
            }} />
            <Toast message={message} onClose={() => setMessage(null)} />
            {gains && <StatGains {...gains} className="bag-gains" />}
            {bag && owned.length === 0 && packs.length === 0 && <EmptyState icon={Backpack} title="La mochila está vacía" action={{ label: "Ir a la tienda", icon: ShoppingBag, onClick: () => onFinish("shop") }}>Puedes comprar objetos en la tienda.</EmptyState>}
            {categories.length > 1 &&
                <nav className="segmented full scroll bag-filter" aria-label="Filtrar la mochila">
                    <button type="button" className={activeFilter === "all" ? "active" : ""} aria-pressed={activeFilter === "all"} onClick={() => setFilter("all")}>
                        Todo <small>{owned.length}</small>
                    </button>
                    {categories.map((c) => (
                        <button key={c.key} type="button" className={activeFilter === c.key ? "active" : ""} aria-pressed={activeFilter === c.key} onClick={() => setFilter(c.key)}>
                            {c.label} <small>{c.count}</small>
                        </button>
                    ))}
                </nav>}
            <ul className="item-grid">
                {shown.map(([key, count]) => {
                    const item = { key, ...catalog[key] };
                    const usage = usageOf(item);
                    const isField = FIELD_KINDS.includes(item.kind);
                    const open = selected === key && isField;
                    return (
                        <li key={key} className={"item-card" + (open ? " open" : "")}>
                            <div className="item-card__head">
                                <span className={"item-icon kind-" + item.kind}><ItemIcon item={item} /></span>
                                <div>
                                    <strong>{item.name}</strong>
                                    <small className="muted">{item.description}</small>
                                </div>
                                <span className="count">× {count}</span>
                            </div>
                            <span className={"chip item-usage" + (item.kind === "held" || item.kind === "breeding" ? " held" : "")}>{usage.chip}</span>
                            {usage.action
                                ? <button onClick={() => select(key)}>{open ? "Cancelar" : usage.action}</button>
                                : <small className="muted">{usage.text}</small>}
                            {item.sellPrice != null &&
                                <div className="item-card__sell">
                                    <button className="btn-ghost" onClick={() => handleSell(key, 1)}><Coins size={16} aria-hidden="true" /> Vender 1 · {item.sellPrice}</button>
                                    {count > 1 && <button className="btn-ghost" onClick={() => handleSell(key, count)}>Todos · {item.sellPrice * count}</button>}
                                </div>}
                            {open && isField &&
                                <div className="field-use">
                                    {!field && <span className="muted">Mirando la zona...</span>}
                                    {field && field.trail > 0 && <small className="muted">Ya sigues un rastro en {field.zone}: {field.trail} encuentro{field.trail === 1 ? "" : "s"} más.</small>}
                                    {field && field.lure && <small className="muted">Cebo activo en {field.zone}: tipo <Type type={field.lure.type} />, {field.lure.left} encuentro{field.lure.left === 1 ? "" : "s"} más. Uno nuevo lo sustituye.</small>}
                                    {field && item.kind === "incense" &&
                                        <button className="btn-primary" onClick={() => handleField(key)}>Encender en {field.zone}</button>}
                                    {field && item.kind === "lure" && (field.types.length === 0
                                        ? <span className="muted">Ahora mismo no sale ningún pokemon en {field.zone}.</span>
                                        : <div className="field-use__types" role="group" aria-label={`Tipo del Cebo en ${field.zone}`}>
                                            {field.types.map((t) => (
                                                <button key={t} type="button" className="btn-ghost" onClick={() => handleField(key, t)} aria-label={`Cebo de tipo ${t}`}>
                                                    <Type type={t} />
                                                </button>
                                            ))}
                                        </div>)}
                                </div>}
                        </li>
                    );
                })}
            </ul>
            {sheetItem &&
                <PokemonPickerSheet key={sheetItem.key} title={sheetItem.name} onClose={() => setSelected(null)}
                    intro={<>
                        <p>{sheetItem.description}</p>
                        {sheetUsage.text && <p>{sheetUsage.text}</p>}
                        {/* MT y MO: qué hace el movimiento antes de elegir a quién enseñárselo */}
                        {sheetItem.move && <MoveCard name={sheetItem.move} label={sheetItem.name.replace(/^M[TO] /, "")} />}
                        {sheetLoading
                            ? <p>Mirando a quién le sirve...</p>
                            : sheetNone && <p><strong>{LEARN_KINDS.includes(sheetItem.kind) ? "Ningún pokemon de tu equipo puede aprenderlo." : "No tendría efecto en ningún pokemon de tu equipo."}</strong></p>}
                    </>}
                    team={misPokemons}
                    pc={sheetItem.kind === "evolve" ? [] : pc}
                    onLoadPc={sheetItem.kind === "evolve" ? null : loadPc}
                    status={(p) => {
                        const fit = fitFor(sheetItem, p);
                        return fit.ok ? { note: fit.note } : { disabled: fit.note };
                    }}
                    actionLabel={([p]) => (p ? `${sheetUsage.action} a ${cap(p.name)}` : sheetUsage.action)}
                    busy={busy}
                    onConfirm={async ([p]) => {
                        if (LEARN_KINDS.includes(sheetItem.kind)) {
                            setSelected(null);
                            setLearning({ key: sheetItem.key, item: sheetItem, pokemon: p });
                            return;
                        }
                        setBusy(true);
                        try { await handleUse(sheetItem.key, p); } finally { setBusy(false); }
                    }} />}
            {learning &&
                <LearnMoveModal item={learning.item} pokemon={learning.pokemon} onClose={() => setLearning(null)}
                    onConfirm={(move, forget) => handleUse(learning.key, learning.pokemon, { move, forget })} />
            }
            {evolution && <EvolutionModal from={evolution.from} to={evolution.to} onDone={() => setEvolution(null)} />}
            {!evolution && learnNext && learner &&
                <ForgetMoveModal
                    key={learner._id + learnNext.move}
                    pokemon={learner}
                    move={learnNext.move}
                    label={learnNext.label}
                    closeLabel="Decidir más tarde"
                    onClose={() => setLearnQueue((q) => q.slice(1))}
                    onDone={async ({ learned, forgot }) => {
                        setMessage({ type: "ok", text: learned ? `¡${cap(learner.name)} ha olvidado ${forgot} y ha aprendido ${learnNext.label}!` : `${cap(learner.name)} no ha aprendido ${learnNext.label}.` });
                        await getMisPokemons();
                        setLearnQueue((q) => q.slice(1));
                    }}
                />}
        </section>
    );
};

export default Bag;

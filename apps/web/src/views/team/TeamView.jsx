import { useContext, useEffect, useState } from "react";
import { ArrowUpDown, Scale, X, Heart, Trash2, PackagePlus, Coins } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { getPcInfo, buyPcBox, releaseMany, setFavorite, sellPokemon, sellMany } from "../../utils/api/pc";
import PcFilters from "./PcFilters";
import { EMPTY_FILTERS, filterPc } from "../../utils/pcFilters";
import { getPc, saveToPc, removeFromPc, reorderMoves } from "../../utils/fetchPokemons";
import fetchData from "../../utils/api/fetch";
import PendingMoves from "../../components/pokemon/PendingMoves";
import PokemonRow from "../../components/pokemon/PokemonRow";
import PokemonSheet from "../../components/pokemon/PokemonSheet";
import CompareSheet from "../../components/pokemon/CompareSheet";
import { cap } from "../../utils/battleEvents";
import { STAT_LABELS, statValues, statTotal } from "../../utils/pokemonStats";
import "./TeamView.css";

const MAX_TEAM = 6;
const TAB_KEY = "reactmon.teamTab";
const WHERE = { team: "Equipo", pc: "PC" };

/** Cómo ordenar el PC: [clave, texto, valor (más alto primero)]. */
const PC_SORTS = [
    ["arrival", "Llegada", null],
    ["level", "Nivel", (p) => p.level],
    ["dex", "Nº Pokédex", (p) => -Number(p.id)],
    ["name", "Nombre", null],
    ["quality", "Calidad", (p) => p.quality || 0],
    ["value", "Precio de venta", (p) => p.sellPrice || 0],
    ["total", "Total de stats", statTotal],
    ...STAT_LABELS.map((label, i) => [`stat-${i}`, label, (p) => statValues(p)[i] || 0]),
];
const sortPc = (list, key) => {
    if (key === "arrival") return list;
    if (key === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    const value = PC_SORTS.find(([k]) => k === key)?.[2];
    return value ? [...list].sort((a, b) => value(b) - value(a)) : list;
};

/** Marcar o desmarcar como favorito (un favorito no se puede soltar ni intercambiar). */
const FavoriteButton = ({ pokemon, disabled, onClick }) => (
    <button className={"btn-ghost favorite-toggle" + (pokemon.favorite ? " active" : "")} disabled={disabled} onClick={onClick}
        aria-pressed={Boolean(pokemon.favorite)} aria-label={pokemon.favorite ? "Quitar de favoritos" : "Marcar como favorito"}
        title={pokemon.favorite ? "Quitar de favoritos" : "Marcar como favorito"}>
        <Heart size={18} aria-hidden="true" fill={pokemon.favorite ? "currentColor" : "none"} />
    </button>
);

/**
 * Equipo y PC en pestañas, con una fila compacta por pokemon (los seis del equipo caben en el móvil).
 * Tocar uno abre su ficha (se pasa al siguiente deslizando). Modos:
 *   order    cambiar de sitio dos pokemon del equipo (el primero sale a combatir)
 *   compare  elegir dos (del equipo o del PC) y verlos lado a lado
 *   swap     elegir qué pokemon del equipo va al PC a cambio de uno del PC (con el equipo lleno)
 *   release  elegir varios del PC para soltarlos de una vez (los favoritos no se pueden elegir)
 * La capacidad del PC la da el servidor (crece con las medallas y comprando cajas).
 */
const TeamView = ({ onFinish }) => {
    const { misPokemons: team, swapPokemons, removePokemon, getMisPokemons, getMaxLevel } = useContext(PokemonContext);
    const [tab, setTabState] = useState(() => (sessionStorage.getItem(TAB_KEY) === "pc" ? "pc" : "team"));
    const { refreshUserData } = useContext(loggedInContext);
    const [pc, setPc] = useState([]);
    const [pcInfo, setPcInfo] = useState(null);
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [sort, setSort] = useState("arrival");
    const [mode, setMode] = useState(null); // null | { kind: "order", picked } | { kind: "compare", picked: [{ id, where }] } | { kind: "swap", pcPokemon }
    const [sheet, setSheet] = useState(null); // { where, index }
    const [comparing, setComparing] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);

    const loadPcInfo = () => getPcInfo().then((info) => info && !info.error && setPcInfo(info)).catch(() => { });
    const loadPc = () => {
        loadPcInfo();
        return getPc().then((list) => Array.isArray(list) && setPc(list)).catch(() => { });
    };
    useEffect(() => {
        getMisPokemons();
        loadPc();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const setTab = (key) => {
        setTabState(key);
        sessionStorage.setItem(TAB_KEY, key);
    };
    const lists = { team, pc: sortPc(filterPc(pc, filters), sort) };
    const pcCapacity = pcInfo?.capacity ?? null;
    const findById = (id) => team.find((p) => p._id === id) || pc.find((p) => p._id === id);
    const whereOf = (id) => (team.some((p) => p._id === id) ? "team" : "pc");
    const say = (type, text) => setMessage({ type, text });

    /** Ejecuta una petición con la pantalla bloqueada; si falla, lo dice. */
    const run = async (request) => {
        setBusy(true);
        try {
            const res = await request();
            if (res?.error) say("error", res.error);
            return res;
        } finally {
            setBusy(false);
        }
    };

    // --- Acciones ---------------------------------------------------------------------------
    const swapOrder = async (a, b) => {
        const i = team.findIndex((p) => p._id === a);
        const j = team.findIndex((p) => p._id === b);
        if ((i === 0 && team[j].hp === 0) || (j === 0 && team[i].hp === 0)) {
            say("error", "Un pokemon debilitado no puede ir el primero: es el que sale a combatir.");
            return;
        }
        await run(() => swapPokemons(a, b));
        setMessage(null);
    };
    const toPc = async (pokemon) => {
        if (team.length <= 1) return say("error", "Tiene que quedarte al menos un pokemon en el equipo.");
        if (pcCapacity !== null && pc.length >= pcCapacity) return say("error", "El PC está lleno.");
        const res = await run(() => saveToPc(pokemon));
        if (res?.error) return;
        if (Array.isArray(res?.savedPokemons)) setPc(res.savedPokemons);
        loadPcInfo();
        await removePokemon(pokemon, false);
        setSheet(null);
        say("ok", `${cap(pokemon.name)} está ahora en el PC.`);
    };
    const toTeam = async (pokemon) => {
        const res = await run(() => removeFromPc(pokemon));
        if (res?.error) return;
        if (Array.isArray(res?.savedPokemons)) setPc(res.savedPokemons);
        loadPc();
        await getMisPokemons();
        setSheet(null);
        say("ok", `${cap(pokemon.name)} se une a tu equipo.`);
    };
    const swapWithTeam = async (pcPokemon, teamPokemon) => {
        const first = team[0]?._id === teamPokemon._id;
        if (first && pcPokemon.hp === 0) return say("error", "Un pokemon debilitado no puede ir el primero: es el que sale a combatir.");
        const res = await run(() => swapPokemons(pcPokemon._id, teamPokemon._id));
        if (!res || res.error) return;
        if (Array.isArray(res.savedPokemons)) setPc(res.savedPokemons); else loadPc();
        setMode(null);
        say("ok", `${cap(pcPokemon.name)} entra en el equipo y ${cap(teamPokemon.name)} va al PC.`);
    };
    /** Soltar, del equipo o del PC (del equipo, nunca el último). Lo que llevara equipado vuelve a la mochila. */
    const free = async (pokemon, where) => {
        if (where === "team" && team.length <= 1) return say("error", "No puedes soltar a tu último pokemon.");
        if (pokemon.favorite) return say("error", "Es uno de tus favoritos: quítale la marca antes de soltarlo.");
        if (!confirm(`¿Seguro que quieres soltar a ${cap(pokemon.name)}? No se puede deshacer.`)) return;
        const res = await run(() => removePokemon(pokemon));
        if (!res || res.error) return;
        if (where === "pc") await loadPc(); else await getMisPokemons();
        setSheet(null);
        say("ok", `Has soltado a ${cap(pokemon.name)}.` + (pokemon.heldItem ? " Lo que llevaba equipado vuelve a tu mochila." : ""));
    };
    /** Vende uno (del equipo o del PC) al sistema por su precio de venta. */
    const sell = async (pokemon, where) => {
        if (where === "team" && team.length <= 1) return say("error", "No puedes vender a tu último pokemon.");
        if (pokemon.favorite) return say("error", "Es uno de tus favoritos: quítale la marca antes de venderlo.");
        if (!confirm(`¿Vender a ${cap(pokemon.name)} por ${pokemon.sellPrice} monedas? No se puede deshacer.`)) return;
        const res = await run(() => sellPokemon(pokemon._id));
        if (!res || res.error) return;
        if (where === "pc") await loadPc(); else await getMisPokemons();
        setSheet(null);
        refreshUserData();
        say("ok", `Has vendido a ${cap(pokemon.name)} por ${res.earned} monedas.` + (res.items ? " Lo que llevaba equipado vuelve a tu mochila." : ""));
    };
    const sellPicked = async (ids) => {
        const total = pc.filter((p) => ids.includes(p._id)).reduce((sum, p) => sum + (p.sellPrice || 0), 0);
        if (!confirm(`¿Vender ${ids.length === 1 ? "1 pokemon" : `${ids.length} pokemon`} por ${total} monedas? No se puede deshacer.`)) return;
        const res = await run(() => sellMany(ids));
        if (!res || res.error) return;
        await loadPc();
        setMode(null);
        refreshUserData();
        say("ok", `Has vendido ${res.sold === 1 ? "1 pokemon" : `${res.sold} pokemon`} por ${res.earned} monedas.`
            + (res.items ? " Lo que llevaban equipado vuelve a tu mochila." : ""));
    };
    /** Suelta los elegidos en el modo "release". */
    const freeMany = async (ids) => {
        if (ids.length === 0) return;
        if (!confirm(`¿Seguro que quieres soltar ${ids.length === 1 ? "1 pokemon" : `${ids.length} pokemon`}? No se puede deshacer.`)) return;
        const res = await run(() => releaseMany(ids));
        if (!res || res.error) return;
        await loadPc();
        setMode(null);
        say("ok", `Has soltado ${res.released === 1 ? "1 pokemon" : `${res.released} pokemon`}.`
            + (res.items ? " Lo que llevaban equipado vuelve a tu mochila." : ""));
    };
    const toggleFavorite = async (pokemon, where) => {
        const res = await run(() => setFavorite(pokemon._id, !pokemon.favorite));
        if (!res || res.error) return;
        if (where === "pc") setPc((list) => list.map((p) => (p._id === pokemon._id ? { ...p, favorite: res.favorite } : p)));
        else await getMisPokemons();
    };
    const buyBox = async () => {
        const price = pcInfo?.nextBoxPrice;
        if (price == null) return;
        if (!confirm(`¿Comprar una caja de ${pcInfo.boxSize} huecos más para el PC por ${price} monedas?`)) return;
        const res = await run(() => buyPcBox());
        if (!res || res.error) return;
        setPcInfo(res.pc);
        refreshUserData();
        say("ok", `Tu PC tiene ahora ${res.pc.capacity} huecos.`);
    };
    /** Guarda el nuevo orden de movimientos; devuelve si ha ido bien (si no, la tabla vuelve atrás). */
    const handleReorderMoves = async (pokemon, order) => {
        const res = await reorderMoves(pokemon._id, order);
        if (!res || res.error) {
            say("error", res?.error || "No se ha podido cambiar el orden");
            return false;
        }
        await getMisPokemons();
        return true;
    };
    /** Quitar el objeto equipado (del equipo o del PC): vuelve a la mochila. */
    const handleRemoveItem = async (pokemon, where = "team") => {
        const res = await run(() => fetchData(`/api/user/pokemons/${pokemon._id}/held`, "delete"));
        if (!res || res.error) return;
        if (where === "pc") setPc((list) => list.map((p) => (p._id === pokemon._id ? { ...p, heldItem: null } : p)));
        else await getMisPokemons();
    };

    // --- Modos ------------------------------------------------------------------------------
    const startCompare = (first = null) => {
        setSheet(null);
        setMessage(null);
        setMode({ kind: "compare", picked: first ? [first] : [] });
    };
    const tapRow = (pokemon, where, index) => {
        if (busy) return;
        if (!mode) return setSheet({ where, index });
        if (mode.kind === "order") {
            if (!mode.picked) return setMode({ ...mode, picked: pokemon._id });
            if (mode.picked !== pokemon._id) swapOrder(mode.picked, pokemon._id);
            return setMode({ ...mode, picked: null });
        }
        if (mode.kind === "compare") {
            const picked = mode.picked.some((p) => p.id === pokemon._id)
                ? mode.picked.filter((p) => p.id !== pokemon._id)
                : [...mode.picked, { id: pokemon._id, where }].slice(-2);
            setMode({ ...mode, picked });
            if (picked.length === 2) setComparing(true);
            return undefined;
        }
        if (mode.kind === "swap" && where === "team") return swapWithTeam(mode.pcPokemon, pokemon);
        if (mode.kind === "release") {
            if (pokemon.favorite) return say("error", "Los favoritos no se pueden soltar.");
            if (pokemon.listed) return say("error", "Está a la venta en el mercado: retira la oferta antes.");
            const picked = mode.picked.includes(pokemon._id) ? mode.picked.filter((id) => id !== pokemon._id) : [...mode.picked, pokemon._id];
            return setMode({ ...mode, picked });
        }
        return undefined;
    };

    const rowState = (pokemon, where) => {
        if (!mode) return "";
        if (mode.kind === "order") return mode.picked === pokemon._id ? "selected" : mode.picked ? "pickable" : "";
        if (mode.kind === "compare") return mode.picked.some((p) => p.id === pokemon._id) ? "selected" : "pickable";
        if (mode.kind === "swap") return where === "team" ? "pickable" : "dim";
        if (mode.kind === "release") return pokemon.favorite || pokemon.listed ? "dim" : mode.picked.includes(pokemon._id) ? "selected" : "pickable";
        return "";
    };
    const rowBadge = (pokemon, where, index) => {
        if (mode?.kind === "compare") {
            const n = mode.picked.findIndex((p) => p.id === pokemon._id);
            return n >= 0 ? <span className="row-pick">{n + 1}</span> : null;
        }
        return where === "team" && index === 0 ? <span className="row-lead">1º</span> : null;
    };

    // --- Barra de arriba según el modo ---------------------------------------------------------
    let toolbar;
    if (mode?.kind === "order") {
        toolbar = (
            <div className="team-mode">
                <span>{mode.picked ? `Toca otro para cambiarlo de sitio con ${cap(findById(mode.picked)?.name)}.` : "Toca dos pokemon para cambiarlos de sitio. El primero sale a combatir."}</span>
                <button className="btn-primary" onClick={() => setMode(null)}>Hecho</button>
            </div>
        );
    } else if (mode?.kind === "compare") {
        toolbar = (
            <div className="team-mode">
                <span>Elige dos pokemon para comparar ({mode.picked.length}/2). Pueden ser del equipo o del PC.</span>
                <button className="btn-ghost" onClick={() => setMode(null)} aria-label="Dejar de comparar"><X size={18} aria-hidden="true" /> Salir</button>
            </div>
        );
    } else if (mode?.kind === "release") {
        const selectable = lists.pc.filter((p) => !p.favorite && !p.listed).map((p) => p._id);
        const allPicked = selectable.length > 0 && selectable.every((id) => mode.picked.includes(id));
        const pickedValue = pc.filter((p) => mode.picked.includes(p._id)).reduce((sum, p) => sum + (p.sellPrice || 0), 0);
        toolbar = (
            <div className="team-mode release">
                <span>Elige los pokemon que quieres soltar o vender ({mode.picked.length}). Los favoritos no se pueden elegir.</span>
                <div className="team-mode__actions">
                    <button className="btn-ghost" onClick={() => setMode({ ...mode, picked: allPicked ? [] : [...new Set([...mode.picked, ...selectable])] })} disabled={selectable.length === 0}>
                        {allPicked ? "Ninguno" : "Todos los que se ven"}
                    </button>
                    <button className="btn-danger" disabled={busy || mode.picked.length === 0} onClick={() => freeMany(mode.picked)} aria-label="Soltar los elegidos">
                        <Trash2 size={18} aria-hidden="true" /> Soltar
                    </button>
                    <button className="btn-primary" disabled={busy || mode.picked.length === 0} onClick={() => sellPicked(mode.picked)}>
                        <Coins size={18} aria-hidden="true" /> Vender{pickedValue ? ` · ${pickedValue}` : ""}
                    </button>
                    <button className="btn-ghost" onClick={() => setMode(null)} aria-label="Cancelar"><X size={18} aria-hidden="true" /></button>
                </div>
            </div>
        );
    } else if (mode?.kind === "swap") {
        toolbar = (
            <div className="team-mode">
                <span>¿Qué pokemon del equipo va al PC a cambio de <strong>{cap(mode.pcPokemon.name)}</strong>?</span>
                <button className="btn-ghost" onClick={() => setMode(null)}><X size={18} aria-hidden="true" /> Cancelar</button>
            </div>
        );
    } else {
        toolbar = (
            <div className="team-tools">
                {tab === "team"
                    ? <button className="btn-ghost" onClick={() => setMode({ kind: "order", picked: null })} disabled={team.length < 2}>
                        <ArrowUpDown size={18} aria-hidden="true" /> Ordenar
                    </button>
                    : <label className="team-sort">
                        <span>Ordenar por</span>
                        <select value={sort} onChange={(e) => setSort(e.target.value)}>
                            {PC_SORTS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </select>
                    </label>}
                <button className="btn-ghost" onClick={() => startCompare()} disabled={team.length + pc.length < 2}>
                    <Scale size={18} aria-hidden="true" /> Comparar
                </button>
                {tab === "pc" &&
                    <button className="btn-ghost" onClick={() => { setMessage(null); setMode({ kind: "release", picked: [] }); }} disabled={pc.length === 0}>
                        <Trash2 size={18} aria-hidden="true" /> Soltar o vender
                    </button>}
            </div>
        );
    }

    const list = lists[tab];
    const sheetList = sheet ? lists[sheet.where] : [];
    const pair = mode?.kind === "compare" && mode.picked.length === 2
        ? mode.picked.map(({ id, where }) => ({ pokemon: findById(id), where: WHERE[whereOf(id) || where] })).filter((p) => p.pokemon)
        : [];

    return (
        <div className="page team-view">
            <div className="team-bar panel">
                <nav className="segmented full" aria-label="Equipo o PC">
                    {/* En modo cambiar, el que va al PC se elige del equipo */}
                    <button className={tab === "team" ? "active" : ""} aria-pressed={tab === "team"} onClick={() => setTab("team")}>
                        Equipo <small>{team.length}/{MAX_TEAM}</small>
                    </button>
                    <button className={tab === "pc" ? "active" : ""} aria-pressed={tab === "pc"} disabled={mode?.kind === "swap" || mode?.kind === "order"}
                        onClick={() => setTab("pc")}>
                        PC <small>{pc.length}{pcCapacity !== null && `/${pcCapacity}`}</small>
                    </button>
                </nav>
                {toolbar}
                {tab === "pc" && pc.length > 0 && (!mode || mode.kind === "release") &&
                    <PcFilters pc={pc} filters={filters} onChange={setFilters} shown={lists.pc.length} />}
            </div>

            {message && <p className={"toast " + message.type} role="status" onClick={() => setMessage(null)}>{message.text}</p>}
            {tab === "team" && !mode && <PendingMoves />}
            {tab === "pc" && !mode && pcInfo &&
                <section className="panel pc-capacity">
                    <div className="pc-capacity__meter" role="meter" aria-valuenow={pcInfo.used} aria-valuemin={0} aria-valuemax={pcInfo.capacity}
                        aria-label={`PC: ${pcInfo.used} de ${pcInfo.capacity}`}>
                        <span style={{ width: `${Math.min(100, (pcInfo.used / Math.max(1, pcInfo.capacity)) * 100)}%` }}
                            className={pcInfo.used >= pcInfo.capacity ? "full" : ""} />
                    </div>
                    <p className="muted small">
                        {pcInfo.used}/{pcInfo.capacity} huecos
                        {pcInfo.perBadge > 0 && ` · cada medalla da ${pcInfo.perBadge} más`}
                        {pcInfo.boxes > 0 && ` · ${pcInfo.boxes} caja${pcInfo.boxes === 1 ? "" : "s"} comprada${pcInfo.boxes === 1 ? "" : "s"}`}
                    </p>
                    {pcInfo.nextBoxPrice != null &&
                        <button className="btn-ghost" disabled={busy} onClick={buyBox}>
                            <PackagePlus size={18} aria-hidden="true" /> +{pcInfo.boxSize} huecos · {pcInfo.nextBoxPrice} monedas
                        </button>}
                </section>}

            {list.length === 0
                ? <p className="panel empty-state">{tab === "pc"
                    ? (pc.length > 0 ? "Ningún pokemon del PC cumple los filtros." : "El PC está vacío. Guarda aquí los pokemon que no lleves en el equipo.")
                    : "No tienes pokemon en el equipo."}</p>
                : <ul className={"team-list" + (busy ? " busy" : "")}>
                    {list.map((pokemon, index) => (
                        <li key={pokemon._id}>
                            <PokemonRow pokemon={pokemon} onClick={() => tapRow(pokemon, tab, index)}
                                state={rowState(pokemon, tab)} badge={rowBadge(pokemon, tab, index)} maxLevel={getMaxLevel()} />
                        </li>
                    ))}
                </ul>}
            {!mode && list.length > 0 && <p className="muted team-view__hint">Toca un pokemon para ver su ficha.</p>}

            {sheet && sheetList[sheet.index] &&
                <PokemonSheet
                    list={sheetList}
                    index={sheet.index}
                    where={WHERE[sheet.where]}
                    onIndex={(index) => setSheet({ ...sheet, index })}
                    onClose={() => setSheet(null)}
                    pokemonProps={sheet.where === "team"
                        ? { showHp: true, onReorderMoves: (order) => handleReorderMoves(sheetList[sheet.index], order), onRemoveItem: () => handleRemoveItem(sheetList[sheet.index]) }
                        : { showHp: false, showJustLevel: true, onRemoveItem: () => handleRemoveItem(sheetList[sheet.index], "pc") }}
                    footer={(pokemon) => (sheet.where === "team"
                        ? <>
                            <FavoriteButton pokemon={pokemon} disabled={busy} onClick={() => toggleFavorite(pokemon, "team")} />
                            <button className="btn-ghost" onClick={() => startCompare({ id: pokemon._id, where: "team" })}><Scale size={18} aria-hidden="true" /> Comparar</button>
                            <button disabled={busy || team.length <= 1} onClick={() => toPc(pokemon)}>Al PC</button>
                            <button className="btn-danger" disabled={busy || team.length <= 1 || pokemon.favorite} onClick={() => free(pokemon, "team")}>Soltar</button>
                            {pokemon.sellPrice > 0 && <button disabled={busy || team.length <= 1 || pokemon.favorite} onClick={() => sell(pokemon, "team")} aria-label={`Vender por ${pokemon.sellPrice} monedas`}><Coins size={18} aria-hidden="true" /> {pokemon.sellPrice}</button>}
                        </>
                        : pokemon.listed
                        ? <>
                            {/* A la venta: no se puede hacer nada con él hasta retirar la oferta */}
                            <button className="btn-ghost" onClick={() => startCompare({ id: pokemon._id, where: "pc" })}><Scale size={18} aria-hidden="true" /> Comparar</button>
                            <button className="btn-primary" onClick={() => onFinish("market")}>Está a la venta: ver en el mercado</button>
                        </>
                        : <>
                            <FavoriteButton pokemon={pokemon} disabled={busy} onClick={() => toggleFavorite(pokemon, "pc")} />
                            <button className="btn-ghost" onClick={() => startCompare({ id: pokemon._id, where: "pc" })}><Scale size={18} aria-hidden="true" /> Comparar</button>
                            <button className="btn-danger" disabled={busy || pokemon.favorite} onClick={() => free(pokemon, "pc")}>Soltar</button>
                            {pokemon.sellPrice > 0 && <button disabled={busy || pokemon.favorite} onClick={() => sell(pokemon, "pc")} aria-label={`Vender por ${pokemon.sellPrice} monedas`}><Coins size={18} aria-hidden="true" /> {pokemon.sellPrice}</button>}
                            {team.length < MAX_TEAM
                                ? <button className="btn-primary" disabled={busy} onClick={() => toTeam(pokemon)}>Al equipo</button>
                                : <button className="btn-primary" disabled={busy} onClick={() => { setSheet(null); setTab("team"); setMode({ kind: "swap", pcPokemon: pokemon }); }}>Cambiar por uno del equipo</button>}
                        </>)}
                />}

            {comparing && pair.length === 2 &&
                <CompareSheet
                    pair={pair}
                    onClose={() => setComparing(false)}
                    footer={<>
                        <button className="btn-ghost" onClick={() => { setComparing(false); setMode({ kind: "compare", picked: mode.picked.slice(0, 1) }); }}>
                            Cambiar {cap(pair[1].pokemon.name)}
                        </button>
                        <button className="btn-primary" onClick={() => { setComparing(false); setMode(null); }}>Listo</button>
                    </>}
                />}

            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </div>
    );
};

export default TeamView;

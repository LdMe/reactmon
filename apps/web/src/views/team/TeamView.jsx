import { useContext, useEffect, useState } from "react";
import { X, Heart, Footprints, PackagePlus, Coins, Search, SlidersHorizontal, Scale, FileText, ArrowDownToLine, ArrowUpFromLine, Move, CheckSquare, Tag } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { getPcInfo, buyPcBox, setFavorite, sellPokemon, sellMany, setCompanion } from "../../utils/api/pc";
import PcFilters from "../../components/pokemon/PcFilters";
import { EMPTY_FILTERS, filterPc, hasFilters, countFilters, PC_SORTS, sortPc } from "../../utils/pcFilters";
import { getPc, saveToPc, removeFromPc, reorderMoves } from "../../utils/fetchPokemons";
import fetchData from "../../utils/api/fetch";
import PendingMoves from "../../components/pokemon/PendingMoves";
import PokeSlot from "../../components/pokemon/PokeSlot";
import PokemonSheet from "../../components/pokemon/PokemonSheet";
import CompareSheet from "../../components/pokemon/CompareSheet";
import useMediaQuery from "../../hooks/useMediaQuery";
import { useToast, useConfirm } from "../../components/feedback/useFeedback";
import { cap } from "../../utils/battleEvents";
import "./TeamView.css";

const MAX_TEAM = 6;
const WHERE = { team: "Equipo", pc: "PC" };

/** Botón de la barra de acciones: icono con el texto debajo (como la barra de pestañas). */
const DockButton = ({ icon: Icon, children, className = "", ...props }) => (
    <button type="button" className={"dock-btn " + className} {...props}>
        <Icon size={20} aria-hidden="true" />
        <span>{children}</span>
    </button>
);

/**
 * Equipo y PC en la misma pantalla: arriba, los seis huecos del equipo; debajo, el PC en rejilla.
 *
 * Móvil: tocar un pokemon lo elige (abajo sale una barra con sus acciones). Con uno elegido, tocar otro
 * lo mueve: dos del equipo se cambian de sitio, uno del equipo y otro del PC se intercambian, y uno del
 * PC con un hueco libre entra en el equipo. Tocar otra vez el elegido abre su ficha. Mantener pulsado
 * uno del PC empieza a elegir varios (para venderlos juntos).
 *
 * Pantalla ancha: tres columnas (equipo, PC y ficha). Hacer clic solo elige y enseña la ficha; para mover
 * se arrastra (con ratón) o se usa "Mover" de la ficha y luego se toca dónde.
 *
 * No se puede soltar un pokemon: para deshacerse de él, se vende (así siempre se cobra algo).
 * La capacidad del PC la da el servidor (crece con las medallas y comprando cajas).
 */
const TeamView = ({ onFinish }) => {
    const { misPokemons: team, swapPokemons, getMisPokemons, setPokemons } = useContext(PokemonContext);
    const { refreshUserData, user } = useContext(loggedInContext);
    const wide = useMediaQuery("(min-width: 960px)");
    const canDrag = useMediaQuery("(hover: hover) and (pointer: fine)");

    const [pc, setPc] = useState([]);
    const [pcInfo, setPcInfo] = useState(null);
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [sort, setSort] = useState("arrival");
    const [showFilters, setShowFilters] = useState(false);

    const [selectedId, setSelectedId] = useState(null);
    const [moving, setMoving] = useState(false); // pantalla ancha: "Mover" pulsado, falta tocar dónde
    const [sheetOpen, setSheetOpen] = useState(false); // móvil: ficha del elegido en una ventana
    const [compareFrom, setCompareFrom] = useState(null); // id: falta tocar el segundo
    const [comparePair, setComparePair] = useState(null); // [id, id]
    const [multi, setMulti] = useState(null); // ids del PC elegidos para vender juntos
    const [dragging, setDragging] = useState(null); // id
    const [over, setOver] = useState(null);
    const [busy, setBusy] = useState(false);
    const notify = useToast();
    const confirm = useConfirm();

    const loadPcInfo = () => getPcInfo().then((info) => info && !info.error && setPcInfo(info)).catch(() => { });
    const loadPc = () => {
        loadPcInfo();
        return getPc().then((list) => Array.isArray(list) && setPc(list)).catch(() => { });
    };
    useEffect(() => {
        getMisPokemons();
        loadPc();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const shownPc = sortPc(filterPc(pc, filters), sort);
    const pcCapacity = pcInfo?.capacity ?? null;
    const pcFull = pcCapacity !== null && pc.length >= pcCapacity;
    const teamHasRoom = team.length < MAX_TEAM;
    const findById = (id) => team.find((p) => p._id === id) || pc.find((p) => p._id === id);
    const whereOf = (id) => (team.some((p) => p._id === id) ? "team" : pc.some((p) => p._id === id) ? "pc" : null);
    const selected = selectedId ? findById(selectedId) : null;
    const selectedWhere = selected ? whereOf(selectedId) : null;
    // Móvil: con uno elegido, el siguiente toque ya lo mueve. Pantalla ancha: solo tras pulsar "Mover".
    const armed = Boolean(selected) && (!wide || moving);
    const say = (type, text) => notify(type, text);

    // Si el elegido desaparece (vendido...), se deja de elegir
    useEffect(() => {
        if (selectedId && !selected) {
            setSelectedId(null);
            setSheetOpen(false);
            setMoving(false);
        }
    }, [selectedId, selected]);

    const clearAll = () => {
        setSelectedId(null);
        setMoving(false);
        setCompareFrom(null);
        setMulti(null);
    };
    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && !sheetOpen && !comparePair && !showFilters && clearAll();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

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
    /** Tras mover pokemon: el servidor devuelve los documentos sin precio ni calidad, así que se vuelven a pedir. */
    const refreshBoth = () => Promise.all([getMisPokemons(), loadPc()]);
    /**
     * Enseña ya el resultado de mover (equipo y PC a la vez, en el mismo render) y luego hace la petición;
     * si falla, vuelve a pedir las dos listas. Sin esto, el equipo y el PC se actualizaban por separado y,
     * durante un momento, el que se movía salía en los dos sitios.
     */
    const moveNow = async (nextTeam, nextPc, request) => {
        const previous = { team, pc };
        setPokemons(nextTeam);
        setPc(nextPc);
        // Bloqueada hasta tener las listas buenas: un segundo movimiento antes podría mezclarse con estas
        setBusy(true);
        try {
            const res = await request();
            if (!res || res.error) {
                say("error", res?.error || "No se ha podido mover");
                setPokemons(previous.team);
                setPc(previous.pc);
                await refreshBoth();
                return null;
            }
            await refreshBoth();
            return res;
        } finally {
            setBusy(false);
        }
    };

    // --- Mover ------------------------------------------------------------------------------
    const swapOrder = async (a, b) => {
        const i = team.findIndex((p) => p._id === a._id);
        const j = team.findIndex((p) => p._id === b._id);
        if ((i === 0 && b.hp === 0) || (j === 0 && a.hp === 0)) {
            return say("error", "Un pokemon debilitado no puede ir el primero: es el que sale a combatir.");
        }
        await run(() => swapPokemons(a._id, b._id));
        return true;
    };
    const toPc = async (pokemon) => {
        if (team.length <= 1) return say("error", "Tiene que quedarte al menos un pokemon en el equipo.");
        if (pcFull) return say("error", "El PC está lleno.");
        const res = await moveNow(team.filter((p) => p._id !== pokemon._id), [...pc, pokemon], () => saveToPc(pokemon));
        if (!res) return false;
        say("ok", `${cap(pokemon.name)} está ahora en el PC.`);
        return true;
    };
    const toTeam = async (pokemon) => {
        if (pokemon.listed) return say("error", "Está a la venta en el mercado: retira la oferta antes.");
        if (!teamHasRoom) return say("error", "El equipo está lleno: toca uno del equipo para intercambiarlos.");
        const res = await moveNow([...team, pokemon], pc.filter((p) => p._id !== pokemon._id), () => removeFromPc(pokemon));
        if (!res) return false;
        say("ok", `${cap(pokemon.name)} se une a tu equipo.`);
        return true;
    };
    const swapWithTeam = async (pcPokemon, teamPokemon) => {
        if (pcPokemon.listed) return say("error", "Está a la venta en el mercado: retira la oferta antes.");
        if (team[0]?._id === teamPokemon._id && pcPokemon.hp === 0) {
            return say("error", "Un pokemon debilitado no puede ir el primero: es el que sale a combatir.");
        }
        // Cada uno ocupa el sitio del otro (igual que hace el servidor)
        const res = await moveNow(
            team.map((p) => (p._id === teamPokemon._id ? pcPokemon : p)),
            pc.map((p) => (p._id === pcPokemon._id ? teamPokemon : p)),
            () => swapPokemons(pcPokemon._id, teamPokemon._id),
        );
        if (!res) return false;
        say("ok", `${cap(pcPokemon.name)} entra en el equipo y ${cap(teamPokemon.name)} va al PC.`);
        return true;
    };
    /**
     * Mueve `id` a `target`: { where: "team" | "pc", id } (otro pokemon), { where: "empty" } (hueco libre
     * del equipo) o { where: "pcArea" } (el PC, sin cambiarlo por ninguno).
     */
    const canMove = (id, target) => {
        const from = whereOf(id);
        if (!from) return false;
        if (target.where === "empty") return from === "pc";
        if (target.where === "pcArea") return from === "team";
        if (target.id === id) return false;
        return target.where === "team" || from === "team";
    };
    const move = async (id, target) => {
        if (!canMove(id, target)) return false;
        const a = findById(id);
        const from = whereOf(id);
        if (target.where === "empty") return toTeam(a);
        if (target.where === "pcArea") return toPc(a);
        const b = findById(target.id);
        if (from === "team" && target.where === "team") return swapOrder(a, b);
        if (from === "pc") return swapWithTeam(a, b);
        return swapWithTeam(b, a);
    };

    // --- Vender, favoritos, cajas, ficha ------------------------------------------------------
    const sell = async (pokemon) => {
        const where = whereOf(pokemon._id);
        if (where === "team" && team.length <= 1) return say("error", "No puedes vender a tu último pokemon.");
        if (pokemon.favorite) return say("error", "Es uno de tus favoritos: quítale la marca antes de venderlo.");
        if (!(await confirm({ title: `¿Vender a ${cap(pokemon.name)}?`, message: `Te dan ${pokemon.sellPrice} monedas.`, note: "No se puede deshacer.", confirmLabel: "Vender", danger: true }))) return undefined;
        const res = await run(() => sellPokemon(pokemon._id));
        if (!res || res.error) return undefined;
        if (where === "pc") await loadPc(); else await getMisPokemons();
        refreshUserData();
        say("ok", `Has vendido a ${cap(pokemon.name)} por ${res.earned} monedas.` + (res.items ? " Lo que llevaba equipado vuelve a tu mochila." : ""));
        return undefined;
    };
    const sellPicked = async (ids) => {
        const total = pc.filter((p) => ids.includes(p._id)).reduce((sum, p) => sum + (p.sellPrice || 0), 0);
        if (!(await confirm({ title: `¿Vender ${ids.length === 1 ? "1 pokemon" : `${ids.length} pokemon`}?`, message: `Te dan ${total} monedas.`, note: "No se puede deshacer.", confirmLabel: "Vender", danger: true }))) return;
        const res = await run(() => sellMany(ids));
        if (!res || res.error) return;
        await loadPc();
        setMulti(null);
        refreshUserData();
        say("ok", `Has vendido ${res.sold === 1 ? "1 pokemon" : `${res.sold} pokemon`} por ${res.earned} monedas.`
            + (res.items ? " Lo que llevaban equipado vuelve a tu mochila." : ""));
    };
    const toggleFavorite = async (pokemon) => {
        const where = whereOf(pokemon._id);
        const res = await run(() => setFavorite(pokemon._id, !pokemon.favorite));
        if (!res || res.error) return;
        if (where === "pc") setPc((list) => list.map((p) => (p._id === pokemon._id ? { ...p, favorite: res.favorite } : p)));
        else await getMisPokemons();
    };
    // Compañero: uno del equipo que va contigo por el mapa (tocarlo otra vez deja de llevarlo)
    const isCompanion = (pokemon) => Boolean(user?.companion) && String(user.companion) === String(pokemon?._id);
    const toggleCompanion = async (pokemon) => {
        const res = await run(() => setCompanion(isCompanion(pokemon) ? null : pokemon._id));
        if (!res || res.error) return;
        refreshUserData();
        say("ok", res.companion ? `${cap(pokemon.name)} te acompañará por el mapa.` : `${cap(pokemon.name)} ya no va contigo.`);
    };
    const buyBox = async () => {
        const price = pcInfo?.nextBoxPrice;
        if (price == null) return;
        if (!(await confirm({ title: "¿Ampliar el PC?", message: `Una caja de ${pcInfo.boxSize} huecos más por ${price} monedas.`, confirmLabel: "Comprar" }))) return;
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
    const handleRemoveItem = async (pokemon) => {
        const where = whereOf(pokemon._id);
        const res = await run(() => fetchData(`/api/user/pokemons/${pokemon._id}/held`, "delete"));
        if (!res || res.error) return;
        if (where === "pc") setPc((list) => list.map((p) => (p._id === pokemon._id ? { ...p, heldItem: null } : p)));
        else await getMisPokemons();
    };

    // --- Toques ------------------------------------------------------------------------------
    const startCompare = (id) => {
        setSheetOpen(false);
        setMoving(false);
        setCompareFrom(id);
    };
    const sellable = (p) => p && !p.favorite && !p.listed;
    const startMulti = (first = null) => {
        setSelectedId(null);
        setMoving(false);
        setCompareFrom(null);
        setSheetOpen(false);
        setMulti(first && sellable(findById(first)) ? [first] : []);
    };
    const toggleMulti = (pokemon) => {
        if (pokemon.favorite) return say("error", "Los favoritos no se pueden vender.");
        if (pokemon.listed) return say("error", "Está a la venta en el mercado: retira la oferta antes.");
        setMulti((ids) => (ids.includes(pokemon._id) ? ids.filter((id) => id !== pokemon._id) : [...ids, pokemon._id]));
        return undefined;
    };

    /** Toque en un hueco: `pokemon` (o null si es un hueco libre del equipo) y dónde está. */
    const tap = async (pokemon, where, event) => {
        if (busy) return;
        if (multi) {
            if (where === "pc") toggleMulti(pokemon);
            return;
        }
        // Ctrl/Cmd + clic en el PC: empezar a elegir varios
        if (where === "pc" && (event?.ctrlKey || event?.metaKey)) {
            startMulti(pokemon._id);
            return;
        }
        if (compareFrom) {
            if (pokemon && pokemon._id !== compareFrom) {
                setComparePair([compareFrom, pokemon._id]);
                setCompareFrom(null);
            }
            return;
        }
        if (!pokemon) {
            if (armed && selectedWhere === "pc") {
                const done = await move(selectedId, { where: "empty" });
                if (done) setMoving(false);
                if (done && !wide) setSelectedId(null);
            }
            return;
        }
        if (!selected) {
            setSelectedId(pokemon._id);
            return;
        }
        if (selected._id === pokemon._id) {
            if (moving) setMoving(false);
            else if (!wide) setSheetOpen(true);
            return;
        }
        if (!armed || !canMove(selectedId, { where, id: pokemon._id })) {
            setSelectedId(pokemon._id);
            setMoving(false);
            return;
        }
        const done = await move(selectedId, { where, id: pokemon._id });
        setMoving(false);
        if (done && !wide) setSelectedId(null);
    };

    /** Arrastrar y soltar (solo con ratón). key: para resaltar dónde se va a soltar. */
    const dragProps = (key, target, sourceId = null) => {
        if (!canDrag) return {};
        return {
            draggable: Boolean(sourceId) && !busy && !multi,
            onDragStart: sourceId ? (e) => {
                setDragging(sourceId);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", sourceId);
            } : undefined,
            onDragOver: (e) => {
                if (!dragging || !canMove(dragging, target)) return;
                e.preventDefault();
                e.stopPropagation();
                setOver(key);
            },
            onDragLeave: () => setOver((o) => (o === key ? null : o)),
            onDrop: (e) => {
                e.preventDefault();
                e.stopPropagation();
                const id = dragging;
                setDragging(null);
                setOver(null);
                if (id) move(id, target).then((done) => done && setSelectedId(id));
            },
            onDragEnd: () => {
                setDragging(null);
                setOver(null);
            },
        };
    };

    /** Clases de estado de un hueco. */
    const slotState = (pokemon, where, key) => {
        const classes = [];
        if (over === key) classes.push("drop");
        if (multi) {
            if (where === "pc") classes.push(multi.includes(pokemon._id) ? "picked" : sellable(pokemon) ? "" : "dim");
            else classes.push("dim");
            return classes.join(" ");
        }
        if (compareFrom) {
            if (pokemon?._id === compareFrom) classes.push("selected");
            return classes.join(" ");
        }
        if (pokemon && pokemon._id === selectedId) classes.push("selected");
        else if (armed && canMove(selectedId, pokemon ? { where, id: pokemon._id } : { where: "empty" })) classes.push("target");
        return classes.join(" ");
    };

    // --- Ficha --------------------------------------------------------------------------------
    const sheetList = selectedWhere === "team" ? team : shownPc.some((p) => p._id === selectedId) ? shownPc : (selected ? [selected] : []);
    const sheetIndex = Math.max(0, sheetList.findIndex((p) => p._id === selectedId));
    const sheetActions = (pokemon) => {
        const where = whereOf(pokemon._id);
        const fav = (
            <button className={"btn-ghost favorite-toggle" + (pokemon.favorite ? " active" : "")} disabled={busy} onClick={() => toggleFavorite(pokemon)}
                aria-pressed={Boolean(pokemon.favorite)} aria-label={pokemon.favorite ? "Quitar de favoritos" : "Marcar como favorito"}
                title={pokemon.favorite ? "Quitar de favoritos" : "Marcar como favorito"}>
                <Heart size={18} aria-hidden="true" fill={pokemon.favorite ? "currentColor" : "none"} />
            </button>
        );
        const compare = <button className="btn-ghost" onClick={() => startCompare(pokemon._id)}><Scale size={18} aria-hidden="true" /> Comparar</button>;
        const moveBtn = wide && <button className="btn-ghost" onClick={() => setMoving(true)} disabled={busy}><Move size={18} aria-hidden="true" /> Mover</button>;
        if (where === "pc" && pokemon.listed) {
            return <>
                {compare}
                <button className="btn-primary" onClick={() => onFinish("market")}>Está a la venta: ver en el mercado</button>
            </>;
        }
        const sellBtn = (
            <button disabled={busy || pokemon.favorite || (where === "team" && team.length <= 1)} onClick={() => sell(pokemon)}
                aria-label={`Vender por ${pokemon.sellPrice} monedas`}><Coins size={18} aria-hidden="true" /> Vender · {pokemon.sellPrice}</button>
        );
        if (where === "team") {
            const buddy = isCompanion(pokemon);
            return <>
                {fav}
                <button className={"btn-ghost companion-toggle" + (buddy ? " active" : "")} disabled={busy} onClick={() => toggleCompanion(pokemon)} aria-pressed={buddy}
                    title={buddy ? "Dejar de llevarlo de compañero" : "Llevarlo de compañero por el mapa"}>
                    <Footprints size={18} aria-hidden="true" /> {buddy ? "Tu compañero" : "Compañero"}
                </button>
                {compare}{moveBtn}
                <button disabled={busy || team.length <= 1 || pcFull} onClick={() => toPc(pokemon)}>Al PC</button>
                {sellBtn}
            </>;
        }
        return <>
            {fav}{compare}{sellBtn}
            {teamHasRoom
                ? <button className="btn-primary" disabled={busy} onClick={() => toTeam(pokemon)}>Al equipo</button>
                : <button className="btn-primary" disabled={busy} onClick={() => { setSheetOpen(false); setMoving(true); }}>Cambiar por uno del equipo</button>}
        </>;
    };
    const sheetProps = (pokemon) => (whereOf(pokemon._id) === "team"
        ? { showHp: true, onReorderMoves: (order) => handleReorderMoves(pokemon, order), onRemoveItem: () => handleRemoveItem(pokemon) }
        : { showHp: false, showJustLevel: true, onRemoveItem: () => handleRemoveItem(pokemon) });
    const sheet = selected && (
        <PokemonSheet
            inline={wide}
            list={sheetList}
            index={sheetIndex}
            where={WHERE[selectedWhere]}
            onIndex={(index) => setSelectedId(sheetList[index]._id)}
            onClose={() => (wide ? setSelectedId(null) : setSheetOpen(false))}
            pokemonProps={sheetProps(selected)}
            footer={sheetActions}
        />
    );

    // --- Barra de abajo -------------------------------------------------------------------------
    let dock = null;
    if (multi) {
        const selectable = shownPc.filter(sellable).map((p) => p._id);
        const allPicked = selectable.length > 0 && selectable.every((id) => multi.includes(id));
        const pickedValue = pc.filter((p) => multi.includes(p._id)).reduce((sum, p) => sum + (p.sellPrice || 0), 0);
        dock = (
            <div className="team-dock__panel">
                <p className="team-dock__hint">
                    <strong>{multi.length === 1 ? "1 elegido" : `${multi.length} elegidos`}</strong> · toca los del PC que quieras vender. Los favoritos no se pueden elegir.
                </p>
                <div className="team-dock__row">
                    <button className="btn-ghost" onClick={() => setMulti(allPicked ? [] : [...new Set([...multi, ...selectable])])} disabled={selectable.length === 0}
                        title={allPicked ? "No elegir ninguno" : "Elegir todos los que se ven (con los filtros puestos)"}>
                        <CheckSquare size={18} aria-hidden="true" /> {allPicked ? "Ninguno" : "Todos"}
                    </button>
                    <button className="btn-primary" disabled={busy || multi.length === 0} onClick={() => sellPicked(multi)}>
                        <Coins size={18} aria-hidden="true" /> Vender{pickedValue ? ` · ${pickedValue}` : ""}
                    </button>
                    <button className="btn-ghost team-dock__close" onClick={() => setMulti(null)} aria-label="Dejar de elegir"><X size={18} aria-hidden="true" /></button>
                </div>
            </div>
        );
    } else if (compareFrom) {
        dock = (
            <div className="team-dock__panel">
                <div className="team-dock__row">
                    <p className="team-dock__hint grow">Toca otro pokemon (del equipo o del PC) para compararlo con <strong>{cap(findById(compareFrom)?.name)}</strong>.</p>
                    <button className="btn-ghost team-dock__close" onClick={() => setCompareFrom(null)} aria-label="Dejar de comparar"><X size={18} aria-hidden="true" /></button>
                </div>
            </div>
        );
    } else if (selected && (moving || !wide)) {
        const hint = selectedWhere === "team"
            ? "Toca otro del equipo para cambiarlos de sitio, o uno del PC para intercambiarlos."
            : selected.listed
            ? "Está a la venta en el mercado: no se puede mover."
            : teamHasRoom ? "Toca un hueco libre del equipo para meterlo, o uno del equipo para intercambiarlos." : "Toca uno del equipo para intercambiarlos.";
        dock = (
            <div className="team-dock__panel">
                <div className="team-dock__row">
                    <p className="team-dock__hint grow">
                        <strong>{cap(selected.name)}</strong> <span className="muted">Nv {selected.level} · {WHERE[selectedWhere]}{!wide && selected.sellPrice ? ` · vale ${selected.sellPrice}` : ""}</span><br />
                        <span className="small">{hint}</span>
                    </p>
                    <button className="btn-ghost team-dock__close" onClick={() => { setSelectedId(null); setMoving(false); }} aria-label="Dejar de elegir"><X size={18} aria-hidden="true" /></button>
                </div>
                {!wide &&
                    <div className="team-dock__actions">
                        <DockButton icon={FileText} onClick={() => setSheetOpen(true)}>Ficha</DockButton>
                        <DockButton icon={Scale} onClick={() => startCompare(selected._id)} disabled={team.length + pc.length < 2}>Comparar</DockButton>
                        <DockButton icon={Heart} onClick={() => toggleFavorite(selected)} disabled={busy} className={selected.favorite ? "fav" : ""} aria-pressed={Boolean(selected.favorite)}>
                            Favorito
                        </DockButton>
                        {selectedWhere === "team" &&
                            <DockButton icon={Footprints} onClick={() => toggleCompanion(selected)} disabled={busy} className={isCompanion(selected) ? "fav" : ""} aria-pressed={isCompanion(selected)}>
                                Compañero
                            </DockButton>}
                        {selected.listed
                            ? <DockButton icon={Tag} onClick={() => onFinish("market")}>Mercado</DockButton>
                            : selectedWhere === "team"
                            ? <DockButton icon={ArrowDownToLine} onClick={() => toPc(selected)} disabled={busy || team.length <= 1 || pcFull}>Al PC</DockButton>
                            : <DockButton icon={ArrowUpFromLine} onClick={() => toTeam(selected)} disabled={busy || !teamHasRoom}>Al equipo</DockButton>}
                        {!selected.listed &&
                            <DockButton icon={Coins} onClick={() => sell(selected)} disabled={busy || selected.favorite || (selectedWhere === "team" && team.length <= 1)}>
                                Vender
                            </DockButton>}
                    </div>}
            </div>
        );
    }

    const comparing = comparePair && comparePair.map(findById).every(Boolean)
        ? comparePair.map((id) => ({ pokemon: findById(id), where: WHERE[whereOf(id)] }))
        : null;
    const filterCount = countFilters(filters);

    return (
        <div className={"page team-view" + (dock ? " has-dock" : "") + (busy ? " busy" : "")}>
            {!wide && <PendingMoves />}

            {/* Equipo: seis huecos (en el móvil, en una fila que se queda arriba al bajar por el PC) */}
            <section className="panel team-box" aria-label="Equipo">
                <header className="box-head">
                    <h2>Equipo <small>{team.length}/{MAX_TEAM}</small></h2>
                    <span className="muted small">El 1º sale a combatir</span>
                </header>
                <ul className="team-box__slots">
                    {Array.from({ length: MAX_TEAM }, (_, index) => {
                        const pokemon = team[index] || null;
                        const key = pokemon ? pokemon._id : `empty-${index}`;
                        const target = pokemon ? { where: "team", id: pokemon._id } : { where: "empty" };
                        return (
                            <li key={key}>
                                <PokeSlot pokemon={pokemon} variant="team" lead={index === 0 && Boolean(pokemon)} showName={wide}
                                    state={slotState(pokemon, "team", key)}
                                    onClick={(e) => tap(pokemon, "team", e)}
                                    disabled={!pokemon && !(armed && selectedWhere === "pc")}
                                    drag={dragProps(key, target, pokemon?._id)}
                                    label={pokemon ? `${cap(pokemon.name)}, nivel ${pokemon.level}, ${pokemon.hp} de ${pokemon.maxHp} PS${index === 0 ? ", sale a combatir" : ""}` : "Hueco libre"}
                                    title={pokemon ? `${cap(pokemon.name)} · Nv ${pokemon.level} · ${pokemon.hp}/${pokemon.maxHp} PS` : "Hueco libre"} />
                            </li>
                        );
                    })}
                </ul>
            </section>

            {/* PC: rejilla de sprites con buscador, filtros y capacidad */}
            <section className={"panel pc-box" + (over === "pc-area" ? " drop" : "")} aria-label="PC" {...dragProps("pc-area", { where: "pcArea" })}>
                <header className="box-head">
                    <h2>PC <small>{pc.length}{pcCapacity !== null && `/${pcCapacity}`}</small></h2>
                    {pcInfo &&
                        <span className="pc-box__meter" role="meter" aria-valuenow={pcInfo.used} aria-valuemin={0} aria-valuemax={pcInfo.capacity}
                            aria-label={`PC: ${pcInfo.used} de ${pcInfo.capacity}`}>
                            <span style={{ width: `${Math.min(100, (pcInfo.used / Math.max(1, pcInfo.capacity)) * 100)}%` }} className={pcFull ? "full" : ""} />
                        </span>}
                    {!multi &&
                        <button type="button" className="btn-ghost pc-box__multi" onClick={() => startMulti()} disabled={pc.length === 0}>
                            <CheckSquare size={18} aria-hidden="true" /> Elegir varios
                        </button>}
                </header>
                {pc.length > 0 &&
                    <div className="pc-toolbar">
                        <label className="pc-search">
                            <Search size={16} aria-hidden="true" />
                            <input type="search" placeholder="Buscar" value={filters.text} onChange={(e) => setFilters({ ...filters, text: e.target.value })} aria-label="Buscar por nombre" />
                            {filters.text && <button type="button" className="btn-ghost pc-search__clear" onClick={() => setFilters({ ...filters, text: "" })} aria-label="Borrar búsqueda"><X size={16} aria-hidden="true" /></button>}
                        </label>
                        <button type="button" className={"pc-toolbar__filters" + (filterCount || sort !== "arrival" ? " active" : "")} onClick={() => setShowFilters(true)}>
                            <SlidersHorizontal size={18} aria-hidden="true" /> Filtros
                            {filterCount > 0 && <span className="tab-badge">{filterCount}</span>}
                        </button>
                    </div>}
                {(hasFilters(filters) || sort !== "arrival") && pc.length > 0 &&
                    <p className="pc-box__status muted small">
                        {shownPc.length} de {pc.length}{sort !== "arrival" && ` · por ${PC_SORTS.find(([k]) => k === sort)?.[1].toLowerCase()}`}
                    </p>}

                {shownPc.length === 0
                    ? <p className="empty-state pc-box__empty">{pc.length > 0
                        ? "Ningún pokemon del PC cumple los filtros."
                        : "El PC está vacío. Guarda aquí los pokemon que no lleves en el equipo."}</p>
                    : <ul className="pc-grid">
                        {shownPc.map((pokemon) => (
                            <li key={pokemon._id}>
                                <PokeSlot pokemon={pokemon} variant="box"
                                    state={slotState(pokemon, "pc", pokemon._id)}
                                    onClick={(e) => tap(pokemon, "pc", e)}
                                    onLongPress={multi ? undefined : () => startMulti(pokemon._id)}
                                    drag={dragProps(pokemon._id, { where: "pc", id: pokemon._id }, pokemon._id)}
                                    title={`${cap(pokemon.name)} · Nv ${pokemon.level}`} />
                            </li>
                        ))}
                    </ul>}

                {pcInfo &&
                    <footer className="pc-box__foot">
                        <p className="muted small">
                            {pcInfo.used}/{pcInfo.capacity} huecos
                            {pcInfo.perBadge > 0 && ` · cada medalla da ${pcInfo.perBadge} más`}
                            {pcInfo.boxes > 0 && ` · ${pcInfo.boxes} caja${pcInfo.boxes === 1 ? "" : "s"} comprada${pcInfo.boxes === 1 ? "" : "s"}`}
                        </p>
                        {pcInfo.nextBoxPrice != null &&
                            <button className="btn-ghost" disabled={busy} onClick={buyBox}>
                                <PackagePlus size={18} aria-hidden="true" /> +{pcInfo.boxSize} huecos · {pcInfo.nextBoxPrice}
                            </button>}
                    </footer>}
            </section>

            {/* Pantalla ancha: la ficha en la tercera columna */}
            {wide &&
                <div className="team-side">
                    <PendingMoves />
                    {sheet || (
                        <aside className="panel team-side__empty">
                            <h2>Ficha</h2>
                            <p className="muted">Haz clic en un pokemon para ver su ficha.</p>
                            <ul className="muted small">
                                <li>Arrástralo a otro hueco para moverlo: entre el equipo y el PC se intercambian.</li>
                                <li>Arrastra uno del equipo al PC para guardarlo.</li>
                                <li>Ctrl + clic en el PC para elegir varios y venderlos juntos.</li>
                            </ul>
                        </aside>
                    )}
                </div>}
            {!wide && sheetOpen && sheet}

            {dock && <div className="team-dock">{dock}</div>}

            {showFilters &&
                <PcFilters pc={pc} filters={filters} onChange={setFilters} sort={sort} sorts={PC_SORTS} onSort={setSort}
                    shown={shownPc.length} onClose={() => setShowFilters(false)} />}

            {comparing &&
                <CompareSheet
                    pair={comparing}
                    onClose={() => setComparePair(null)}
                    footer={<>
                        <button className="btn-ghost" onClick={() => { setCompareFrom(comparePair[0]); setComparePair(null); }}>
                            Cambiar {cap(comparing[1].pokemon.name)}
                        </button>
                        <button className="btn-primary" onClick={() => setComparePair(null)}>Listo</button>
                    </>}
                />}

        </div>
    );
};

export default TeamView;

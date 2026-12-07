import { useCallback, useContext, useEffect, useState } from "react";
import { ArrowLeftRight, Check, Inbox, Send, X } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import { getPc } from "../../utils/fetchPokemons";
import { answerTrade, closeTrade, confirmTrade, getLeaderboard, getTrades, offerTrade } from "../../utils/api/game";
import { cap } from "../../utils/battleEvents";
import "./Game.css";
import PokemonPicker, { PokemonPickerSheet } from "../../components/pokemon/PokemonPicker";
import EmptyState from "../../components/feedback/EmptyState";
import ArenaSprite from "../../components/combat/ArenaSprite";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import usePlayerStyles from "../../hooks/usePlayerStyles";
import { Toast } from "../../components/feedback/Feedback";
import { ScreenInfo } from "../../context/shellContext";

const STATUS = { offered: "Esperando respuesta", answered: "Esperando confirmación", done: "Hecho", rejected: "Rechazado", cancelled: "Cancelado" };

const MiniMon = ({ pokemon }) => (pokemon ? (
    <span className="trade-mon">
        <ArenaSprite src={pokemon.sprite} id={pokemon.id} shiny={pokemon.shiny} loading="lazy" boxClass="trade-mon__sprite" />
        <span><strong>{cap(pokemon.name)}{pokemon.shiny ? " ✨" : ""}</strong><small>Nv. {pokemon.level}</small></span>
    </span>
) : <span className="trade-mon empty">?</span>);

/** Intercambios: ofrecer, responder y confirmar. */
const Trades = ({ onFinish }) => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const [trades, setTrades] = useState([]);
    const [pc, setPc] = useState([]);
    const [players, setPlayers] = useState([]);
    const [to, setTo] = useState("");
    const [tab, setTab] = useState(null); // received | sent | new (null: la que toque al cargar)
    const [answering, setAnswering] = useState(null); // la oferta recibida a la que se está respondiendo
    const [message, setMessage] = useState(null);

    const load = useCallback(async () => {
        const [t, p] = await Promise.all([getTrades(), getPc()]);
        if (Array.isArray(t)) setTrades(t);
        if (Array.isArray(p)) setPc(p);
    }, []);
    useEffect(() => {
        load();
        getLeaderboard().then((rows) => Array.isArray(rows) && setPlayers(rows.map((r) => r.username)));
    }, [load]);
    // Las ofertas y respuestas llegan de otros jugadores: se refresca sola (si se está mirando) y al cambiar de pestaña
    useEffect(() => {
        const timer = setInterval(() => { if (!document.hidden) load(); }, 30000);
        return () => clearInterval(timer);
    }, [load]);

    // Aspecto de los entrenadores de los intercambios
    const styles = usePlayerStyles(trades.flatMap((t) => [t.from, t.to]));
    const inTrade = new Set(trades.filter((t) => ["offered", "answered"].includes(t.status)).flatMap((t) => [t.fromPokemon?._id, t.toPokemon?._id]));
    // Los que están a la venta, son favoritos o ya están en otro intercambio no se pueden ofrecer
    const tradeStatus = (p) => (inTrade.has(p._id) ? { disabled: "Ya está en otro intercambio" }
        : p.listed ? { disabled: "Está a la venta en el mercado" }
        : p.favorite ? { disabled: "Es favorito: no se intercambia" } : {});

    const run = async (promise, okText) => {
        const res = await promise;
        if (res.error) {
            setMessage({ type: "error", text: res.error });
            return false;
        }
        setTrades(res);
        setMessage(okText ? { type: "ok", text: okText } : null);
        await Promise.all([getMisPokemons(), getPc().then((p) => Array.isArray(p) && setPc(p))]);
        return true;
    };

    const send = async (pokemon) => {
        if (!to.trim()) return setMessage({ type: "error", text: "Escribe a qué jugador se lo ofreces." });
        if (await run(offerTrade(to.trim(), pokemon._id), `Has ofrecido a ${cap(pokemon.name)} a ${to.trim()}.`)) {
            setTo("");
            setTab("sent");
        }
    };

    const incoming = trades.filter((t) => !t.mine && t.status === "offered");
    const toConfirm = trades.filter((t) => t.mine && t.status === "answered");
    const waiting = trades.filter((t) => ["offered", "answered"].includes(t.status) && !incoming.includes(t) && !toConfirm.includes(t));
    const history = trades.filter((t) => !["offered", "answered"].includes(t.status)).slice(0, 8);
    const pendingCount = incoming.length + toConfirm.length;
    const shownTab = tab || (pendingCount > 0 ? "received" : "new");
    const TABS = [
        { key: "received", label: "Recibidas", count: pendingCount },
        { key: "sent", label: "Enviadas", count: waiting.length },
        { key: "new", label: "Nueva" },
    ];

    const TradeRow = ({ trade, children }) => (
        <li className="trade-row">
            <div className="trade-row__pair">
                <div><small className="muted trade-who"><TrainerSprite sprite={styles[trade.from]?.appearance} size={24} /> {trade.from}</small><MiniMon pokemon={trade.fromPokemon} /></div>
                <ArrowLeftRight size={20} aria-hidden="true" />
                <div><small className="muted trade-who"><TrainerSprite sprite={styles[trade.to]?.appearance} size={24} /> {trade.to}</small><MiniMon pokemon={trade.toPokemon} /></div>
            </div>
            <div className="trade-row__side">
                <span className="chip">{STATUS[trade.status]}</span>
                {trade.result?.evolutions?.map((e) => <span key={e.from} className="chip gold">¡{cap(e.from)} → {cap(e.to)}!</span>)}
                {children}
            </div>
        </li>
    );

    return (
        <section className="page game-page">
            <ScreenInfo><p>Cambia pokemon con otros jugadores. Los que evolucionan por intercambio (Kadabra, Machoke, Graveler, Haunter...) evolucionan al llegar.</p></ScreenInfo>
            <Toast message={message} onClose={() => setMessage(null)} />

            <nav className="segmented full sticky-bar" aria-label="Intercambios">
                {TABS.map((t) => (
                    <button key={t.key} className={shownTab === t.key ? "active" : ""} aria-pressed={shownTab === t.key} onClick={() => { setTab(t.key); load(); }}>
                        {t.label}{t.count ? <small>{t.count}</small> : null}
                    </button>
                ))}
            </nav>

            {shownTab === "received" && <>
                {pendingCount === 0 &&
                    <EmptyState icon={Inbox} title="Nada pendiente" action={{ label: "Hacer una oferta", icon: Send, onClick: () => setTab("new") }}>
                        Aquí salen las ofertas que te hacen y las respuestas que tienes que confirmar.
                    </EmptyState>}
                {incoming.length > 0 && (
                    <section className="panel">
                        <h2>Te ofrecen</h2>
                        <ul className="trade-list">
                            {incoming.map((t) => (
                                <TradeRow key={t._id} trade={t}>
                                    <div className="chip-row">
                                        <button className="btn-primary" onClick={() => setAnswering(t)}>Elegir qué doy</button>
                                        <button onClick={() => run(closeTrade(t._id), "Oferta rechazada.")}><X size={16} aria-hidden="true" /> Rechazar</button>
                                    </div>
                                </TradeRow>
                            ))}
                        </ul>
                    </section>
                )}
                {toConfirm.length > 0 && (
                    <section className="panel">
                        <h2>Para confirmar</h2>
                        <ul className="trade-list">
                            {toConfirm.map((t) => (
                                <TradeRow key={t._id} trade={t}>
                                    <div className="chip-row">
                                        <button className="btn-primary" onClick={() => run(confirmTrade(t._id), "¡Intercambio hecho!")}><Check size={16} aria-hidden="true" /> Intercambiar</button>
                                        <button onClick={() => run(closeTrade(t._id), "Intercambio cancelado.")}>Cancelar</button>
                                    </div>
                                </TradeRow>
                            ))}
                        </ul>
                    </section>
                )}
            </>}

            {shownTab === "sent" && <>
                {waiting.length === 0 && history.length === 0 &&
                    <EmptyState icon={ArrowLeftRight} title="Todavía no has hecho intercambios" action={{ label: "Hacer una oferta", icon: Send, onClick: () => setTab("new") }} />}
                {waiting.length > 0 && (
                    <section className="panel">
                        <h2>Esperando</h2>
                        <ul className="trade-list">
                            {waiting.map((t) => (
                                <TradeRow key={t._id} trade={t}>
                                    <button onClick={() => run(closeTrade(t._id), "Cerrado.")}>{t.mine ? "Cancelar" : "Retirar"}</button>
                                </TradeRow>
                            ))}
                        </ul>
                    </section>
                )}
                {history.length > 0 && (
                    <section className="panel">
                        <h2>Últimos</h2>
                        <ul className="trade-list">{history.map((t) => <TradeRow key={t._id} trade={t} />)}</ul>
                    </section>
                )}
            </>}

            {shownTab === "new" &&
                <section className="panel trade-new">
                    <label className="trade-to">
                        <span>Jugador</span>
                        <input type="text" list="trade-players" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Nombre del jugador" />
                        <datalist id="trade-players">{players.map((p) => <option key={p} value={p} />)}</datalist>
                    </label>
                    <PokemonPicker inline team={misPokemons} pc={pc} status={tradeStatus}
                        actionLabel={([p]) => (p ? `Ofrecer a ${cap(p.name)}` : "Elige uno")}
                        onConfirm={([p]) => send(p)} />
                </section>}

            {answering &&
                <PokemonPickerSheet title={`¿Qué das por ${cap(answering.fromPokemon?.name)}?`} onClose={() => setAnswering(null)}
                    intro={<p>{answering.from} te ofrece a {cap(answering.fromPokemon?.name)} (Nv. {answering.fromPokemon?.level}). Elige el tuyo: luego {answering.from} tiene que confirmar.</p>}
                    team={misPokemons} pc={pc} status={tradeStatus}
                    actionLabel={([p]) => (p ? `Ofrecer a ${cap(p.name)}` : "Elige uno")}
                    onConfirm={async ([p]) => (await run(answerTrade(answering._id, p._id), "Respuesta enviada: falta que confirme.")) && setAnswering(null)} />}

        </section>
    );
};

export default Trades;

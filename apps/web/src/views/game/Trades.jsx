import { useCallback, useContext, useEffect, useState } from "react";
import { ArrowLeftRight, Check, RefreshCw, Send, X } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import { getPc } from "../../utils/fetchPokemons";
import { answerTrade, closeTrade, confirmTrade, getLeaderboard, getTrades, offerTrade } from "../../utils/api/game";
import { cap } from "../../utils/battleEvents";
import "./Game.css";
import Sprite from "../../components/pokemon/Sprite";
import ArenaSprite from "../../components/combat/ArenaSprite";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import usePlayerStyles from "../../hooks/usePlayerStyles";

const STATUS = { offered: "Esperando respuesta", answered: "Esperando confirmación", done: "Hecho", rejected: "Rechazado", cancelled: "Cancelado" };

const MiniMon = ({ pokemon }) => (pokemon ? (
    <span className="trade-mon">
        <ArenaSprite src={pokemon.sprite} id={pokemon.id} shiny={pokemon.shiny} loading="lazy" boxClass="trade-mon__sprite" />
        <span><strong>{cap(pokemon.name)}{pokemon.shiny ? " ✨" : ""}</strong><small>Nv. {pokemon.level}</small></span>
    </span>
) : <span className="trade-mon empty">?</span>);

/** Elegir uno de mis pokemon (equipo y PC). */
const PokemonChooser = ({ pokemons, value, onChange }) => (
    <div className="target-list trade-chooser">
        {pokemons.map((p) => (
            <button key={p._id} type="button" className={"target" + (value === p._id ? " selected" : "")} onClick={() => onChange(p._id)}>
                <Sprite pokemon={p} />
                {cap(p.name)}
                <small>Nv. {p.level}{p.inPc ? " · PC" : ""}</small>
            </button>
        ))}
    </div>
);

/** Intercambios: ofrecer, responder y confirmar. */
const Trades = ({ onFinish }) => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const [trades, setTrades] = useState([]);
    const [pc, setPc] = useState([]);
    const [players, setPlayers] = useState([]);
    const [to, setTo] = useState("");
    const [offerMon, setOfferMon] = useState(null);
    const [answering, setAnswering] = useState(null); // { id, pokemonId }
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

    // Aspecto de los entrenadores de los intercambios
    const styles = usePlayerStyles(trades.flatMap((t) => [t.from, t.to]));
    const mine = [...misPokemons, ...pc.map((p) => ({ ...p, inPc: true }))];
    const busy = new Set(trades.filter((t) => ["offered", "answered"].includes(t.status)).flatMap((t) => [t.fromPokemon?._id, t.toPokemon?._id]));
    // Los que están a la venta en el mercado o son favoritos no se pueden intercambiar
    const available = mine.filter((p) => !busy.has(p._id) && !p.listed && !p.favorite);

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

    const send = async () => {
        if (await run(offerTrade(to.trim(), offerMon), `Oferta enviada a ${to}.`)) {
            setOfferMon(null);
            setTo("");
        }
    };

    const incoming = trades.filter((t) => !t.mine && t.status === "offered");
    const toConfirm = trades.filter((t) => t.mine && t.status === "answered");
    const waiting = trades.filter((t) => ["offered", "answered"].includes(t.status) && !incoming.includes(t) && !toConfirm.includes(t));
    const history = trades.filter((t) => !["offered", "answered"].includes(t.status)).slice(0, 8);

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
            <header className="panel game-head">
                <div>
                    <h1>Intercambios</h1>
                    <p className="muted">Cambia pokemon con otros jugadores. Los que evolucionan por intercambio (Kadabra, Machoke, Graveler, Haunter...) evolucionan al llegar.</p>
                </div>
                <button className="btn-ghost" onClick={load} aria-label="Actualizar"><RefreshCw size={18} aria-hidden="true" /></button>
            </header>
            {message && <p className={"toast " + message.type}>{message.text}</p>}

            {incoming.length > 0 && (
                <section className="panel">
                    <h2>Te ofrecen</h2>
                    <ul className="trade-list">
                        {incoming.map((t) => (
                            <TradeRow key={t._id} trade={t}>
                                {answering?.id === t._id ? (
                                    <>
                                        <p className="muted small">Elige qué das a cambio:</p>
                                        <PokemonChooser pokemons={available} value={answering.pokemonId} onChange={(id) => setAnswering({ id: t._id, pokemonId: id })} />
                                        <div className="chip-row">
                                            <button className="btn-primary" disabled={!answering.pokemonId}
                                                onClick={async () => (await run(answerTrade(t._id, answering.pokemonId), "Respuesta enviada: falta que confirme.")) && setAnswering(null)}>
                                                <Send size={16} aria-hidden="true" /> Ofrecer este
                                            </button>
                                            <button onClick={() => setAnswering(null)}>Volver</button>
                                        </div>
                                    </>
                                ) : (
                                    <div className="chip-row">
                                        <button className="btn-primary" onClick={() => setAnswering({ id: t._id, pokemonId: null })}>Elegir qué doy</button>
                                        <button onClick={() => run(closeTrade(t._id), "Oferta rechazada.")}><X size={16} aria-hidden="true" /> Rechazar</button>
                                    </div>
                                )}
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

            <section className="panel">
                <h2>Nueva oferta</h2>
                <label className="trade-to">
                    <span>Jugador</span>
                    <input type="text" list="trade-players" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Nombre del jugador" />
                    <datalist id="trade-players">{players.map((p) => <option key={p} value={p} />)}</datalist>
                </label>
                <p className="muted small">Elige el pokemon que ofreces:</p>
                <PokemonChooser pokemons={available} value={offerMon} onChange={setOfferMon} />
                <button className="btn-primary" disabled={!to.trim() || !offerMon} onClick={send}><Send size={16} aria-hidden="true" /> Enviar oferta</button>
            </section>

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

            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Trades;

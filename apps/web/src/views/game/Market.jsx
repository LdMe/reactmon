import { useCallback, useContext, useEffect, useState } from "react";
import { Coins, Store, Tag, Clock, X } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { getPc } from "../../utils/fetchPokemons";
import { getMarket, getQuote, createListing, cancelListing, buyListing } from "../../utils/api/market";
import PokemonRow from "../../components/pokemon/PokemonRow";
import PokemonSheet from "../../components/pokemon/PokemonSheet";
import Modal from "../../components/modal/Modal";
import { cap } from "../../utils/battleEvents";
import { timeLeft } from "../../utils/timeLeft";
import "./Game.css";
import TrainerSprite from "../../components/trainer/TrainerSprite";

const TABS = [
    { key: "buy", label: "Comprar" },
    { key: "sell", label: "Vender" },
    { key: "mine", label: "Mis ventas" },
];
const SORTS = {
    recent: { label: "Recientes", fn: null },
    cheap: { label: "Más baratos", fn: (a, b) => a.price - b.price },
    grade: { label: "Mejor calidad", fn: (a, b) => (b.pokemon.quality || 0) - (a.pokemon.quality || 0) },
    level: { label: "Nivel", fn: (a, b) => b.pokemon.level - a.pokemon.level },
};
const STATUS = { open: "A la venta", sold: "Vendido", cancelled: "Retirado", expired: "Caducado" };
const pct = (n) => `${Math.round(n * 100)} %`;

/**
 * Mercado: pokemon que pone a la venta el juego cada pocas horas y los que venden otros jugadores.
 * Se compra al precio fijado; los jugadores venden pokemon de su PC por el precio que quieran
 * (dentro de unos límites según su valor) y cobran el precio menos una comisión.
 */
const Market = ({ onFinish }) => {
    const { getMisPokemons } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    const [tab, setTab] = useState("buy");
    const [data, setData] = useState(null);
    const [pc, setPc] = useState([]);
    const [sort, setSort] = useState("recent");
    const [origin, setOrigin] = useState("all"); // all | system | players
    const [sheet, setSheet] = useState(null); // índice en la lista de ofertas que se ve
    const [selling, setSelling] = useState(null); // { pokemon, quote, price }
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);

    const load = useCallback(async () => {
        const [m, p] = await Promise.all([getMarket(), getPc()]);
        if (m?.error) setMessage({ type: "error", text: m.error });
        else setData(m);
        if (Array.isArray(p)) setPc(p);
    }, []);
    useEffect(() => { load(); }, [load]);

    const run = async (request, okText) => {
        setBusy(true);
        try {
            const res = await request();
            if (res?.error) {
                setMessage({ type: "error", text: res.error });
                return null;
            }
            setMessage({ type: "ok", text: typeof okText === "function" ? okText(res) : okText });
            return res;
        } finally {
            setBusy(false);
        }
    };

    if (!data) return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;
    const { rules } = data;

    const offers = data.offers
        .filter((o) => origin === "all" || (origin === "system" ? o.system : !o.system))
        .sort(SORTS[sort].fn || (() => 0));
    const sheetOffer = sheet !== null ? offers[sheet] : null;

    const buy = async (offer) => {
        if (!confirm(`¿Comprar a ${cap(offer.pokemon.name)} por ${offer.price} monedas?`)) return;
        const res = await run(() => buyListing(offer._id), (r) => `¡${cap(r.bought.name)} es tuyo! Está en ${r.bought.where === "team" ? "tu equipo" : "el PC"}.`);
        if (!res) return;
        setSheet(null);
        await Promise.all([load(), getMisPokemons(), refreshUserData()]);
    };
    const openSell = async (pokemon) => {
        const quote = await getQuote(pokemon._id);
        if (quote?.error) return setMessage({ type: "error", text: quote.error });
        setSelling({ pokemon, quote, price: Math.round(quote.value) });
    };
    const confirmSell = async () => {
        const { pokemon, price } = selling;
        const res = await run(() => createListing(pokemon._id, price), `${cap(pokemon.name)} está a la venta por ${price} monedas.`);
        if (!res) return;
        setData(res);
        setSelling(null);
        setTab("mine");
        load();
    };
    const cancel = async (listing) => {
        const res = await run(() => cancelListing(listing._id), "Has retirado la oferta: el pokemon vuelve a estar libre en tu PC.");
        if (res) { setData(res); load(); }
    };

    const sellable = pc.filter((p) => !p.favorite && !p.listed);
    const openMine = data.mine.filter((l) => l.status === "open").length;

    return (
        <section className="page game-page market">
            <header className="panel game-head">
                <div>
                    <h1>Mercado</h1>
                    <p className="muted">
                        Cada pocas horas llegan pokemon nuevos (los siguientes, en {timeLeft(rules.nextSystemOffers)}), y otros entrenadores venden los suyos.
                        No puedes comprar pokemon por encima de tu nivel máximo ({data.maxLevel}).
                    </p>
                </div>
                <span className="money-badge"><Coins size={18} aria-hidden="true" /> {data.money}</span>
            </header>
            {message && <p className={"toast " + message.type} role="status" onClick={() => setMessage(null)}>{message.text}</p>}

            {/* Pestañas y filtros fijos arriba; solo baja la lista */}
            <div className="sticky-bar stack">
            <nav className="segmented full" aria-label="Mercado">
                {TABS.map((t) => (
                    <button key={t.key} className={tab === t.key ? "active" : ""} aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
                        {t.label}{t.key === "buy" ? <small>{data.offers.length}</small> : t.key === "mine" && openMine ? <small>{openMine}</small> : null}
                    </button>
                ))}
            </nav>

            {tab === "buy" &&
                <div className="market-tools">
                    <select value={origin} onChange={(e) => { setOrigin(e.target.value); setSheet(null); }} aria-label="De quién">
                        <option value="all">Todas las ofertas</option>
                        <option value="system">Del mercado</option>
                        <option value="players">De entrenadores</option>
                    </select>
                    <select value={sort} onChange={(e) => { setSort(e.target.value); setSheet(null); }} aria-label="Ordenar">
                        {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
                    </select>
                </div>}
            </div>

            {tab === "buy" && <>
                {offers.length === 0
                    ? <p className="panel empty-state">No hay ofertas ahora mismo. Vuelve en {timeLeft(rules.nextSystemOffers)}.</p>
                    : <ul className="team-list">
                        {offers.map((offer, i) => (
                            <li key={offer._id}>
                                <PokemonRow pokemon={offer.pokemon} showHp={false} onClick={() => setSheet(i)}
                                    state={offer.pokemon.level > data.maxLevel ? "dim" : ""}
                                    badge={<span className="market-price"><Coins size={14} aria-hidden="true" /> {offer.price}</span>} />
                                <small className="muted market-meta">
                                    {offer.system ? <><Store size={12} aria-hidden="true" /> Mercado</> : <><TrainerSprite sprite={offer.sellerAppearance} size={20} /> {offer.seller}</>}
                                    {" · "}<Clock size={12} aria-hidden="true" /> {timeLeft(offer.expiresAt)}
                                </small>
                            </li>
                        ))}
                    </ul>}
            </>}

            {tab === "sell" && (!rules.canSell
                ? <p className="panel empty-state">Para vender en el mercado necesitas {rules.minBadges} medalla{rules.minBadges === 1 ? "" : "s"}.</p>
                : <>
                    <p className="panel muted small">
                        Elige un pokemon de tu PC. Puedes pedir entre {rules.minPriceRate}× y {rules.maxPriceRate}× su valor; al venderse cobras el precio menos un {pct(rules.commission)} de comisión.
                        Mientras está a la venta sigue en tu PC, pero no puedes usarlo. Dura {rules.listingDays} días y puedes tener {rules.maxListings} a la venta a la vez.
                    </p>
                    {sellable.length === 0
                        ? <p className="panel empty-state">No tienes pokemon en el PC que puedas vender (los favoritos no se venden).</p>
                        : <ul className="team-list">
                            {sellable.map((p) => (
                                <li key={p._id}><PokemonRow pokemon={p} showHp={false} onClick={() => openSell(p)} /></li>
                            ))}
                        </ul>}
                </>)}

            {tab === "mine" && (data.mine.length === 0
                ? <p className="panel empty-state">Todavía no has puesto nada a la venta.</p>
                : <ul className="team-list">
                    {data.mine.map((l) => (
                        <li key={l._id} className="market-mine">
                            {l.pokemon
                                ? <PokemonRow pokemon={l.pokemon} showHp={false} badge={<span className="market-price"><Coins size={14} aria-hidden="true" /> {l.price}</span>} />
                                : <div className="panel">{cap(l.summary?.name)} · Nv. {l.summary?.level}</div>}
                            <div className="market-mine__status">
                                <span className={"chip status-" + l.status}>{STATUS[l.status]}</span>
                                {l.status === "open" && <small className="muted">Quedan {timeLeft(l.expiresAt)}</small>}
                                {l.status === "sold" && <small className="muted">Has cobrado {l.earned} monedas</small>}
                                {l.status === "open" && <button className="btn-ghost" disabled={busy} onClick={() => cancel(l)}><X size={16} aria-hidden="true" /> Retirar</button>}
                            </div>
                        </li>
                    ))}
                </ul>)}

            {sheetOffer &&
                <PokemonSheet
                    list={offers.map((o) => o.pokemon)}
                    index={sheet}
                    where={sheetOffer.system ? "Mercado" : `Vende ${sheetOffer.seller}`}
                    onIndex={setSheet}
                    onClose={() => setSheet(null)}
                    pokemonProps={{ showHp: false, showJustLevel: true }}
                    showSellPrice={false}
                    footer={() => {
                        const tooHigh = sheetOffer.pokemon.level > data.maxLevel;
                        const poor = data.money < sheetOffer.price;
                        return (
                            <button className="btn-primary" disabled={busy || tooHigh || poor} onClick={() => buy(sheetOffer)}>
                                <Coins size={18} aria-hidden="true" />
                                {tooHigh ? `Por encima de tu nivel máximo (${data.maxLevel})` : poor ? `Te faltan ${sheetOffer.price - data.money} monedas` : `Comprar por ${sheetOffer.price}`}
                            </button>
                        );
                    }}
                />}

            {selling &&
                <Modal onClose={() => setSelling(null)} title={<h2>Vender a {cap(selling.pokemon.name)}</h2>}
                    footer={<>
                        <button className="btn-ghost" onClick={() => setSelling(null)}>Cancelar</button>
                        <button className="btn-primary" disabled={busy} onClick={confirmSell}><Tag size={18} aria-hidden="true" /> Poner a la venta</button>
                    </>}>
                    <div className="market-sell">
                        <PokemonRow pokemon={selling.pokemon} showHp={false} />
                        <p>Vale <strong>{selling.quote.value}</strong> monedas. Puedes pedir entre {selling.quote.min} y {selling.quote.max}.</p>
                        <input type="range" min={selling.quote.min} max={selling.quote.max} value={selling.price}
                            onChange={(e) => setSelling({ ...selling, price: Number(e.target.value) })} aria-label="Precio (deslizador)" />
                        <label className="market-sell__price">
                            <span>Precio</span>
                            <input type="number" min={selling.quote.min} max={selling.quote.max} value={selling.price}
                                onChange={(e) => setSelling({ ...selling, price: Number(e.target.value) || 0 })} />
                        </label>
                        <p className="muted small">Si se vende, cobras {Math.floor(selling.price * (1 - selling.quote.commission))} monedas ({pct(selling.quote.commission)} de comisión).</p>
                        {selling.pokemon.heldItem && <p className="muted small">Lo que lleva equipado vuelve a tu mochila.</p>}
                    </div>
                </Modal>}

            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Market;

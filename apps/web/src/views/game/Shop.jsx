import { useContext, useEffect, useState } from "react";
import { Coins, Minus, Plus, ShoppingCart, Info, Sparkles, Check, Clock, PartyPopper, Store } from "lucide-react";
import { getShop, buyItem, getBag } from "../../utils/api/game";
import loggedInContext from "../../context/loggedInContext";
import ItemIcon from "./ItemIcon";
import { MoveInfoModal } from "../../components/moves/MoveInfo";
import { ITEM_CATEGORIES as CATEGORIES, categoryOf } from "../../utils/itemCategories";
import { endsIn } from "../../utils/timeLeft";
import { availableOffers, markOffersSeen } from "../../utils/shopSeen";
import "./Game.css";

/** Lo que aún se puede comprar de una oferta (Infinity si no tiene límite). */
const remainingOf = (offer) => (offer.limit ? Math.max(0, offer.limit - offer.bought) : Infinity);

const limitText = (offer) => {
    if (!offer.limit) return "Sin límite";
    if (offer.bought === 0) return offer.limit === 1 ? "Uno por entrenador" : `Hasta ${offer.limit} por entrenador`;
    return `Puedes comprar ${remainingOf(offer)} más`;
};

/**
 * Tienda: arriba, los productos estrella (la oferta del día y los de los eventos), que solo están un
 * tiempo; debajo, lo que se vende siempre, por categorías.
 */
const Shop = ({ onFinish }) => {
    const { refreshUserData } = useContext(loggedInContext);
    const [catalog, setCatalog] = useState([]);
    const [bag, setBag] = useState(null);
    const [quantities, setQuantities] = useState({});
    const [message, setMessage] = useState(null);
    const [category, setCategory] = useState("heal");
    const [moveInfo, setMoveInfo] = useState(null); // MT/MO cuya ficha de movimiento se está viendo

    useEffect(() => {
        getShop().then((data) => {
            if (!Array.isArray(data)) return;
            setCatalog(data);
            markOffersSeen(availableOffers(data)); // ya no salen como "nuevos" en la pantalla principal
        });
        getBag().then((data) => !data.error && setBag(data));
    }, []);

    // Cada producto (o cada oferta) lleva su propia cantidad
    const idOf = (item) => item.offer?.id || item.key;
    const maxOf = (item) => Math.min(99, item.offer ? remainingOf(item.offer) : 99);
    const quantityOf = (item) => Math.min(quantities[idOf(item)] || 1, Math.max(1, maxOf(item)));
    const setQuantity = (item, value) => setQuantities({ ...quantities, [idOf(item)]: Math.max(1, Math.min(maxOf(item), value)) });

    const handleBuy = async (item) => {
        const quantity = quantityOf(item);
        const data = await buyItem(item.key, quantity, item.offer?.id);
        if (data.error) {
            setMessage({ type: "error", text: data.error });
            return;
        }
        setBag(data);
        if (item.offer) {
            setCatalog((list) => list.map((i) => (i.offer?.id === item.offer.id ? { ...i, offer: { ...i.offer, bought: i.offer.bought + quantity } } : i)));
        }
        setMessage({ type: "ok", text: `Has comprado ${quantity} × ${item.name}.` });
        refreshUserData();
    };

    const featured = catalog.filter((item) => item.offer);
    const regular = catalog.filter((item) => !item.offer);

    const moveButton = (item) => item.move &&
        <button type="button" className="btn-ghost item-card__move" onClick={() => setMoveInfo(item)}>
            <Info size={16} aria-hidden="true" /> Ver qué hace {item.name.replace(/^M[TO] /, "")}
        </button>;

    const buyControls = (item) => {
        const quantity = quantityOf(item);
        const total = item.price * quantity;
        const single = maxOf(item) === 1;
        return (
            <div className="item-card__buy">
                {!single &&
                    <div className="stepper">
                        <button className="btn-ghost" onClick={() => setQuantity(item, quantity - 1)} aria-label="Menos"><Minus size={16} /></button>
                        <input type="number" min={1} max={maxOf(item)} value={quantity}
                            onChange={(e) => setQuantity(item, Number(e.target.value) || 1)} aria-label={`Cantidad de ${item.name}`} />
                        <button className="btn-ghost" onClick={() => setQuantity(item, quantity + 1)} aria-label="Más"><Plus size={16} /></button>
                    </div>}
                <button className="btn-primary" onClick={() => handleBuy(item)} disabled={!bag || bag.money < total}>
                    <ShoppingCart size={16} aria-hidden="true" /> {single ? `Comprar por ${total}` : total}
                </button>
            </div>
        );
    };

    const head = (item, price) => (
        <div className="item-card__head">
            <span className={"item-icon kind-" + item.kind}><ItemIcon item={item} /></span>
            <div>
                <strong>{item.name}</strong>
                <small className="muted">Tienes {bag?.items?.[item.key] || 0}</small>
            </div>
            {price}
        </div>
    );

    const featuredCard = (item) => {
        const { offer } = item;
        const soldOut = remainingOf(offer) === 0;
        const sale = offer.regularPrice && offer.regularPrice > item.price;
        return (
            <li key={offer.id} className={"item-card shop-offer" + (offer.source === "event" ? " event" : "")}>
                <p className="shop-offer__tag">
                    {offer.source === "daily"
                        ? <><Sparkles size={16} aria-hidden="true" /> Oferta del día</>
                        : <><PartyPopper size={16} aria-hidden="true" /> {offer.event}</>}
                    <span className="shop-offer__time"><Clock size={14} aria-hidden="true" /> {endsIn(offer.until)}</span>
                </p>
                {head(item, (
                    <span className="price shop-offer__price">
                        {sale && <s className="muted">{offer.regularPrice}</s>}
                        <Coins size={14} aria-hidden="true" /> {item.price}
                    </span>
                ))}
                <p className="item-card__desc">{item.description}</p>
                <p className="shop-offer__rules muted">
                    {sale ? "Rebajado mientras dure" : offer.regularPrice ? "También se vende a diario" : "No se vende a diario"} · {limitText(offer)}
                </p>
                {moveButton(item)}
                {soldOut
                    ? <p className="shop-offer__done"><Check size={16} aria-hidden="true" /> {offer.source === "daily" ? "Ya la has comprado. Mañana habrá otra." : "Ya has comprado todos los que podías."}</p>
                    : buyControls(item)}
            </li>
        );
    };

    return (
        <section className="page game-page">
            <header className="panel game-head">
                <div>
                    <h1>Tienda</h1>
                    <p className="muted">Lo básico, siempre; los productos estrella, solo por un tiempo.</p>
                </div>
                {bag && <span className="money-badge"><Coins size={18} aria-hidden="true" /> {bag.money}</span>}
            </header>
            {message && <p className={"toast shop-toast " + message.type} role="status">{message.text}</p>}

            {featured.length > 0 &&
                <section className="shop-section" aria-labelledby="shop-featured">
                    <div className="shop-section__head">
                        <h2 id="shop-featured"><Sparkles size={20} aria-hidden="true" /> Solo por tiempo limitado</h2>
                        <p className="muted">No siempre están: cuando se acaba el plazo, desaparecen.</p>
                    </div>
                    <ul className="item-grid">{featured.map(featuredCard)}</ul>
                </section>}

            <section className="shop-section" aria-labelledby="shop-regular">
                <div className="shop-section__head">
                    <h2 id="shop-regular"><Store size={20} aria-hidden="true" /> Siempre a la venta</h2>
                    <p className="muted">Lo puedes comprar cualquier día.</p>
                </div>
                <div className="segmented full scroll shop-tabs sticky-bar" role="tablist" aria-label="Categorías de la tienda">
                    {CATEGORIES.map((c) => ({ ...c, count: regular.filter((item) => categoryOf(item) === c.key).length }))
                        .filter((c) => c.count > 0 || c.key === category)
                        .map((c) => (
                            <button key={c.key} type="button" role="tab" aria-selected={category === c.key}
                                className={category === c.key ? "active" : ""} onClick={() => setCategory(c.key)}>
                                {c.label} <small>{c.count}</small>
                            </button>
                        ))}
                </div>
                <ul className="item-grid">
                    {regular.filter((item) => categoryOf(item) === category).map((item) => (
                        <li key={item.key} className="item-card">
                            {head(item, <span className="price"><Coins size={14} aria-hidden="true" /> {item.price}</span>)}
                            <p className="item-card__desc">{item.description}</p>
                            {moveButton(item)}
                            {buyControls(item)}
                        </li>
                    ))}
                </ul>
            </section>

            {moveInfo && <MoveInfoModal name={moveInfo.move} label={moveInfo.name.replace(/^M[TO] /, "")} onClose={() => setMoveInfo(null)} />}
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("bag")}>Mochila</button>
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Shop;

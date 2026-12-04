import { useContext, useEffect, useState } from "react";
import { Coins, Minus, Plus, ShoppingCart, Info, Sparkles, Check } from "lucide-react";
import { getShop, buyItem, getBag } from "../../utils/api/game";
import loggedInContext from "../../context/loggedInContext";
import ItemIcon from "./ItemIcon";
import { MoveInfoModal } from "../../components/moves/MoveInfo";
import { ITEM_CATEGORIES as CATEGORIES, categoryOf } from "../../utils/itemCategories";
import "./Game.css";


/** Tienda: comprar objetos con el dinero ganado en combate. */
const Shop = ({ onFinish }) => {
    const { refreshUserData } = useContext(loggedInContext);
    const [catalog, setCatalog] = useState([]);
    const [bag, setBag] = useState(null);
    const [quantities, setQuantities] = useState({});
    const [message, setMessage] = useState(null);
    const [category, setCategory] = useState("heal");
    const [moveInfo, setMoveInfo] = useState(null); // MT/MO cuya ficha de movimiento se está viendo

    useEffect(() => {
        getShop().then((data) => !data.error && setCatalog(data));
        getBag().then((data) => !data.error && setBag(data));
    }, []);

    const quantityOf = (key) => quantities[key] || 1;
    const setQuantity = (key, value) => setQuantities({ ...quantities, [key]: Math.max(1, Math.min(99, value)) });

    const handleBuy = async (item) => {
        const quantity = item.offer ? 1 : quantityOf(item.key);
        const data = await buyItem(item.key, quantity);
        if (data.error) {
            setMessage({ type: "error", text: data.error });
            return;
        }
        setBag(data);
        if (item.offer) setCatalog((list) => list.map((i) => (i.key === item.key && i.offer ? { ...i, offer: { ...i.offer, bought: true } } : i)));
        setMessage({ type: "ok", text: `Has comprado ${quantity} × ${item.name}.` });
        refreshUserData();
    };

    const offer = catalog.find((item) => item.offer);
    const regular = catalog.filter((item) => !item.offer);
    const moveButton = (item) => item.move &&
        <button type="button" className="btn-ghost item-card__move" onClick={() => setMoveInfo(item)}>
            <Info size={16} aria-hidden="true" /> Ver qué hace {item.name.replace(/^M[TO] /, "")}
        </button>;

    return (
        <section className="page game-page">
            <header className="panel game-head">
                <div>
                    <h1>Tienda</h1>
                    <p className="muted">Pociones y balls siempre; cada día, un objeto especial.</p>
                </div>
                {bag && <span className="money-badge"><Coins size={18} aria-hidden="true" /> {bag.money}</span>}
            </header>
            {offer &&
                <article className="item-card shop-offer" aria-label="Oferta del día">
                    <p className="shop-offer__tag"><Sparkles size={16} aria-hidden="true" /> Oferta del día <small>· solo hoy, una por entrenador</small></p>
                    <div className="item-card__head">
                        <span className={"item-icon kind-" + offer.kind}><ItemIcon item={offer} /></span>
                        <div>
                            <strong>{offer.name}</strong>
                            <small className="muted">Tienes {bag?.items?.[offer.key] || 0}</small>
                        </div>
                        <span className="price"><Coins size={14} aria-hidden="true" /> {offer.price}</span>
                    </div>
                    <p className="item-card__desc">{offer.description}</p>
                    {moveButton(offer)}
                    <div className="item-card__buy">
                        {offer.offer.bought
                            ? <p className="shop-offer__done"><Check size={16} aria-hidden="true" /> Ya la has comprado. Mañana habrá otra.</p>
                            : <button className="btn-primary" onClick={() => handleBuy(offer)} disabled={!bag || bag.money < offer.price}>
                                <ShoppingCart size={16} aria-hidden="true" /> Comprar por {offer.price}
                            </button>}
                    </div>
                </article>}
            <div className="segmented full scroll shop-tabs" role="tablist" aria-label="Categorías de la tienda">
                {CATEGORIES.map((c) => (
                    <button key={c.key} type="button" role="tab" aria-selected={category === c.key}
                        className={category === c.key ? "active" : ""} onClick={() => setCategory(c.key)}>
                        {c.label} <small>{regular.filter((item) => categoryOf(item) === c.key).length}</small>
                    </button>
                ))}
            </div>
            {message && <p className={"toast shop-toast " + message.type} role="status">{message.text}</p>}
            <ul className="item-grid">
                {regular.filter((item) => categoryOf(item) === category).map((item) => {
                    const total = item.price * quantityOf(item.key);
                    const affordable = bag && bag.money >= total;
                    return (
                        <li key={item.key} className="item-card">
                            <div className="item-card__head">
                                <span className={"item-icon kind-" + item.kind}><ItemIcon item={item} /></span>
                                <div>
                                    <strong>{item.name}</strong>
                                    <small className="muted">Tienes {bag?.items?.[item.key] || 0}</small>
                                </div>
                                <span className="price"><Coins size={14} aria-hidden="true" /> {item.price}</span>
                            </div>
                            <p className="item-card__desc">{item.description}</p>
                            {moveButton(item)}
                            <div className="item-card__buy">
                                <div className="stepper">
                                    <button className="btn-ghost" onClick={() => setQuantity(item.key, quantityOf(item.key) - 1)} aria-label="Menos"><Minus size={16} /></button>
                                    <input type="number" min={1} max={99} value={quantityOf(item.key)}
                                        onChange={(e) => setQuantity(item.key, Number(e.target.value) || 1)} aria-label={`Cantidad de ${item.name}`} />
                                    <button className="btn-ghost" onClick={() => setQuantity(item.key, quantityOf(item.key) + 1)} aria-label="Más"><Plus size={16} /></button>
                                </div>
                                <button className="btn-primary" onClick={() => handleBuy(item)} disabled={!affordable}>
                                    <ShoppingCart size={16} aria-hidden="true" /> {total}
                                </button>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {moveInfo && <MoveInfoModal name={moveInfo.move} label={moveInfo.name.replace(/^M[TO] /, "")} onClose={() => setMoveInfo(null)} />}
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("bag")}>Mochila</button>
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Shop;

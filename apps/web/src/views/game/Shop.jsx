import { useContext, useEffect, useState } from "react";
import { Coins, Minus, Plus, ShoppingCart, Info } from "lucide-react";
import { getShop, buyItem, getBag } from "../../utils/api/game";
import loggedInContext from "../../context/loggedInContext";
import ItemIcon from "./ItemIcon";
import { MoveInfoModal } from "../../components/moves/MoveInfo";
import "./Game.css";

/** Pestañas de la tienda: así en móvil no hay que bajar por toda la lista. */
const CATEGORIES = [
    { key: "heal", label: "Curación", kinds: ["heal", "revive", "pp", "cure"] },
    { key: "ball", label: "Balls", kinds: ["ball"] },
    { key: "moves", label: "MT", kinds: ["tm", "hm", "reminder"] },
    { key: "held", label: "Para equipar", kinds: ["held"] },
    { key: "other", label: "Evolución y más", kinds: null },
];
const categoryOf = (item) => (CATEGORIES.find((c) => c.kinds?.includes(item.kind)) || CATEGORIES.at(-1)).key;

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
        const quantity = quantityOf(item.key);
        const data = await buyItem(item.key, quantity);
        if (data.error) {
            setMessage({ type: "error", text: data.error });
            return;
        }
        setBag(data);
        setMessage({ type: "ok", text: `Has comprado ${quantity} × ${item.name}.` });
        refreshUserData();
    };

    return (
        <section className="page game-page">
            <header className="panel game-head">
                <div>
                    <h1>Tienda</h1>
                    <p className="muted">Pociones, balls y objetos evolutivos.</p>
                </div>
                {bag && <span className="money-badge"><Coins size={18} aria-hidden="true" /> {bag.money}</span>}
            </header>
            <div className="segmented full scroll shop-tabs" role="tablist" aria-label="Categorías de la tienda">
                {CATEGORIES.map((c) => (
                    <button key={c.key} type="button" role="tab" aria-selected={category === c.key}
                        className={category === c.key ? "active" : ""} onClick={() => setCategory(c.key)}>
                        {c.label} <small>{catalog.filter((item) => categoryOf(item) === c.key).length}</small>
                    </button>
                ))}
            </div>
            {message && <p className={"toast shop-toast " + message.type} role="status">{message.text}</p>}
            <ul className="item-grid">
                {catalog.filter((item) => categoryOf(item) === category).map((item) => {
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
                            {item.move &&
                                <button type="button" className="btn-ghost item-card__move" onClick={() => setMoveInfo(item)}>
                                    <Info size={16} aria-hidden="true" /> Ver qué hace {item.name.replace(/^M[TO] /, "")}
                                </button>}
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

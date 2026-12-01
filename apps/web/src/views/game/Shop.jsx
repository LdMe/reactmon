import { useEffect, useState } from "react";
import { getShop, buyItem, getBag } from "../../utils/api/game";
import "./Game.css";

/** Tienda: comprar objetos con el dinero ganado en combate. */
const Shop = ({ onFinish }) => {
    const [catalog, setCatalog] = useState([]);
    const [bag, setBag] = useState(null);
    const [quantities, setQuantities] = useState({});
    const [message, setMessage] = useState("");

    useEffect(() => {
        getShop().then((data) => !data.error && setCatalog(data));
        getBag().then((data) => !data.error && setBag(data));
    }, []);

    const handleBuy = async (item) => {
        const quantity = Number(quantities[item.key] || 1);
        const data = await buyItem(item.key, quantity);
        if (data.error) {
            setMessage(data.error);
            return;
        }
        setBag(data);
        setMessage(`Has comprado ${quantity} × ${item.name}.`);
    };

    return (
        <section className="game-panel">
            <h1>Tienda</h1>
            {bag && <p className="money">Dinero: {bag.money} monedas</p>}
            <p className="game-message">{message}</p>
            <ul className="item-list">
                {catalog.map((item) => (
                    <li key={item.key}>
                        <div className="item-info">
                            <strong>{item.name}</strong> — {item.price} monedas
                            <small>{item.description} Tienes: {bag?.items?.[item.key] || 0}</small>
                        </div>
                        <input
                            type="number" min={1} max={99}
                            value={quantities[item.key] || 1}
                            onChange={(e) => setQuantities({ ...quantities, [item.key]: e.target.value })}
                        />
                        <button
                            onClick={() => handleBuy(item)}
                            disabled={!bag || bag.money < item.price * Number(quantities[item.key] || 1)}
                        >
                            Comprar
                        </button>
                    </li>
                ))}
            </ul>
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Shop;

import { useContext, useEffect, useState } from "react";
import PokemonContext from "../../context/pokemonContext";
import { getBag, getShop, applyItem } from "../../utils/api/game";
import { describeEvent } from "../../utils/battleEvents";
import "./Game.css";

/** Mochila: usar objetos fuera de combate (curar, piedras evolutivas...). */
const Bag = ({ onFinish }) => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const [bag, setBag] = useState(null);
    const [catalog, setCatalog] = useState({});
    const [selected, setSelected] = useState(null);
    const [message, setMessage] = useState("");

    useEffect(() => {
        getBag().then((data) => !data.error && setBag(data));
        getShop().then((data) => !data.error && setCatalog(Object.fromEntries(data.map((i) => [i.key, i]))));
    }, []);

    const handleUse = async (key, pokemon) => {
        const data = await applyItem(key, pokemon._id);
        if (data.error) {
            setMessage(data.error);
            return;
        }
        setBag(data.bag);
        setSelected(null);
        setMessage(describeEvent(data.event.type === "evolve" ? data.event : { ...data.event, pokemon: pokemon.name }));
        await getMisPokemons();
    };

    const owned = Object.entries(bag?.items || {}).filter(([, count]) => count > 0);
    /** Pokemon sobre los que tendría efecto (las piedras las valida el servidor). */
    const targetsFor = (item) => misPokemons.filter((p) => {
        if (item.kind === "heal") return p.hp > 0 && p.hp < p.maxHp;
        if (item.kind === "cure") return p.hp > 0 && p.status;
        if (item.kind === "revive") return p.hp === 0;
        return true;
    });
    return (
        <section className="game-panel">
            <h1>Mochila</h1>
            {bag && <p className="money">Dinero: {bag.money} monedas</p>}
            <p className="game-message">{message}</p>
            {owned.length === 0 && <p>La mochila está vacía. Puedes comprar objetos en la tienda.</p>}
            <ul className="item-list">
                {owned.map(([key, count]) => {
                    const item = catalog[key];
                    if (!item) return null;
                    const usable = item.kind !== "ball";
                    return (
                        <li key={key}>
                            <div className="item-info">
                                <strong>{item.name}</strong> × {count}
                                <small>{item.description}{!usable && " Se usan en combate."}</small>
                            </div>
                            {usable && <button onClick={() => setSelected(selected === key ? null : key)}>Usar</button>}
                            {selected === key &&
                                <div className="target-list">
                                    {targetsFor(item).length === 0 && <span>No tendría efecto en ningún pokemon.</span>}
                                    {targetsFor(item).map((pokemon) => (
                                        <button key={pokemon._id} onClick={() => handleUse(key, pokemon)}>
                                            {pokemon.name} ({pokemon.hp}/{pokemon.maxHp})
                                        </button>
                                    ))}
                                </div>
                            }
                        </li>
                    );
                })}
            </ul>
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("shop")}>Tienda</button>
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Bag;

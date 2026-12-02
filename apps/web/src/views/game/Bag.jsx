import { useContext, useEffect, useState } from "react";
import { Coins } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { getBag, getItems, applyItem, getPacks } from "../../utils/api/game";
import PackShelf from "../../components/packs/PackShelf";
import { describeEvent, cap } from "../../utils/battleEvents";
import ItemIcon from "./ItemIcon";
import StatGains from "../../components/pokemon/StatGains";
import "./Game.css";
import Sprite from "../../components/pokemon/Sprite";

/** "PP 40/75": los que quedan y los máximos sumando todos los movimientos. */
const ppSummary = (p) => {
    const moves = (p.activeMoves || []).filter((m) => m?.pp);
    const left = moves.reduce((sum, m) => sum + (p.movePp?.[m.name] ?? m.pp), 0);
    return `PP ${left}/${moves.reduce((sum, m) => sum + m.pp, 0)}`;
};

/** Mochila: usar objetos fuera de combate (curar, piedras evolutivas...). */
const Bag = ({ onFinish }) => {
    const { misPokemons, getMisPokemons, getMaxLevel } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    const [bag, setBag] = useState(null);
    const [catalog, setCatalog] = useState({});
    const [selected, setSelected] = useState(null);
    const [message, setMessage] = useState(null);
    const [gains, setGains] = useState(null); // subida de estadísticas tras un caramelo

    const [packs, setPacks] = useState([]);
    useEffect(() => {
        getPacks().then((data) => Array.isArray(data) && setPacks(data));
        getBag().then((data) => !data.error && setBag(data));
        getItems().then((data) => !data.error && setCatalog(Object.fromEntries(data.map((i) => [i.key, i]))));
    }, []);

    const handleUse = async (key, pokemon) => {
        const data = await applyItem(key, pokemon._id);
        if (data.error) {
            setMessage({ type: "error", text: data.error });
            return;
        }
        setBag(data.bag);
        setSelected(null);
        const event = data.event;
        const text = event.type === "level-item"
            ? event.events.map(describeEvent).filter(Boolean).join(" ") || `${cap(pokemon.name)} sube de nivel.`
            : describeEvent(event.type === "evolve" ? event : { ...event, pokemon: pokemon.name });
        setMessage({ type: "ok", text });
        // Caramelos: lo que han subido las estadísticas entre todos los niveles
        const ups = (event.events || []).filter((e) => e.type === "level-up" && e.stats?.length);
        setGains(ups.length ? {
            pokemon: ups.at(-1).pokemon, level: ups.at(-1).level,
            stats: ups.at(-1).stats.map((st) => ({ ...st, gain: ups.reduce((sum, u) => sum + (u.stats.find((x) => x.stat === st.stat)?.gain || 0), 0) })),
        } : null);
        await getMisPokemons();
        refreshUserData();
    };

    const owned = Object.entries(bag?.items || {}).filter(([key, count]) => count > 0 && catalog[key]);
    /** Pokemon sobre los que tendría efecto (las piedras las valida el servidor). */
    const targetsFor = (item) => misPokemons.filter((p) => {
        if (item.kind === "heal") return p.hp > 0 && (p.hp < p.maxHp || (item.cures && p.status));
        if (item.kind === "level") return p.level < getMaxLevel();
        if (item.kind === "pp") return (p.activeMoves || []).some((m) => (p.movePp?.[m.name] ?? m.pp) < m.pp);
        if (item.kind === "cure") return p.hp > 0 && p.status;
        if (item.kind === "revive") return p.hp === 0;
        return true;
    });

    return (
        <section className="page game-page">
            <header className="panel game-head">
                <div>
                    <h1>Mochila</h1>
                    <p className="muted">Usa objetos sobre los pokemon de tu equipo.</p>
                </div>
                {bag && <span className="money-badge"><Coins size={18} aria-hidden="true" /> {bag.money}</span>}
            </header>
            <PackShelf packs={packs} onChanged={async (next) => {
                setPacks(next);
                // Lo que traía: dinero y objetos a la mochila, el pokemon al equipo
                getBag().then((data) => !data.error && setBag(data));
                await getMisPokemons();
                refreshUserData();
            }} />
            {message && <p className={"toast " + message.type} role="status">{message.text}</p>}
            {gains && <StatGains {...gains} className="bag-gains" />}
            {bag && owned.length === 0 && packs.length === 0 && <p className="panel empty-state">La mochila está vacía. Puedes comprar objetos en la tienda.</p>}
            <ul className="item-grid">
                {owned.map(([key, count]) => {
                    const item = catalog[key];
                    const usable = item.kind !== "ball";
                    const targets = targetsFor(item);
                    return (
                        <li key={key} className={"item-card" + (selected === key ? " open" : "")}>
                            <div className="item-card__head">
                                <span className={"item-icon kind-" + item.kind}><ItemIcon item={item} /></span>
                                <div>
                                    <strong>{item.name}</strong>
                                    <small className="muted">{item.description}</small>
                                </div>
                                <span className="count">× {count}</span>
                            </div>
                            {usable
                                ? <button onClick={() => setSelected(selected === key ? null : key)}>{selected === key ? "Cancelar" : "Usar"}</button>
                                : <small className="muted">Se usan en combate, al capturar.</small>}
                            {selected === key &&
                                <div className="target-list">
                                    {targets.length === 0 && <span className="muted">No tendría efecto en ningún pokemon.</span>}
                                    {targets.map((pokemon) => (
                                        <button key={pokemon._id} className="target" onClick={() => handleUse(key, pokemon)}>
                                            <Sprite pokemon={pokemon} />
                                            <span>{pokemon.name}</span>
                                            <small>{item.kind === "pp" ? ppSummary(pokemon) : `${pokemon.hp}/${pokemon.maxHp}`}</small>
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

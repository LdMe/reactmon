import { useEffect, useState } from "react";
import { getItems } from "../../utils/api/game";
import ItemIcon from "../../views/game/ItemIcon";
import { cap } from "../../utils/battleEvents";
import BattlePanelHead from "./BattlePanelHead";

let catalogCache = null;

/**
 * Objetos en combate.
 * mode "balls": elegir con qué ball capturar. mode "items": pociones, cura total, revivir
 * (y sobre qué pokemon del equipo). Usar un objeto gasta el turno.
 */
const BattleBag = ({ mode, bag, team, disabled, onCapture, onUseItem, onClose }) => {
    const [catalog, setCatalog] = useState(catalogCache || {});
    const [item, setItem] = useState(null);

    useEffect(() => {
        if (catalogCache) return;
        getItems().then((data) => {
            if (data.error) return;
            catalogCache = Object.fromEntries(data.map((i) => [i.key, i]));
            setCatalog(catalogCache);
        });
    }, []);

    const kinds = mode === "balls" ? ["ball"] : ["heal", "cure", "revive", "pp"];
    const available = Object.entries(bag?.items || {})
        .filter(([key, count]) => count > 0 && kinds.includes(catalog[key]?.kind));

    const canUseOn = (pokemon) => {
        const kind = catalog[item]?.kind;
        if (kind === "revive") return pokemon.hp === 0;
        if (kind === "pp") return (pokemon.activeMoves || []).some((m) => (pokemon.movePp?.[m.name] ?? m.pp) < m.pp);
        if (kind === "cure") return pokemon.hp > 0 && pokemon.status;
        if (catalog[item]?.cures && pokemon.hp > 0 && pokemon.status) return true;
        return pokemon.hp > 0 && pokemon.hp < pokemon.maxHp;
    };

    if (Object.keys(catalog).length === 0) {
        return <section className="move-selector"><BattlePanelHead title="Cargando..." onBack={onClose} /></section>;
    }
    return (
        <section className="move-selector">
            <BattlePanelHead
                title={mode === "balls" ? "¿Con qué ball?" : item ? `¿A quién le das ${catalog[item].name}?` : "¿Qué objeto?"}
                hint={mode === "balls" ? null : "Gasta el turno."}
                onBack={item ? () => setItem(null) : onClose} />
            <div className="move-selector__list">
            {available.length === 0 &&
                <p className="move back">{mode === "balls" ? "No te quedan Poké Balls." : "No tienes objetos que usar."}</p>}
            {!item && available.map(([key, count]) => (
                <button key={key} className="move" disabled={disabled}
                    onClick={() => (mode === "balls" ? onCapture(key) : setItem(key))} title={catalog[key].description}>
                    <span className="move__item"><ItemIcon item={{ key, ...catalog[key] }} size={18} /><strong>{catalog[key].name}</strong></span>
                    <small>× {count} · {catalog[key].description}</small>
                </button>
            ))}
            {item && team.filter(canUseOn).map((pokemon) => (
                <button key={pokemon._id} className="move" disabled={disabled} onClick={() => onUseItem(item, pokemon._id)}>
                    <strong>{cap(pokemon.name)}</strong>
                    <small>{pokemon.hp}/{pokemon.maxHp} PS</small>
                </button>
            ))}
            {item && team.filter(canUseOn).length === 0 &&
                <p className="move back">{catalog[item].name} no tendría efecto en ningún pokemon.</p>}
            </div>
        </section>
    );
};

export default BattleBag;

import { useState,useContext } from "react";
import { ChevronDown } from "lucide-react";
import HealthBar from "../healthBar/HealthBar";
import Moves from "../moves/Moves";
import Types from "../types/Types";
import Stats from "../stats/Stats";
import pokemonContext from "../../context/pokemonContext";
import { STATUS_NAMES } from "../../utils/battleEvents";
import './Pokemon.scss';
import Sprite from "./Sprite";
import ItemIcon from "../../views/game/ItemIcon";
import useItemCatalog from "../../utils/useItemCatalog";
import { X } from "lucide-react";
const Pokemon = ({ data, onClick, isFront = true, showHp = true,isCombat=false, isSelected = false, isEnemy = false, showJustLevel = false, children, defaultClassName = "" ,fullInfo = false,showPokeball = false, markMaxLevel = true, onReorderMoves = null, collapsible = false, onRemoveItem = null}) => {
    const [loaded, setLoaded] = useState(false);
    // collapsible: en móvil los detalles (tipos, movimientos, estadísticas) se despliegan con un botón
    const [open, setOpen] = useState(false);
    const {capturedPokemons,getMaxLevel,} = useContext(pokemonContext);
    let className = "pokemon-card " + defaultClassName + (isSelected ? " selected" : "") + (isFront ? " " : " reverse") + (showHp ? " hp" : "no-hp") + (fullInfo ? " full-info" : "") + (isCombat ? " combat" : "") + (isEnemy ? " enemy" : "") + (collapsible ? " collapsible" : "") + (open ? " details-open" : "");
    /* if(!loaded){
        className += " hidden";
    } */
    const handleTypes = (types) => {

        if(types.length > 0){
            if(!types[0].name){
                return types.map((type) => {
                    return {name: type}
                })
            }
            return types
        }
    }
    const isCaptured = (pokemon) => {
        return capturedPokemons.includes(parseInt(pokemon.id));
    }
    const getPokeball = (pokemon) => {
        if (isCaptured(pokemon)) {
            return <img className={"pokeball-button small"} src="/pokeball.svg" alt="capturado" title='capturado' />
        }
        return <img className={"pokeball-button disabled small"} src="/pokeball.svg" alt="no capturado" title='no capturado' />
    }
    const atMax = markMaxLevel && !isEnemy && data.level >= getMaxLevel();
    const catalog = useItemCatalog();
    const heldName = data.heldItem ? catalog[data.heldItem]?.name || data.heldItem : null;
    const status = data.status && STATUS_NAMES[data.status];
    return (
        <article className={className + (loaded ? " loaded" : "")} onClick={onClick}>
            <div className="pokemon-card__sprite">
                <Sprite pokemon={data} back={!isFront} alt={`imagen de ${data.name}`} onLoad={() => setLoaded(true)} />
            </div>
            <div className="pokemon-card__body">
                <div className="pokemon-card__title">
                    <h3>{data.name}</h3>
                    {showPokeball && getPokeball(data)}
                    {status && <span className={"status-badge " + data.status} title={status.label}>{status.short}</span>}
                    {data.heldItem && <span className="held-item" title={`Lleva ${heldName}`}><ItemIcon item={{ key: data.heldItem }} size={14} /></span>}
                    {(showHp || showJustLevel) && data.level &&
                        <span className={"level-chip" + (atMax ? " max" : "")} title={atMax ? "En tu nivel máximo" : undefined}>Nv. {data.level}</span>}
                </div>
                {showHp &&
                    <div className="pokemon-card__vitals">
                        <HealthBar key={data._id} maxHp={data.maxHp} hp={data.hp} />
                        {!isEnemy && <span className="pokemon-card__hp">{data.hp}/{data.maxHp} PS</span>}
                        {!isEnemy && data.xpNext > 0 &&
                            <div key={data.level} className="xp-bar" title={`Experiencia: ${data.xp || 0} / ${data.xpNext}`}>
                                <div className="xp-bar__fill" style={{ width: `${Math.min(100, 100 * (data.xp || 0) / data.xpNext)}%` }} />
                            </div>
                        }
                    </div>
                }
                {fullInfo && collapsible &&
                    <button type="button" className="pokemon-card__toggle btn-ghost" aria-expanded={open}
                        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>
                        {open ? "Ocultar detalles" : "Ver detalles"} <ChevronDown size={16} aria-hidden="true" />
                    </button>
                }
            </div>
            {fullInfo &&
                <section className="pokemon-card__details">
                    {(data.abilityInfo || data.owner) &&
                        <dl className="pokemon-traits">
                            {data.abilityInfo &&
                                <div className={data.abilityInfo.active ? "" : "inactive"}>
                                    <dt>Habilidad</dt>
                                    <dd><strong>{data.abilityInfo.label}</strong><small>{data.abilityInfo.description}</small></dd>
                                </div>}
                            {data.owner &&
                                <div>
                                    <dt>Objeto</dt>
                                    <dd>
                                        {data.heldItem
                                            ? <span className="pokemon-traits__item"><ItemIcon item={{ key: data.heldItem }} size={16} /> <strong>{heldName}</strong>
                                                {onRemoveItem && <button type="button" className="btn-ghost" onClick={(e) => { e.stopPropagation(); onRemoveItem(); }} aria-label={`Quitar ${heldName}`}><X size={14} aria-hidden="true" /> Quitar</button>}
                                            </span>
                                            : <small>Ninguno. Equípale uno desde la mochila.</small>}
                                    </dd>
                                </div>}
                        </dl>}
                    {data.types?.length > 0 && <Types types={handleTypes(data.types)} />}
                    {data.activeMoves?.length > 0 && <Moves moves={data.activeMoves} onReorder={onReorderMoves} pp={data.owner ? (data.movePp || {}) : null} />}
                    {data.stats && <Stats stats={data.stats} level={data.level} maxHp={data.maxHp} />}
                </section>
            }
            {children}
        </article>
    )


}

export default Pokemon;
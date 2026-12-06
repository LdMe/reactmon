import ArenaSprite from "../combat/ArenaSprite";
import Type from "../types/Type";
import GradeBadge from "./GradeBadge";
import GenderIcon from "./GenderIcon";
import { cap, STATUS_NAMES } from "../../utils/battleEvents";
import { typeNames } from "../../utils/pokemonStats";
import "./Pokemon.scss";
import "./PokemonRow.css";

/**
 * Fila compacta de un pokemon (equipo y PC): sprite, nombre, nivel, tipos y vida.
 * Caben los seis del equipo en la pantalla del móvil. Toda la fila es un botón.
 * badge: algo a la derecha (posición, "Elegido"...); state: "selected" | "picked" | "dim" para resaltarla.
 */
const PokemonRow = ({ pokemon, onClick, badge = null, state = "", maxLevel = null, showHp = true, label }) => {
    const ratio = pokemon.maxHp ? pokemon.hp / pokemon.maxHp : 0;
    const tone = ratio > 0.5 ? "ok" : ratio > 0.2 ? "warn" : "low";
    const status = pokemon.status && STATUS_NAMES[pokemon.status];
    const atMax = maxLevel && pokemon.level >= maxLevel;
    return (
        <button type="button" className={"pokemon-row " + state + (pokemon.hp === 0 ? " fainted" : "")} onClick={onClick}
            aria-label={label || `${cap(pokemon.name)}, nivel ${pokemon.level}${showHp ? `, ${pokemon.hp} de ${pokemon.maxHp} PS` : ""}`}>
            {/* De pie y con su sombra, como en el combate */}
            <ArenaSprite pokemon={pokemon} alt="" boxClass="pokemon-row__sprite" loading="lazy" />
            <span className="pokemon-row__main">
                <span className="pokemon-row__title">
                    <strong>{cap(pokemon.name)}</strong>
                    <GenderIcon gender={pokemon.gender} />
                    {pokemon.shiny && <span className="pokemon-row__shiny" title="Shiny">★</span>}
                    {pokemon.favorite && <span className="pokemon-row__favorite" title="Favorito" aria-label="favorito">♥</span>}
                    <GradeBadge grade={pokemon.grade} />
                    {pokemon.listed && <span className="chip pokemon-row__listed" title="A la venta en el mercado">En venta</span>}
                    {status && <span className={"status-badge " + pokemon.status} title={status.label}>{status.short}</span>}
                </span>
                <span className="pokemon-row__types">
                    {typeNames(pokemon).map((t) => <Type key={t} type={t} />)}
                </span>
                {showHp &&
                    <span className={"pokemon-row__hp " + tone} aria-hidden="true">
                        <span style={{ width: `${ratio * 100}%` }} />
                    </span>}
            </span>
            <span className="pokemon-row__side">
                <span className={"level-chip" + (atMax ? " max" : "")}>Nv. {pokemon.level}</span>
                {showHp && <small>{pokemon.hp}/{pokemon.maxHp}</small>}
                {badge}
            </span>
        </button>
    );
};

export default PokemonRow;

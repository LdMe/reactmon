import { useContext, useEffect, useState } from "react";
import PokemonContext from "../context/pokemonContext";
import Sprite from "../components/pokemon/Sprite";
import { cap, STATUS_NAMES } from "../utils/battleEvents";
import "./MisPokemons.css";

const MAX_TEAM = 6;
const hpTone = (ratio) => (ratio > 0.5 ? "high" : ratio > 0.2 ? "mid" : "low");

/**
 * Equipo en un combate contra la máquina: una rejilla fija de 6 huecos en el orden del equipo, así cada
 * pokemon está siempre en el mismo sitio. El que lucha (el primero) sale marcado y no se puede elegir.
 * Tocar uno lo elige; tocarlo otra vez lo saca (onCombatSwap).
 * (El equipo y el PC fuera de combate están en views/team/TeamView.jsx.)
 */
const MisPokemons = ({ onCombatSwap, disabled = false, hint = null }) => {
    const { misPokemons, getMaxLevel } = useContext(PokemonContext);
    const [selected, setSelected] = useState(null);

    useEffect(() => {
        setSelected(null);
    }, [misPokemons]);

    const handleClick = (pokemon) => {
        if (disabled) return;
        if (selected !== pokemon._id) {
            setSelected(pokemon._id);
            return;
        }
        setSelected(null);
        onCombatSwap?.(pokemon);
    };

    const slots = Array.from({ length: MAX_TEAM }, (_, i) => misPokemons[i] || null);
    return (
        <div className="mis-pokemons">
            <section className="pokemons--title">
                <h2>Mis pokemons</h2>
                <p>{misPokemons.length} / {MAX_TEAM}</p>
                <p>Nivel máximo: {getMaxLevel()}</p>
                {hint && <p className="bench-hint">{hint}</p>}
            </section>
            <ul className="team-grid" aria-label="Tu equipo">
                {slots.map((pokemon, i) => {
                    if (!pokemon) return <li key={`empty-${i}`} className="team-slot empty" aria-hidden="true" />;
                    const active = i === 0;
                    const fainted = pokemon.hp <= 0;
                    const ratio = pokemon.maxHp ? Math.max(0, pokemon.hp) / pokemon.maxHp : 0;
                    const isSelected = selected === pokemon._id;
                    const status = STATUS_NAMES[pokemon.status];
                    return (
                        <li key={pokemon._id}>
                            <button
                                type="button"
                                className={"team-slot" + (active ? " active" : "") + (fainted ? " fainted" : "") + (isSelected ? " selected" : "")}
                                disabled={disabled || active || fainted}
                                onClick={() => handleClick(pokemon)}
                                aria-pressed={isSelected}
                                aria-label={`${cap(pokemon.name)}, nivel ${pokemon.level}, ${pokemon.hp} de ${pokemon.maxHp} PS${active ? ", en combate" : fainted ? ", debilitado" : ""}`}
                            >
                                <Sprite pokemon={pokemon} alt="" className="team-slot__sprite" />
                                <span className="team-slot__name">{cap(pokemon.name)}</span>
                                <span className="team-slot__level">Nv. {pokemon.level}
                                    {status && <span className={"team-slot__status " + pokemon.status} title={status.label}>{status.short}</span>}
                                </span>
                                <span className="team-slot__hp" aria-hidden="true">
                                    <span className={"team-slot__hp-fill " + hpTone(ratio)} style={{ width: `${ratio * 100}%` }} />
                                </span>
                                <span className="team-slot__hp-text">{Math.max(0, pokemon.hp)}/{pokemon.maxHp}</span>
                                {active && <span className="team-slot__tag">En combate</span>}
                                {fainted && !active && <span className="team-slot__tag">Debilitado</span>}
                                {isSelected && <span className="team-slot__tag go">Toca otra vez</span>}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};

export default MisPokemons;

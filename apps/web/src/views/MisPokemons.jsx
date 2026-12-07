import { useContext, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import PokemonContext from "../context/pokemonContext";
import ArenaSprite from "../components/combat/ArenaSprite";
import { cap, STATUS_NAMES } from "../utils/battleEvents";
import "./MisPokemons.css";

const MAX_TEAM = 6;
const hpTone = (ratio) => (ratio > 0.5 ? "high" : ratio > 0.2 ? "mid" : "low");

/**
 * Equipo en un combate contra la máquina: una rejilla fija de 6 huecos en el orden del equipo, así cada
 * pokemon está siempre en el mismo sitio. El que lucha (el primero) sale marcado y no se puede elegir.
 * Tocar uno lo elige y abajo sale «Sacar a X» (onCombatSwap). Compacto para caber en el panel del
 * combate sin desplazarse: `title` (o `hint`) y el botón Volver (onBack) van en la misma línea.
 * team / activeId: otro equipo (PvP); si no, el del contexto con el primero luchando.
 * (El equipo y el PC fuera de combate están en views/team/TeamView.jsx.)
 */
const MisPokemons = ({ onCombatSwap, disabled = false, hint = null, title = null, onBack = null, team = null, activeId = null }) => {
    const { misPokemons } = useContext(PokemonContext);
    const list = team || misPokemons;
    const active = activeId ?? list[0]?._id;
    const [selected, setSelected] = useState(null);

    useEffect(() => {
        setSelected(null);
    }, [list]);

    const handleClick = (pokemon) => {
        if (disabled) return;
        setSelected(selected === pokemon._id ? null : pokemon._id);
    };
    const chosen = list.find((p) => p._id === selected) || null;
    const go = () => {
        if (!chosen || disabled) return;
        setSelected(null);
        onCombatSwap?.(chosen);
    };

    const slots = Array.from({ length: MAX_TEAM }, (_, i) => list[i] || null);
    return (
        <div className="mis-pokemons">
            <header className="team-grid__head">
                <p>{title && <strong>{title} </strong>}{hint && <span className="muted">{hint}</span>}</p>
                {onBack && <button type="button" className="team-grid__back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Volver</button>}
            </header>
            <ul className="team-grid" aria-label="Tu equipo">
                {slots.map((pokemon, i) => {
                    if (!pokemon) return <li key={`empty-${i}`} className="team-slot empty" aria-hidden="true" />;
                    const isActive = pokemon._id === active;
                    const fainted = pokemon.hp <= 0;
                    const ratio = pokemon.maxHp ? Math.max(0, pokemon.hp) / pokemon.maxHp : 0;
                    const isSelected = selected === pokemon._id;
                    const status = STATUS_NAMES[pokemon.status];
                    return (
                        <li key={pokemon._id}>
                            <button
                                type="button"
                                className={"team-slot" + (isActive ? " active" : "") + (fainted ? " fainted" : "") + (isSelected ? " selected" : "")}
                                disabled={disabled || isActive || fainted}
                                onClick={() => handleClick(pokemon)}
                                aria-pressed={isSelected}
                                aria-label={`${cap(pokemon.name)}, nivel ${pokemon.level}, ${pokemon.hp} de ${pokemon.maxHp} PS${isActive ? ", en combate" : fainted ? ", debilitado" : ""}`}
                            >
                                <ArenaSprite pokemon={pokemon} alt="" boxClass="team-slot__sprite" />
                                <span className="team-slot__info">
                                    <span className="team-slot__name">{cap(pokemon.name)}</span>
                                    <span className="team-slot__level">Nv. {pokemon.level}
                                        {status && <span className={"team-slot__status " + pokemon.status} title={status.label}>{status.short}</span>}
                                    </span>
                                    <span className="team-slot__hp" aria-hidden="true" title={`${Math.max(0, pokemon.hp)}/${pokemon.maxHp} PS`}>
                                        <span className={"team-slot__hp-fill " + hpTone(ratio)} style={{ width: `${ratio * 100}%` }} />
                                    </span>
                                </span>
                                {isActive && <span className="team-slot__tag">En combate</span>}
                                {fainted && !isActive && <span className="team-slot__tag">Debilitado</span>}
                            </button>
                        </li>
                    );
                })}
            </ul>
            <div className="team-grid__bar">
                {chosen
                    ? <>
                        <span>Sacar a <strong>{cap(chosen.name)}</strong> <span className="muted">· {Math.max(0, chosen.hp)}/{chosen.maxHp} PS</span></span>
                        <button type="button" className="btn-primary" onClick={go} disabled={disabled}>Sacar</button>
                    </>
                    : <span className="muted">Toca el pokemon que quieres sacar.</span>}
            </div>
        </div>
    );
};

export default MisPokemons;

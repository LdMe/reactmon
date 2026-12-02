import { useState, useContext } from 'react'
import { HeartPulse, ArrowLeft, Check } from 'lucide-react';
import pokemonContext from '../../context/pokemonContext';
import './HealPokemons.css';

/** Centro Pokémon: cura la vida, los estados y los PP de todo el equipo. */
const HealPokemons = ({ onFinish }) => {
    const { misPokemons, healPokemons } = useContext(pokemonContext);
    const [phase, setPhase] = useState("idle"); // idle | healing | done

    const handleHeal = async () => {
        if (phase !== "idle") return;
        setPhase("healing");
        // La melodía dura unos segundos; la cura en el servidor va a la vez
        const sound = new Audio("/heal.mp3");
        const melody = new Promise((resolve) => {
            sound.onended = resolve;
            sound.onerror = resolve;
            sound.play().catch(resolve);
            setTimeout(resolve, 6000);
        });
        await Promise.all([healPokemons(), melody]);
        setPhase("done");
    };

    const needsHealing = misPokemons.some((p) => p.hp < p.maxHp || p.status);
    return (
        <section className="page heal-page">
            <div className="panel heal-card">
                <span className="heal-card__icon"><HeartPulse size={28} aria-hidden="true" /></span>
                <h1>Centro Pokémon</h1>
                <p className="muted">
                    {phase === "done"
                        ? "¡Tus pokemon están como nuevos! Esperamos volver a verte."
                        : "Deja aquí a tus pokemon: recuperarán toda su vida y sus PP, y se curarán de cualquier estado alterado."}
                </p>

                <ul className={"heal-tray " + phase}>
                    {misPokemons.map((pokemon) => {
                        const ratio = pokemon.maxHp ? pokemon.hp / pokemon.maxHp : 0;
                        const hp = phase === "done" ? pokemon.maxHp : pokemon.hp;
                        return (
                            <li key={pokemon._id}>
                                <img className="pokeball-heal" src="/pokeball.svg" alt="" />
                                <span className="heal-tray__name">{pokemon.name}</span>
                                <span className={"heal-tray__hp" + (phase !== "done" && ratio < 0.3 ? " low" : "")}>{hp}/{pokemon.maxHp} PS</span>
                            </li>
                        );
                    })}
                </ul>

                {phase === "done"
                    ? <button className="btn-primary" onClick={() => onFinish("map")}><Check size={20} aria-hidden="true" /> Volver al mapa</button>
                    : <button className="btn-primary" onClick={handleHeal} disabled={phase === "healing"}>
                        <HeartPulse size={20} aria-hidden="true" /> {phase === "healing" ? "Curando..." : needsHealing ? "Curar a mi equipo" : "Curar de todos modos"}
                    </button>
                }
            </div>
            {phase !== "healing" &&
                <section className="pokemon-buttons button-footer">
                    <button onClick={() => onFinish("map")}><ArrowLeft size={18} aria-hidden="true" /> Volver</button>
                </section>
            }
        </section>
    )
}

export default HealPokemons

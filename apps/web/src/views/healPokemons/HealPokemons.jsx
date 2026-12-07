import { useState, useContext } from 'react'
import { HeartPulse, ArrowLeft, Check } from 'lucide-react';
import pokemonContext from '../../context/pokemonContext';
import './HealPokemons.css';
import Sprite from '../../components/pokemon/Sprite';
import { cap, STATUS_NAMES } from '../../utils/battleEvents';
import { useToast } from '../../components/feedback/Feedback';

/** Centro Pokémon: cura la vida, los estados y los PP de todo el equipo. */
const HealPokemons = ({ onFinish }) => {
    const { misPokemons, healPokemons } = useContext(pokemonContext);
    const [phase, setPhase] = useState("idle"); // idle | healing | done
    const notify = useToast();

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
        const [healed] = await Promise.all([healPokemons(), melody]);
        if (!Array.isArray(healed)) {
            sound.pause();
            notify("error", "No se ha podido curar a tu equipo. Inténtalo otra vez.");
            setPhase("idle");
            return;
        }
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

                {/* Cada pokemon con su vida: al curar, las barras se llenan una detrás de otra */}
                <ul className={"heal-tray " + phase}>
                    {misPokemons.map((pokemon, i) => {
                        const healed = phase !== "idle";
                        const ratio = healed ? 1 : pokemon.maxHp ? Math.max(0, pokemon.hp) / pokemon.maxHp : 0;
                        const tone = ratio > 0.5 ? "ok" : ratio > 0.2 ? "warn" : "low";
                        const status = phase === "idle" ? STATUS_NAMES[pokemon.status] : null;
                        return (
                            <li key={pokemon._id} className={pokemon.hp <= 0 && !healed ? "fainted" : ""} style={{ "--i": i }}>
                                <span className="heal-tray__sprite">
                                    <img className="pokeball-heal" src="/pokeball.svg" alt="" />
                                    <Sprite pokemon={pokemon} alt="" />
                                </span>
                                <span className="heal-tray__name">{cap(pokemon.name)}</span>
                                <span className={"heal-tray__bar " + tone} aria-hidden="true"><span style={{ width: `${ratio * 100}%` }} /></span>
                                <span className="heal-tray__hp">
                                    {phase === "done" ? pokemon.maxHp : Math.max(0, pokemon.hp)}/{pokemon.maxHp} PS
                                    {status && <span className={"heal-tray__status " + pokemon.status}>{status.short}</span>}
                                </span>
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
            {phase === "idle" &&
                <section className="pokemon-buttons button-footer">
                    <button onClick={() => onFinish("map")}><ArrowLeft size={18} aria-hidden="true" /> Volver</button>
                </section>
            }
        </section>
    )
}

export default HealPokemons

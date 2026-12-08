import { useContext, useEffect, useRef, useState } from "react";
import { Fish, Map as MapIcon, AlertTriangle } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { castRod, reelIn } from "../../utils/api/fishing";
import BattleView from "../combat/BattleView";
import ItemIcon from "./ItemIcon";
import "./Game.css";

const RESULTS = {
    early: { title: "¡Demasiado pronto!", text: "Has tirado antes de que picara y el pez se ha asustado." },
    late: { title: "Se ha escapado...", text: "Ha picado, pero has tardado en tirar y se ha soltado." },
};

/**
 * Pescar en un sitio de pesca: lanzas, esperas a que pique (el corcho se hunde) y tiras justo entonces.
 * Antes o después, se escapa; a tiempo, sale un pokemon (combate salvaje) o, a veces, algo del fondo.
 */
const FishingView = ({ onFinish }) => {
    const { getMisPokemons } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    // idle | casting | waiting | bite | reeling | result | battle
    const [phase, setPhase] = useState("idle");
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const [round, setRound] = useState(0);
    const timers = useRef([]);

    const clearTimers = () => {
        timers.current.forEach(clearTimeout);
        timers.current = [];
    };
    useEffect(() => clearTimers, []);

    const pull = async () => {
        clearTimers();
        setPhase("reeling");
        const res = await reelIn();
        if (res?.error) {
            setError(res.error);
            return setPhase("idle");
        }
        if (res.result === "hooked") {
            setRound((r) => r + 1);
            return setPhase("battle");
        }
        setResult(res);
        setPhase("result");
        if (res.result === "item") refreshUserData();
    };

    const throwLine = async () => {
        setError(null);
        setResult(null);
        setPhase("casting");
        const res = await castRod();
        if (res?.error) {
            setError(res.error);
            return setPhase("idle");
        }
        setPhase("waiting");
        // Pica: el corcho se hunde. Si no tiras a tiempo, se escapa solo (un poco antes del límite del servidor)
        timers.current.push(setTimeout(() => {
            setPhase("bite");
            navigator.vibrate?.(150);
            timers.current.push(setTimeout(pull, Math.max(400, res.window - 500)));
        }, res.wait));
    };

    // Al acabar el combate (sin perder) se puede volver a pescar
    const again = async () => {
        await getMisPokemons();
        setPhase("idle");
    };
    if (phase === "battle") return <BattleView key={round} kind="fish" onFinish={onFinish} onContinue={again} />;

    const waiting = phase === "waiting" || phase === "bite";
    const info = result && (RESULTS[result.result] || {
        title: "¡Algo del fondo!", text: `Sacas ${result.quantity > 1 ? `${result.quantity} × ` : "una "}${result.name}. Va a la mochila.`,
    });

    return (
        <section className="page game-page fishing-page">
            <article className={"panel fishing-card " + phase}>
                <div className="fishing-water" aria-hidden="true">
                    {waiting && <span className={"fishing-bobber" + (phase === "bite" ? " bite" : "")} />}
                    {phase === "bite" && <span className="fishing-splash">¡!</span>}
                </div>
                {phase === "idle" && !result && <p>Lanza la caña y espera. Cuando el corcho se hunda, ¡tira!</p>}
                {phase === "waiting" && <p className="muted">Esperando a que pique... No tires antes de tiempo.</p>}
                {phase === "bite" && <p className="fishing-alert">¡Ha picado algo!</p>}
                {phase === "result" && info && (
                    <div className="fishing-result">
                        {result.result === "item" && <ItemIcon item={{ key: result.item, icon: result.item }} size={36} />}
                        <h2>{info.title}</h2>
                        <p>{info.text}</p>
                    </div>
                )}
                {error && <p className="trainer-card__warning"><AlertTriangle size={14} aria-hidden="true" /> {error}</p>}

                <div className="explore-card__actions">
                    {waiting
                        ? <button className={"btn-primary fishing-pull" + (phase === "bite" ? " ready" : "")} onClick={pull}><Fish size={20} aria-hidden="true" /> ¡Tirar!</button>
                        : <button className="btn-primary" disabled={phase === "casting" || phase === "reeling"} onClick={throwLine}>
                            <Fish size={20} aria-hidden="true" /> {result ? "Volver a lanzar" : "Lanzar la caña"}
                        </button>}
                    {!waiting && <button className="btn-ghost" onClick={() => onFinish("map")}><MapIcon size={18} aria-hidden="true" /> Volver al mapa</button>}
                </div>
            </article>
        </section>
    );
};

export default FishingView;

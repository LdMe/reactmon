import { useContext, useEffect, useState } from "react";
import { Compass, Footprints, Gift, HeartPulse, Coins, ArrowLeft } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { explore } from "../../utils/api/battle";
import BattleView from "../combat/BattleView";
import ItemIcon from "./ItemIcon";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import { typeLabel } from "../../components/types/Type";
import "./Game.css";

/** Texto e icono de cada evento de explorar (ver explore.js en la API). */
const describe = (e) => {
    switch (e.type) {
        case "find-item": return { icon: null, title: "¡Has encontrado algo!", text: `Entre la hierba había ${e.quantity > 1 ? `${e.quantity} × ` : "una "}${e.name}.` };
        case "find-money": return { icon: Coins, title: "¡Dinero en el suelo!", text: `Encuentras ${e.amount} monedas.` };
        case "gift": return { icon: Gift, title: e.giver, quote: e.text, text: `Te da ${e.quantity > 1 ? `${e.quantity} × ` : ""}${e.name}.` };
        case "healer": return e.healer
            ? { icon: HeartPulse, title: e.healer, quote: e.text, text: "Tu equipo recupera la vida, el estado y los PP." }
            : { icon: HeartPulse, title: "Un respiro", text: e.text };
        case "trail": return { icon: Footprints, title: "Un rastro", text: `Encuentras huellas de un pokemon poco común. En los próximos ${e.left} encuentros de esta zona saldrán pokemon más raros (y es más fácil que alguno sea shiny).` };
        default: return { icon: Compass, title: "Explorando", text: "" };
    }
};

/**
 * Explorar la zona: el servidor decide si sale un pokemon salvaje (combate normal) o pasa otra cosa.
 * "Seguir explorando" vuelve a tirar sin pasar por el mapa.
 */
const ExploreView = ({ onFinish }) => {
    const { getMisPokemons } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    const [step, setStep] = useState(0);
    const [result, setResult] = useState(null);

    // Seguir: el resultado anterior se borra en el mismo momento. Si no, durante un instante se veía
    // el combate anterior con la clave nueva, se montaba otro combate (que pedía uno nuevo al servidor)
    // y explorar fallaba con "No puedes hacer eso en mitad de un combate".
    const next = () => {
        setResult(null);
        setStep((s) => s + 1);
    };

    useEffect(() => {
        let cancelled = false;
        explore().then(async (data) => {
            if (cancelled) return;
            setResult(data);
            if (data.kind === "event") {
                await getMisPokemons();
                refreshUserData();
            }
        });
        return () => { cancelled = true; };
    }, [step]);

    if (!result) {
        return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Explorando" /></section>;
    }
    if (result.error) {
        return (
            <section className="loading-section">
                <p className="panel">{result.error}</p>
                <section className="pokemon-buttons button-footer">
                    <button onClick={() => onFinish("map")}>Volver al mapa</button>
                </section>
            </section>
        );
    }
    // Al acabar el combate (sin perder) se puede seguir explorando sin pasar por el mapa
    if (result.kind === "battle") return <BattleView key={step} kind="wild" onFinish={onFinish} onContinue={next} />;

    const event = result.event;
    const { icon: Icon, title, quote, text } = describe(event);
    return (
        <section className="page game-page explore-page">
            <article className={"panel explore-card " + event.type + (event.sprite ? " with-person" : "")}>
                {event.sprite
                    // Alguien que te encuentras: su sprite, lo que dice y, si te da algo, el objeto
                    ? <div className="explore-person">
                        <TrainerSprite sprite={event.sprite} size={120} className="explore-person__sprite" />
                        <div className="explore-person__bubble">
                            <h1>{title}</h1>
                            {quote && <p>«{quote}»</p>}
                        </div>
                    </div>
                    : <span className="explore-card__icon">
                        {event.item ? <ItemIcon item={{ key: event.item, icon: event.item }} size={40} /> : <Icon size={40} aria-hidden="true" />}
                    </span>}
                {!event.sprite && <h1>{title}</h1>}
                <p className={event.sprite ? "explore-person__result" : undefined}>
                    {event.sprite && event.item && <ItemIcon item={{ key: event.item, icon: event.item }} size={28} />}
                    {event.sprite && !event.item && <Icon size={20} aria-hidden="true" />}
                    {text}
                </p>
                {result.trail > 0 && event.type !== "trail" && <p className="muted small"><Footprints size={14} aria-hidden="true" /> Sigues un rastro: {result.trail} encuentro{result.trail === 1 ? "" : "s"} más.</p>}
                {result.lure && <p className="muted small">Cebo de tipo {typeLabel(result.lure.type)}: {result.lure.left} encuentro{result.lure.left === 1 ? "" : "s"} más.</p>}
            </article>
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}><ArrowLeft size={18} aria-hidden="true" /> Mapa</button>
                <button className="btn-primary" onClick={next}><Compass size={18} aria-hidden="true" /> Seguir explorando</button>
            </section>
        </section>
    );
};

export default ExploreView;

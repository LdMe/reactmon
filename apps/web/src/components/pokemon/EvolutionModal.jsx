import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ArenaSprite from "../combat/ArenaSprite";
import { cap } from "../../utils/battleEvents";
import "./EvolutionModal.css";

/** Duración de cada fase (ver EvolutionModal.css: las animaciones duran lo mismo). */
const TIMING = { start: 1300, morph: 3600 };
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Evolución a pantalla completa: el pokemon brilla, su silueta alterna con la de la evolución
 * cada vez más rápido y al final aparece la evolución. Tocar durante la animación la salta.
 * from / to: pokemon ({ name, id, sprites, shiny }) antes y después. onDone al pulsar "Continuar".
 */
const EvolutionModal = ({ from, to, onDone }) => {
    const [phase, setPhase] = useState(reducedMotion() ? "done" : "start");
    useEffect(() => {
        if (phase === "done") return undefined;
        const timer = setTimeout(() => setPhase(phase === "start" ? "morph" : "done"), TIMING[phase]);
        return () => clearTimeout(timer);
    }, [phase]);
    useEffect(() => {
        if (phase !== "done") return undefined;
        const onKey = (e) => (e.key === "Enter" || e.key === "Escape") && onDone();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [phase, onDone]);

    const fromName = cap(from?.name);
    const toName = cap(to?.name);
    const text = phase === "done"
        ? `¡Enhorabuena! Tu ${fromName} ha evolucionado en ${toName}.`
        : `¿Eh? ¡${fromName} está evolucionando!`;

    return createPortal(
        <div className={"evolution-modal phase-" + phase} role="dialog" aria-modal="true" aria-label="Evolución"
            onClick={() => phase !== "done" && setPhase("done")}>
            <div className="evolution-modal__stage">
                <span className="evolution-modal__glow" aria-hidden="true" />
                {phase !== "done" && <ArenaSprite pokemon={from} boxClass="evo-sprite from" alt={fromName} />}
                {phase !== "start" && <ArenaSprite pokemon={to} boxClass="evo-sprite to" alt={phase === "done" ? toName : ""} />}
                {phase === "done" && <span className="evolution-modal__sparkles" aria-hidden="true" />}
            </div>
            <p className="evolution-modal__text" aria-live="polite">{text}</p>
            {phase === "done"
                ? <button className="btn-primary" autoFocus onClick={onDone}>Continuar</button>
                : <small className="evolution-modal__hint">Toca para saltar</small>}
        </div>,
        document.body,
    );
};

export default EvolutionModal;

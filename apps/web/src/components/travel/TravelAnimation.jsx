import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowRight } from "lucide-react";
import "./TravelAnimation.css";

/** Duración del viaje (ver TravelAnimation.css: las animaciones duran lo mismo). */
const DURATION = 3600;
const REDUCED = 1400;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Un paisaje que se repite: dos copias seguidas, para desplazarlo sin cortes. */
const Strip = ({ className, children }) => (
    <div className={"travel-anim__strip " + className} aria-hidden="true">
        <svg viewBox="0 0 400 100" preserveAspectRatio="none">{children}</svg>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none">{children}</svg>
    </div>
);

const Mountains = () => (
    <Strip className="far">
        <path d="M0 100 L0 60 L40 25 L75 55 L110 15 L160 62 L200 30 L245 58 L290 20 L340 60 L370 40 L400 60 L400 100 Z" />
    </Strip>
);
const Hills = () => (
    <Strip className="near">
        <path d="M0 100 L0 70 Q50 40 100 68 T200 66 T300 70 T400 70 L400 100 Z" />
    </Strip>
);
const Islands = () => (
    <Strip className="far">
        <path d="M30 100 Q60 70 95 100 Z M170 100 Q205 55 250 82 Q270 70 290 100 Z M330 100 Q350 80 375 100 Z" />
    </Strip>
);
const Waves = ({ className }) => (
    <Strip className={"waves " + className}>
        <path d="M0 40 Q25 25 50 40 T100 40 T150 40 T200 40 T250 40 T300 40 T350 40 T400 40 L400 100 L0 100 Z" />
    </Strip>
);

const Ferry = () => (
    <svg className="travel-anim__vehicle ferry" viewBox="0 0 160 90" aria-hidden="true">
        <g className="smoke">
            <circle cx="104" cy="14" r="6" /><circle cx="114" cy="8" r="5" /><circle cx="124" cy="4" r="4" />
        </g>
        <rect x="96" y="22" width="12" height="22" rx="2" className="chimney" />
        <rect x="40" y="36" width="76" height="20" rx="3" className="cabin" />
        {[48, 62, 76, 90, 104].map((x) => <rect key={x} x={x} y="41" width="8" height="8" rx="2" className="window" />)}
        <path d="M8 56 L152 56 L136 80 L22 80 Z" className="hull" />
        <rect x="14" y="62" width="132" height="4" className="stripe" />
    </svg>
);

const Car = ({ x, front = false }) => (
    <g>
        {front
            ? <path d={`M${x} 30 L${x + 52} 30 Q${x + 66} 30 ${x + 68} 48 L${x + 68} 66 L${x} 66 Z`} className="body" />
            : <rect x={x} y="30" width="64" height="36" rx="4" className="body" />}
        {[0, 1, 2].map((i) => <rect key={i} x={x + 8 + i * 17} y="38" width="11" height="10" rx="2" className="window" />)}
        <rect x={x} y="54" width={front ? 68 : 64} height="4" className="stripe" />
        <circle cx={x + 14} cy="70" r="6" className="wheel" />
        <circle cx={x + (front ? 54 : 50)} cy="70" r="6" className="wheel" />
    </g>
);
const Train = () => (
    <svg className="travel-anim__vehicle train" viewBox="0 0 220 80" aria-hidden="true">
        <Car x={4} />
        <Car x={72} />
        <Car x={140} front />
    </svg>
);

/**
 * El viaje a pantalla completa: el tren cruza montañas o el ferry navega mientras el cielo pasa de los colores de
 * una región a los de la otra (y en Brumaria, niebla). Tocar lo salta. trip: { mode, from, to, fromName, toName }.
 */
const TravelAnimation = ({ trip, onDone }) => {
    const done = useRef(false);
    const finish = () => {
        if (done.current) return;
        done.current = true;
        onDone();
    };
    useEffect(() => {
        const timer = setTimeout(finish, reducedMotion() ? REDUCED : DURATION);
        const onKey = (e) => (e.key === "Enter" || e.key === "Escape" || e.key === " ") && finish();
        window.addEventListener("keydown", onKey);
        return () => { clearTimeout(timer); window.removeEventListener("keydown", onKey); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const ferry = trip.mode === "ferry";
    const foggy = trip.from === "brumaria" || trip.to === "brumaria";

    return createPortal(
        <div className={`travel-anim mode-${trip.mode} from-${trip.from} to-${trip.to}`} role="dialog" aria-modal="true"
            aria-label={`Viaje de ${trip.fromName} a ${trip.toName}`} onClick={finish}>
            <div className="travel-anim__sky from" aria-hidden="true" />
            <div className="travel-anim__sky to" aria-hidden="true" />
            <span className="travel-anim__sun" aria-hidden="true" />
            {ferry ? <Islands /> : <><Mountains /><Hills /></>}
            {ferry
                ? <div className="travel-anim__sea" aria-hidden="true"><Waves className="back" /><Ferry /><Waves className="front" /></div>
                : <div className="travel-anim__ground" aria-hidden="true"><Train /><span className="travel-anim__rails" /></div>}
            {foggy && <div className={"travel-anim__fog " + (trip.to === "brumaria" ? "in" : "out")} aria-hidden="true" />}
            <div className="travel-anim__caption" aria-live="polite">
                <strong>{trip.fromName} <ArrowRight size={20} aria-hidden="true" /> {trip.toName}</strong>
                <small>{ferry ? "En ferry" : "En tren"} · Toca para saltar</small>
            </div>
        </div>,
        document.body,
    );
};

export default TravelAnimation;

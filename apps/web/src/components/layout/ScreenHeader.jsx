import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Info, X } from "lucide-react";
import { SECTIONS, SCREENS } from "../../utils/screens";
import "./Shell.scss";

/** Pantallas cuya explicación ya se ha visto (abierta la primera vez; luego, plegada). */
const SEEN_KEY = "reactmon.infoSeen";
const seenInfo = () => {
    try {
        return JSON.parse(localStorage.getItem(SEEN_KEY)) || [];
    } catch {
        return [];
    }
};

/**
 * Cabecera de las pantallas con barra de pestañas, del color de su sección.
 * En Pokémon y Objetos: el nombre de la sección y sus pantallas en segmentos (son pantallas de primer nivel).
 * En el resto (gimnasio, Liga, clasificación...): volver a su pestaña del mapa y el título.
 * badges: { [pantalla]: número de cosas pendientes } para los segmentos.
 * Debajo, el hueco de la explicación de la pantalla (ScreenInfo): onInfoTarget recibe ese elemento y
 * hasInfo dice si la pantalla tiene explicación (entonces sale el botón ⓘ).
 */
const ScreenHeader = ({ state, onNavigate, onBack, badges = {}, hasInfo = false, title = null, onInfoTarget }) => {
    const [infoOpen, setInfoOpen] = useState(false);
    const decided = useRef(null);
    // Si los segmentos no caben (móviles muy estrechos), que se vea el de la pantalla abierta
    const activeSegment = useRef(null);
    useEffect(() => { activeSegment.current?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [state]); // pantalla para la que ya se ha decidido si sale abierta
    useEffect(() => { setInfoOpen(false); }, [state]);
    // Al llegar a una pantalla con explicación: abierta si es la primera vez (se decide una vez por visita)
    useEffect(() => {
        if (!hasInfo) {
            if (decided.current !== state) decided.current = null;
            return;
        }
        if (decided.current === state) return;
        decided.current = state;
        const seen = seenInfo();
        if (!seen.includes(state)) {
            setInfoOpen(true);
            localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, state]));
        } else {
            setInfoOpen(false);
        }
    }, [state, hasInfo]);

    const screen = SCREENS[state];
    if (!screen) return null;
    const section = SECTIONS[screen.section];

    const infoButton = hasInfo && (
        <button type="button" className={"screen-head__info" + (infoOpen ? " open" : "")} onClick={() => setInfoOpen((o) => !o)}
            aria-expanded={infoOpen} aria-controls="screen-info" aria-label={infoOpen ? "Ocultar la explicación" : "Cómo funciona"}
            title="Cómo funciona">
            <Info size={20} aria-hidden="true" />
        </button>
    );
    const infoPanel = (
        <div id="screen-info" className={`screen-info section-${screen.section}`} hidden={!hasInfo || !infoOpen}>
            <div className="screen-info__body" ref={onInfoTarget} />
            <button type="button" className="btn-ghost screen-info__close" onClick={() => setInfoOpen(false)} aria-label="Ocultar la explicación">
                <X size={18} aria-hidden="true" />
            </button>
        </div>
    );

    if (section.segments) {
        return (
            <>
                <header className={`screen-head section-${screen.section} with-segments`}>
                    <div className="screen-head__top">
                        <h1 className="screen-head__title">{section.label}</h1>
                        {infoButton}
                    </div>
                    <nav className="screen-head__segments" aria-label={section.label}>
                        {section.segments.map(([key, label, short]) => (
                            <button key={key} type="button" className={state === key ? "active" : ""} aria-current={state === key ? "page" : undefined}
                                aria-label={short ? label : undefined} ref={state === key ? activeSegment : undefined}
                                onClick={() => state !== key && onNavigate(key)}>
                                {short ? <><span className="seg-long">{label}</span><span className="seg-short" aria-hidden="true">{short}</span></> : label}
                                {/* Un punto (el número ya sale en la pestaña): con números no caben las cuatro en el móvil */}
                                {badges[key] > 0 && <span className="screen-head__dot" aria-label={`${badges[key]} pendientes`} />}
                            </button>
                        ))}
                    </nav>
                </header>
                {infoPanel}
            </>
        );
    }

    return (
        <>
            <header className={`screen-head section-${screen.section}`}>
                <button type="button" className="screen-head__back" onClick={onBack} aria-label={`Volver a ${section.label}`}>
                    <ArrowLeft size={22} aria-hidden="true" />
                </button>
                <div className="screen-head__text">
                    <small>{section.label}</small>
                    <h1 className="screen-head__title">{title || screen.title}</h1>
                </div>
                {infoButton}
            </header>
            {infoPanel}
        </>
    );
};

export default ScreenHeader;

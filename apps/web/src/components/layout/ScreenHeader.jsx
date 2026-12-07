import { ArrowLeft } from "lucide-react";
import { SECTIONS, SCREENS } from "../../utils/screens";
import "./Shell.scss";

/**
 * Cabecera de las pantallas con barra de pestañas, del color de su sección.
 * En Pokémon y Objetos: el nombre de la sección y sus pantallas en segmentos (son pantallas de primer nivel).
 * En el resto (gimnasio, Liga, clasificación...): volver a su pestaña del mapa y el título.
 * badges: { [pantalla]: número de cosas pendientes } para los segmentos.
 */
const ScreenHeader = ({ state, onNavigate, onBack, badges = {} }) => {
    const screen = SCREENS[state];
    if (!screen) return null;
    const section = SECTIONS[screen.section];

    if (section.segments) {
        return (
            <header className={`screen-head section-${screen.section} with-segments`}>
                <h1 className="screen-head__title">{section.label}</h1>
                <nav className="screen-head__segments" aria-label={section.label}>
                    {section.segments.map(([key, label]) => (
                        <button key={key} type="button" className={state === key ? "active" : ""} aria-current={state === key ? "page" : undefined}
                            onClick={() => state !== key && onNavigate(key)}>
                            {label}
                            {/* Un punto (el número ya sale en la pestaña): con números no caben las cuatro en el móvil */}
                            {badges[key] > 0 && <span className="screen-head__dot" aria-label={`${badges[key]} pendientes`} />}
                        </button>
                    ))}
                </nav>
            </header>
        );
    }

    return (
        <header className={`screen-head section-${screen.section}`}>
            <button type="button" className="screen-head__back" onClick={onBack} aria-label={`Volver a ${section.label}`}>
                <ArrowLeft size={22} aria-hidden="true" />
            </button>
            <div className="screen-head__text">
                <small>{section.label}</small>
                <h1 className="screen-head__title">{screen.title}</h1>
            </div>
        </header>
    );
};

export default ScreenHeader;

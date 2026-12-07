import { SECTIONS, SECTION_ORDER } from "../../utils/screens";
import "./Shell.scss";

/**
 * Barra de pestañas fija abajo (al alcance del pulgar), en todas las pantallas menos en los combates.
 * current: sección abierta; badges: { [sección]: número de cosas pendientes }.
 */
const TabBar = ({ current, onSelect, badges = {} }) => (
    <nav className="tab-bar" aria-label="Secciones">
        {SECTION_ORDER.map((key) => {
            const { label, icon: Icon } = SECTIONS[key];
            const active = current === key;
            return (
                <button key={key} type="button" className={`tab-bar__tab tab-${key}` + (active ? " active" : "")}
                    aria-current={active ? "page" : undefined} onClick={() => onSelect(key)}>
                    <span className="tab-bar__icon">
                        <Icon size={22} aria-hidden="true" />
                        {badges[key] > 0 && <span className="tab-badge" aria-label={`${badges[key]} pendientes`}>{badges[key]}</span>}
                    </span>
                    <span>{label}</span>
                </button>
            );
        })}
    </nav>
);

export default TabBar;

import EventsBanner from "./EventsBanner";
import MissionsPanel from "./MissionsPanel";
import "./Game.css";

/** Misiones del día y eventos activos (antes era una pestaña del mapa; ahora se abre desde Aventura). */
const MissionsView = ({ onFinish }) => (
    <section className="page game-page">
        <EventsBanner />
        <MissionsPanel />
    </section>
);

export default MissionsView;

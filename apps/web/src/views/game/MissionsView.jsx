import EventsBanner from "./EventsBanner";
import MissionsPanel from "./MissionsPanel";
import CommunityGoal from "../../components/social/CommunityGoal";
import "./Game.css";

/** Misiones del día, eventos activos y la meta de la comunidad de la semana (se abre desde Aventura). */
const MissionsView = ({ onFinish }) => (
    <section className="page game-page">
        <EventsBanner />
        <MissionsPanel />
        <CommunityGoal />
    </section>
);

export default MissionsView;

import { useContext, useEffect } from "react";
import { Award } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import "./Game.css";
import EmptyState from "../../components/feedback/EmptyState";
import { ScreenInfo } from "../../context/shellContext";

/** Medallas de los gimnasios ganados. */
const Badges = ({ onFinish }) => {
    const { user, refreshUserData } = useContext(loggedInContext);
    useEffect(() => {
        refreshUserData();
    }, [refreshUserData]);
    const badges = user?.badges || [];
    return (
        <section className="page game-page">
            <ScreenInfo><p>Gana el gimnasio de cada zona para conseguir su medalla.</p></ScreenInfo>
            <section className="panel">
                {badges.length > 0 && <h2>Tus medallas <span className="chip">{badges.length}</span></h2>}
                {badges.length === 0
                    ? <EmptyState bare icon={Award} title="Todavía no tienes medallas" action={{ label: "Ir al gimnasio", onClick: () => onFinish("gym") }}>Gana el gimnasio de tu zona para conseguir la primera.</EmptyState>
                    : <ul className="badges">
                        {badges.map((badge) => (
                            <li key={badge.gym || badge.name} className="badge-card">
                                <span className="badge-card__medal"><Award size={36} aria-hidden="true" /></span>
                                <strong>{badge.name}</strong>
                                <small className="muted">{badge.zone}</small>
                                {badge.date && <small className="muted">{new Date(badge.date).toLocaleDateString("es-ES")}</small>}
                            </li>
                        ))}
                    </ul>
                }
            </section>
        </section>
    );
};

export default Badges;

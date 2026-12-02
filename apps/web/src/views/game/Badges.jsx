import { useContext, useEffect } from "react";
import { Award } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import "./Game.css";

/** Medallas de los gimnasios ganados. */
const Badges = ({ onFinish }) => {
    const { user, refreshUserData } = useContext(loggedInContext);
    useEffect(() => {
        refreshUserData();
    }, []);
    const badges = user?.badges || [];
    return (
        <section className="page game-page">
            <header className="panel game-head">
                <div>
                    <h1>Medallas</h1>
                    <p className="muted">Gana el gimnasio de cada zona para conseguir su medalla.</p>
                </div>
                <span className="money-badge"><Award size={18} aria-hidden="true" /> {badges.length}</span>
            </header>
            <section className="panel">
                {badges.length === 0
                    ? <p className="empty-state">Todavía no tienes medallas. Gana el gimnasio de tu zona para conseguir la primera.</p>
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
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Badges;

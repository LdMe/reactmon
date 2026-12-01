import { useContext, useEffect } from "react";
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
        <section className="game-panel">
            <h1>Medallas</h1>
            {badges.length === 0 && <p>Todavía no tienes medallas. Gana el gimnasio de tu zona para conseguir la primera.</p>}
            <section className="badges">
                {badges.map((badge) => (
                    <article key={badge.gym || badge.name} className="badge-card" title={new Date(badge.date).toLocaleDateString()}>
                        <strong>{badge.name}</strong>
                        <small>{badge.zone}</small>
                    </article>
                ))}
            </section>
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Badges;

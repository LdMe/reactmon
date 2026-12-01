import { useContext, useEffect, useState } from "react";
import loggedInContext from "../../context/loggedInContext";
import { getLeaderboard } from "../../utils/api/game";
import "./Game.css";

/** Clasificación de jugadores: medallas, capturas y victorias en el estadio. */
const Leaderboard = ({ onFinish }) => {
    const { getUserName } = useContext(loggedInContext);
    const [rows, setRows] = useState(null);
    useEffect(() => {
        getLeaderboard().then((data) => setRows(data.error ? [] : data));
    }, []);
    const me = getUserName();
    return (
        <section className="game-panel">
            <h1>Clasificación</h1>
            {rows === null ? <p>Cargando...</p> :
                <table className="leaderboard">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Entrenador</th>
                            <th title="Medallas">Medallas</th>
                            <th title="Pokemon distintos capturados">Capturados</th>
                            <th title="Victorias en el estadio">PvP</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.username} className={row.username === me ? "me" : ""}>
                                <td>{row.position}</td>
                                <td>{row.username}{row.ironMan && " ⚔"}</td>
                                <td>{row.badges}</td>
                                <td>{row.captured}</td>
                                <td>{row.pvpWins}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            }
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Leaderboard;

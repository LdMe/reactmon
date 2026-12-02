import { useContext, useEffect, useState } from "react";
import { Trophy } from "lucide-react";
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
        <section className="page game-page">
            <header className="panel game-head">
                <div>
                    <h1>Clasificación</h1>
                    <p className="muted">Por medallas, después por pokemon capturados y victorias en el estadio.</p>
                </div>
                <Trophy size={32} className="game-head__icon" aria-hidden="true" />
            </header>
            <section className="panel leaderboard-panel">
                {rows === null
                    ? <div className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></div>
                    : <table className="leaderboard">
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Entrenador</th>
                                <th title="Medallas">Medallas</th>
                                <th title="Pokemon distintos capturados">Capturas</th>
                                <th title="Victorias en el estadio">PvP</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr key={row.username} className={row.username === me ? "me" : ""}>
                                    <td><span className={"position p" + row.position}>{row.position}</span></td>
                                    <td className="leaderboard__name">{row.username}{row.ironMan && <span className="chip" title="Modo Iron Man">Iron Man</span>}</td>
                                    <td>{row.badges}</td>
                                    <td>{row.captured}</td>
                                    <td>{row.pvpWins}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                }
            </section>
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Leaderboard;

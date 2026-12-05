import { useContext, useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getLeaderboard } from "../../utils/api/game";
import "./Game.css";
import TrainerSprite from "../../components/trainer/TrainerSprite";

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
                    <p className="muted">Por Ligas ganadas, medallas, pokemon capturados y victorias en el estadio. También el récord de la Torre.</p>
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
                                <th title="Ligas ganadas"><span className="th-long">Ligas</span><span className="th-short" aria-hidden="true">Liga</span></th>
                                <th title="Medallas"><span className="th-long">Medallas</span><span className="th-short" aria-hidden="true">Med.</span></th>
                                <th title="Pokemon distintos capturados"><span className="th-long">Capturas</span><span className="th-short" aria-hidden="true">Capt.</span></th>
                                <th title="Victorias en el estadio"><span className="th-long">PvP</span><span className="th-short" aria-hidden="true">PvP</span></th>
                                <th title="Mejor racha en la Torre de combate"><span className="th-long">Torre</span><span className="th-short" aria-hidden="true">Torre</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr key={row.username} className={row.username === me ? "me" : ""}>
                                    <td><span className={"position p" + row.position}>{row.position}</span></td>
                                    <td className="leaderboard__name">
                                        <TrainerSprite sprite={row.appearance} size={32} />
                                        <span>{row.username}{row.title && <small className="muted leaderboard__title">«{row.title}»</small>}</span>
                                        {row.ironMan && <span className="chip" title="Modo Iron Man">Iron Man</span>}
                                    </td>
                                    <td>{row.championships ? <strong>{row.championships}</strong> : 0}</td>
                                    <td>{row.badges}</td>
                                    <td>{row.captured}</td>
                                    <td>{row.pvpWins}</td>
                                    <td>{row.towerRecord}</td>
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

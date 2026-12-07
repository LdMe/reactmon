import { useContext, useEffect, useState } from "react";
import { Trophy, Crown } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getLeaderboard, getGuardians } from "../../utils/api/game";
import "./Game.css";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import Loading from "../../components/feedback/Loading";
import EmptyState from "../../components/feedback/EmptyState";
import { ScreenInfo } from "../../context/shellContext";

const TAB_KEY = "reactmon.leaderboardTab";

/** Nombre del entrenador con su aspecto, título y marcas. */
const TrainerCell = ({ row, children }) => (
    <td className="leaderboard__name">
        <TrainerSprite sprite={row.appearance} size={32} />
        <span>{row.username}{row.title && <small className="muted leaderboard__title">«{row.title}»</small>}{children}</span>
        {row.ironMan && <span className="chip" title="Modo Iron Man">Iron Man</span>}
    </td>
);

/** Guardianes del dominio de gimnasios: quién defiende más gimnasios, más retos y más tiempo. */
const GuardiansTable = ({ rows, me }) => (rows.length === 0
    ? <EmptyState bare icon={Crown} title="Todavía nadie defiende un gimnasio">Con la medalla de un gimnasio puedes dejar a tus pokemon defendiéndolo desde su pantalla, en «Dominio».</EmptyState>
    : <table className="leaderboard">
        <thead>
            <tr>
                <th>#</th>
                <th>Entrenador</th>
                <th title="Gimnasios que defiende ahora"><span className="th-long">Gimnasios</span><span className="th-short" aria-hidden="true">Gim.</span></th>
                <th title="Retos defendidos"><span className="th-long">Defensas</span><span className="th-short" aria-hidden="true">Def.</span></th>
                <th title="Gimnasios ganados a otro defensor"><span className="th-long">Conquistas</span><span className="th-short" aria-hidden="true">Conq.</span></th>
                <th title="Más días seguidos defendiendo un gimnasio"><span className="th-long">Récord (días)</span><span className="th-short" aria-hidden="true">Días</span></th>
            </tr>
        </thead>
        <tbody>
            {rows.map((row) => (
                <tr key={row.username} className={row.username === me ? "me" : ""}>
                    <td><span className={"position p" + row.position}>{row.position}</span></td>
                    <TrainerCell row={row}>
                        {row.gyms.length > 0 && <small className="muted leaderboard__title">{row.gyms.join(", ")}</small>}
                    </TrainerCell>
                    <td>{row.held ? <strong>{row.held}</strong> : 0}</td>
                    <td>{row.defenses}</td>
                    <td>{row.conquests}</td>
                    <td>{row.longest}</td>
                </tr>
            ))}
        </tbody>
    </table>);

/** Clasificación de jugadores (Ligas, medallas, capturas, estadio y Torre) y de guardianes de gimnasios. */
const Leaderboard = ({ onFinish }) => {
    const { getUserName } = useContext(loggedInContext);
    const [tab, setTabState] = useState(() => (sessionStorage.getItem(TAB_KEY) === "guardians" ? "guardians" : "general"));
    const setTab = (next) => {
        sessionStorage.setItem(TAB_KEY, next);
        setTabState(next);
    };
    const [rows, setRows] = useState(null);
    const [guardians, setGuardians] = useState(null);
    useEffect(() => {
        getLeaderboard().then((data) => setRows(data.error ? [] : data));
        getGuardians().then((data) => setGuardians(Array.isArray(data) ? data : []));
    }, []);
    const me = getUserName();
    const loading = <Loading inline />;
    return (
        <section className="page game-page">
            <ScreenInfo>
                <p>{tab === "general"
                    ? "Por Ligas ganadas, medallas, pokemon capturados y victorias en el estadio. También el récord de la Torre."
                    : "Por gimnasios que defienden ahora, retos defendidos y días seguidos defendiendo uno."}</p>
            </ScreenInfo>
            <div className="segmented full" role="tablist" aria-label="Clasificaciones">
                <button type="button" role="tab" aria-selected={tab === "general"} className={tab === "general" ? "active" : ""} onClick={() => setTab("general")}>
                    <Trophy size={16} aria-hidden="true" /> General
                </button>
                <button type="button" role="tab" aria-selected={tab === "guardians"} className={tab === "guardians" ? "active" : ""} onClick={() => setTab("guardians")}>
                    <Crown size={16} aria-hidden="true" /> Guardianes
                </button>
            </div>
            <section className="panel leaderboard-panel">
                {tab === "guardians"
                    ? guardians === null ? loading : <GuardiansTable rows={guardians} me={me} />
                    : rows === null
                    ? loading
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
                                    <TrainerCell row={row} />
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
        </section>
    );
};

export default Leaderboard;

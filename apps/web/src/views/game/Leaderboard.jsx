import { useContext, useEffect, useState } from "react";
import { Trophy, Crown, Award, PawPrint, Swords, Castle, Shield, ShieldCheck, Flag, CalendarDays } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getLeaderboard, getGuardians } from "../../utils/api/game";
import "./Game.css";
import "./Leaderboard.css";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import Loading from "../../components/feedback/Loading";
import EmptyState from "../../components/feedback/EmptyState";
import { ScreenInfo } from "../../context/shellContext";

const TAB_KEY = "reactmon.leaderboardTab";

/**
 * Qué se enseña de cada fila: el dato principal (grande, a la derecha) y los demás debajo, con icono y
 * la palabra entera (nada de abreviaturas que no caben en el móvil).
 */
const COLUMNS = {
    general: {
        main: { key: "championships", label: "Ligas", one: "Liga", icon: Trophy },
        rest: [
            { key: "badges", label: "medallas", one: "medalla", icon: Award },
            { key: "captured", label: "capturas", one: "captura", icon: PawPrint },
            { key: "pvpWins", label: "victorias PvP", one: "victoria PvP", icon: Swords },
            { key: "towerRecord", label: "en la Torre", one: "en la Torre", icon: Castle },
        ],
    },
    guardians: {
        main: { key: "held", label: "Gimnasios", one: "Gimnasio", icon: Shield },
        rest: [
            { key: "defenses", label: "defensas", one: "defensa", icon: ShieldCheck },
            { key: "conquests", label: "conquistas", one: "conquista", icon: Flag },
            { key: "longest", label: "días de récord", one: "día de récord", icon: CalendarDays },
        ],
    },
};

/** Un entrenador: puesto, aspecto, nombre y título, dato principal y el resto. */
const RankCard = ({ row, columns, me }) => {
    const { main, rest } = columns;
    const value = row[main.key] ?? 0;
    return (
        <li className={"rank-card" + (row.username === me ? " me" : "") + (row.position <= 3 ? " top" : "")}>
            <span className={"position p" + row.position}>{row.position}</span>
            <TrainerSprite sprite={row.appearance} size={40} className="rank-card__sprite" />
            <span className="rank-card__who">
                <strong>{row.username}{row.username === me && <span className="rank-card__you">Tú</span>}</strong>
                {row.title && <small className="muted">«{row.title}»</small>}
                {row.gyms?.length > 0 && <small className="muted">{row.gyms.join(", ")}</small>}
            </span>
            <span className={"rank-card__main" + (value ? "" : " zero")} title={main.label}>
                <strong>{value}</strong>
                <small>{value === 1 ? main.one : main.label}</small>
            </span>
            <ul className="rank-card__stats">
                {rest.map((c) => (
                    <li key={c.key}><c.icon size={14} aria-hidden="true" /> <strong>{row[c.key] ?? 0}</strong> {(row[c.key] ?? 0) === 1 ? c.one : c.label}</li>
                ))}
                {row.ironMan && <li className="chip">Iron Man</li>}
            </ul>
        </li>
    );
};

const RankList = ({ rows, columns, me }) => (
    <ol className="rank-list">
        {rows.map((row) => <RankCard key={row.username} row={row} columns={columns} me={me} />)}
    </ol>
);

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
            {tab === "guardians"
                ? guardians === null ? loading
                    : guardians.length === 0
                        ? <EmptyState icon={Crown} title="Todavía nadie defiende un gimnasio">Con la medalla de un gimnasio puedes dejar a tus pokemon defendiéndolo desde su pantalla, en «Dominio».</EmptyState>
                        : <RankList rows={guardians} columns={COLUMNS.guardians} me={me} />
                : rows === null ? loading
                    : rows.length === 0
                        ? <EmptyState icon={Trophy} title="Todavía no hay nadie en la clasificación" />
                        : <RankList rows={rows} columns={COLUMNS.general} me={me} />}
        </section>
    );
};

export default Leaderboard;

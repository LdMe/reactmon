import { useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, Coins, Gift, Target } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { claimMission, getMissions } from "../../utils/api/game";
import "./Game.css";

/** Misiones del día en el mapa: progreso y botón para cobrar. */
const MissionsPanel = () => {
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [message, setMessage] = useState(null);

    const load = useCallback(() => getMissions().then((res) => !res.error && setData(res)), []);
    useEffect(() => { load(); }, [load]);

    const claim = async (mission) => {
        const res = await claimMission(mission.id);
        if (res.error) {
            setMessage({ type: "error", text: res.error });
            return;
        }
        setData(res);
        setMessage({ type: "ok", text: `¡Recompensa cobrada: ${mission.reward.money} monedas${mission.rewardItems.length ? " y objetos" : ""}!` });
        refreshUserData();
    };

    if (!data) return null;
    const done = data.missions.filter((m) => m.claimed).length;
    return (
        <section className="panel missions">
            <header className="missions__head">
                <h2><Target size={20} aria-hidden="true" /> Misiones de hoy</h2>
                <span className="chip">{done}/{data.missions.length}</span>
            </header>
            {message && <p className={"toast " + message.type}>{message.text}</p>}
            <ul>
                {data.missions.map((m) => (
                    <li key={m.id} className={"mission" + (m.claimed ? " claimed" : m.done ? " done" : "")}>
                        <div className="mission__text">
                            <strong>{m.title}</strong>
                            <small>
                                <Coins size={13} aria-hidden="true" /> {m.reward.money}
                                {m.rewardItems.map((i) => <span key={i.key}> · {i.qty}× {i.name}</span>)}
                            </small>
                            <span className="mission__bar" aria-label={`${m.progress} de ${m.goal}`}>
                                <span style={{ width: `${(m.progress / m.goal) * 100}%` }} />
                            </span>
                        </div>
                        {m.claimed
                            ? <span className="mission__state"><CheckCircle2 size={20} aria-label="Cobrada" /></span>
                            : m.done
                                ? <button className="btn-accent" onClick={() => claim(m)}><Gift size={16} aria-hidden="true" /> Cobrar</button>
                                : <span className="mission__state muted">{m.progress}/{m.goal}</span>}
                    </li>
                ))}
            </ul>
        </section>
    );
};

export default MissionsPanel;

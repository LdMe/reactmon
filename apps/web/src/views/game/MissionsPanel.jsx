import { useCallback, useContext, useEffect, useState } from "react";
import { Coins, Gift, PartyPopper, RefreshCw, Target } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { claimMission, getMissions, rerollMission } from "../../utils/api/game";
import "./Game.css";

/**
 * Misiones del día en el mapa. Hay unas pocas a la vez: al cobrar una sale otra (hasta el máximo
 * del día) y las que no convencen se pueden cambiar por otras con los descartes del día.
 */
const MissionsPanel = () => {
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [message, setMessage] = useState(null);
    const [confirming, setConfirming] = useState(null); // id de la misión a descartar (segundo toque)
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => getMissions().then((res) => !res.error && setData(res)), []);
    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        if (!confirming) return undefined;
        const timer = setTimeout(() => setConfirming(null), 3500);
        return () => clearTimeout(timer);
    }, [confirming]);

    const act = async (request, okText) => {
        setBusy(true);
        const res = await request;
        setBusy(false);
        setConfirming(null);
        if (res.error) {
            setMessage({ type: "error", text: res.error });
            return false;
        }
        setData(res);
        setMessage(okText ? { type: "ok", text: okText } : null);
        return true;
    };
    const claim = async (mission) => {
        const text = `¡Cobrado: ${mission.reward.money} monedas${mission.rewardItems.length ? ` y ${mission.rewardItems.map((i) => `${i.qty}× ${i.name}`).join(", ")}` : ""}!`;
        if (await act(claimMission(mission.id), text)) refreshUserData();
    };
    const reroll = (mission) => {
        if (confirming !== mission.id) return setConfirming(mission.id);
        act(rerollMission(mission.id), null);
    };

    if (!data) return null;
    const finished = data.missions.length === 0;
    return (
        <section className="panel missions">
            <header className="missions__head">
                <h2><Target size={20} aria-hidden="true" /> Misiones de hoy</h2>
                <span className="chip" title={`${data.completed} completadas de ${data.dailyMax} posibles hoy`}>{data.completed}/{data.dailyMax}</span>
            </header>
            {!finished && (
                <p className="muted small missions__info">
                    Al cobrar una sale otra{data.remaining > 0 ? ` (quedan ${data.remaining} hoy)` : " (era la última de hoy)"}.
                    {" "}{data.rerollsLeft > 0
                        ? `Puedes cambiar ${data.rerollsLeft === 1 ? "1 misión" : `${data.rerollsLeft} misiones`} que no te convenga${data.rerollsLeft === 1 ? "" : "n"} por otra${data.rerollsLeft === 1 ? "" : "s"}.`
                        : "Ya no te quedan cambios hoy."}
                </p>
            )}
            {message && <p className={"toast " + message.type} role="status">{message.text}</p>}
            {finished
                ? <p className="missions__done"><PartyPopper size={20} aria-hidden="true" /> ¡Has completado todas las misiones de hoy! Mañana habrá más.</p>
                : <ul>
                    {data.missions.map((m) => (
                        <li key={m.id} className={"mission" + (m.done ? " done" : "")}>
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
                            {m.done
                                ? <button className="btn-accent" disabled={busy} onClick={() => claim(m)}><Gift size={16} aria-hidden="true" /> Cobrar</button>
                                : <div className="mission__side">
                                    <span className="mission__state muted">{m.progress}/{m.goal}</span>
                                    {data.rerollsLeft > 0 && (
                                        <button type="button" className={"mission__reroll btn-ghost" + (confirming === m.id ? " armed" : "")} disabled={busy}
                                            onClick={() => reroll(m)} title="Cambiar por otra misión"
                                            aria-label={confirming === m.id ? "Toca otra vez para cambiarla" : `Cambiar "${m.title}" por otra`}>
                                            <RefreshCw size={15} aria-hidden="true" />{confirming === m.id && <span>¿Cambiar?</span>}
                                        </button>
                                    )}
                                </div>}
                        </li>
                    ))}
                </ul>}
        </section>
    );
};

export default MissionsPanel;

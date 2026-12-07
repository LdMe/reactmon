import { useCallback, useContext, useEffect, useState } from "react";
import { Coins, Gift, PartyPopper, RefreshCw, Target } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { claimMission, getMissions, rerollMission, openPack } from "../../utils/api/game";
import PackArt from "../../components/packs/PackArt";
import PackOpener from "../../components/packs/PackOpener";
import "./Game.css";
import { Toast } from "../../components/feedback/Feedback";

/**
 * Misiones del día en el mapa. Hay unas pocas a la vez: al cobrar una sale otra (hasta el máximo
 * del día) y las que no convencen se pueden cambiar por otras con los descartes del día.
 */
/** onClaimable(n): cuántas misiones hay listas para cobrar (para el aviso de la pestaña). */
const MissionsPanel = ({ onClaimable = null }) => {
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [message, setMessage] = useState(null);
    const [confirming, setConfirming] = useState(null); // id de la misión a descartar (segundo toque)
    const [busy, setBusy] = useState(false);
    const [justWon, setJustWon] = useState(null); // sobre recién conseguido (para abrirlo ya)
    const [opening, setOpening] = useState(null);

    const load = useCallback(() => getMissions().then((res) => !res.error && setData(res)), []);
    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        if (data) onClaimable?.(data.missions.filter((m) => m.done).length);
    }, [data, onClaimable]);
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
        const text = mission.rewardPack
            ? null
            : `¡Cobrado: ${mission.reward.money} monedas${mission.rewardItems.length ? ` y ${mission.rewardItems.map((i) => `${i.qty}× ${i.name}`).join(", ")}` : ""}!`;
        if (await act(claimMission(mission.id), text)) {
            setJustWon(mission.rewardPack || null);
            refreshUserData();
        }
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
            <Toast message={message} onClose={() => setMessage(null)} />
            {justWon && (
                <div className="mission__won" role="status">
                    <PackArt pack={justWon} size="sm" />
                    <span><strong>¡Has conseguido un {justWon.name}!</strong><small className="muted">Lo tienes en la mochila.</small></span>
                    <button type="button" className="btn-accent" onClick={() => setOpening(justWon)}>Abrir ahora</button>
                </div>
            )}
            {opening && (
                <PackOpener pack={opening} open={() => openPack(opening.key)}
                    onClose={() => { setOpening(null); setJustWon(null); refreshUserData(); }} />
            )}
            {finished
                ? <p className="missions__done"><PartyPopper size={20} aria-hidden="true" /> ¡Has completado todas las misiones de hoy! Mañana habrá más.</p>
                : <ul>
                    {data.missions.map((m) => (
                        <li key={m.id} className={"mission" + (m.done ? " done" : "")}>
                            {m.rewardPack && <PackArt pack={m.rewardPack} size="xs" className="mission__pack" />}
                            <div className="mission__text">
                                <strong>{m.title}</strong>
                                <small>
                                    {m.rewardPack
                                        ? <>Premio: {m.rewardPack.name}</>
                                        : <><Coins size={13} aria-hidden="true" /> {m.reward.money}
                                            {m.rewardItems.map((i) => <span key={i.key}> · {i.qty}× {i.name}</span>)}</>}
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

import { useContext, useEffect, useState } from "react";
import { Users, Gift, Check, Coins } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getCommunity, claimCommunity } from "../../utils/api/social";
import ItemIcon from "../../views/game/ItemIcon";

const day = (key) => new Date(`${key}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });

/** Una semana de la meta: progreso entre todos, lo tuyo, quién más aporta y el premio si se puede recoger. */
const Week = ({ week, minShare, onClaim, busy, past = false }) => {
    const percent = Math.min(100, Math.round((week.progress / week.target) * 100));
    return (
        <div className={"community-week" + (week.reached ? " reached" : "")}>
            <strong>{past ? "La semana pasada: " : ""}{week.title}</strong>
            <div className="community-bar" role="progressbar" aria-valuemin={0} aria-valuemax={week.target} aria-valuenow={week.progress} aria-label="Progreso entre todos">
                <span style={{ width: `${percent}%` }} />
            </div>
            <small className="muted">
                {week.progress} de {week.target} entre {week.players} jugador{week.players === 1 ? "" : "es"}
                {!past && ` · hasta el ${day(week.ends)}`}
            </small>
            <p className="small">
                Tú: <strong>{week.mine}</strong>
                {week.mine < minShare && !week.claimed && ` (aporta al menos ${minShare} para llevarte el premio)`}
            </p>
            {week.top.length > 0 && (
                <ol className="community-top">
                    {week.top.map((t) => <li key={t.username}><span>{t.username}</span> <small className="muted">{t.amount}</small></li>)}
                </ol>
            )}
            {week.claimable && <button className="btn-primary" disabled={busy} onClick={() => onClaim(week.week)}><Gift size={18} aria-hidden="true" /> Recoger el premio</button>}
            {week.claimed && <p className="community-done"><Check size={16} aria-hidden="true" /> Premio recogido</p>}
        </div>
    );
};

/** Meta de la comunidad de la semana (ver community.js en la API): un reto para todos los jugadores a la vez. */
const CommunityGoal = () => {
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => { getCommunity().then((res) => !res?.error && setData(res)); }, []);

    const claim = async (week) => {
        setBusy(true);
        const res = await claimCommunity(week);
        setBusy(false);
        if (res?.error) return setError(res.error);
        setData(res);
        refreshUserData();
    };

    if (!data) return null;
    return (
        <section className="panel community-goal">
            <h2><Users size={18} aria-hidden="true" /> Meta de la comunidad</h2>
            <p className="muted small">Un reto para todos los jugadores a la vez. Si entre todos lo conseguís, quien haya aportado se lleva:</p>
            <ul className="happening-rewards">
                <li className="chip"><Coins size={14} aria-hidden="true" /> {data.reward.money}</li>
                {data.reward.items.map((it) => <li key={it.item} className="chip"><ItemIcon item={{ key: it.item, icon: it.item }} size={16} /> {it.quantity}</li>)}
            </ul>
            {data.previous && <Week week={data.previous} minShare={data.minShare} onClaim={claim} busy={busy} past />}
            <Week week={data.current} minShare={data.minShare} onClaim={claim} busy={busy} />
            {error && <p className="trainer-card__warning">{error}</p>}
        </section>
    );
};

export default CommunityGoal;

import { useContext, useEffect, useState } from "react";
import { Gift, Check, Lock } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { claimPokedexReward, getPokedexRewards } from "../../utils/api/game";
import "./Game.css";

/** Premios de la Pokédex: al registrar cierto número de especies. */
const PokedexRewards = () => {
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    useEffect(() => { getPokedexRewards().then((res) => !res.error && setData(res)); }, []);
    if (!data) return null;
    const claim = async (count) => {
        const res = await claimPokedexReward(count);
        if (res.error) return setError(res.error);
        setError(null);
        setData(res);
        refreshUserData();
    };
    const next = data.milestones.find((m) => !m.reached);
    return (
        <section className="panel dex-rewards">
            <header className="missions__head">
                <h2><Gift size={20} aria-hidden="true" /> Premios de la Pokédex</h2>
                <span className="chip">{data.captured}/{data.total}</span>
            </header>
            {next && <p className="muted small">Siguiente premio a las {next.count} especies registradas.</p>}
            {error && <p className="toast error">{error}</p>}
            <ul className="dex-rewards__list">
                {data.milestones.map((m) => (
                    <li key={m.count} className={m.claimed ? "claimed" : m.reached ? "ready" : "locked"}>
                        <strong>{m.count}</strong>
                        <small>{m.money} monedas · {m.itemList.map((i) => `${i.qty}× ${i.name}`).join(", ")}</small>
                        {m.claimed ? <Check size={18} aria-label="Cobrado" />
                            : m.reached ? <button className="btn-accent" onClick={() => claim(m.count)}>Cobrar</button>
                                : <Lock size={16} aria-label="Bloqueado" />}
                    </li>
                ))}
            </ul>
        </section>
    );
};

export default PokedexRewards;

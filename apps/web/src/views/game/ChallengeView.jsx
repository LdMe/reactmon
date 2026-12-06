import { useEffect, useState } from "react";
import { Crown, Castle, ChevronRight, Lock } from "lucide-react";
import BattleView from "../combat/BattleView";
import { getCurrentBattle } from "../../utils/api/battle";
import { getLeague } from "../../utils/api/game";
import GymDomain from "../../components/gym/GymDomain";
import "./Game.css";

/**
 * Liga Pokémon y Torre de combate: una pantalla de presentación y, al entrar, el combate.
 * Si hay un combate a medias de ese tipo, se retoma directamente.
 */
const ChallengeView = ({ kind, onFinish }) => {
    const [started, setStarted] = useState(false);
    const [info, setInfo] = useState(null);
    // Reto a quien defiende la Liga: { gymId, stake }
    const [challenge, setChallenge] = useState(null);

    useEffect(() => {
        getCurrentBattle().then((data) => {
            if (data?.battle?.kind === kind) setStarted(true);
            else if (kind === "league" && data?.battle?.kind === "domain" && data.battle.domain?.league) setChallenge({ gymId: data.battle.domain.gymId, stake: null });
        });
        getLeague().then((data) => !data.error && setInfo(data));
    }, [kind]);

    if (started) return <BattleView kind={kind} onFinish={onFinish} />;
    if (challenge) {
        return <BattleView kind="domain" gymId={challenge.gymId} stake={challenge.stake}
            onFinish={(next) => (next === "map" ? setChallenge(null) : onFinish(next))} />;
    }

    const league = kind === "league";
    const locked = league && info && !info.unlocked;
    return (
        <section className="page game-page">
            <article className={"panel challenge-card " + kind}>
                <span className="challenge-card__icon">{league ? <Crown size={34} aria-hidden="true" /> : <Castle size={34} aria-hidden="true" />}</span>
                <h1>{league ? info?.name || "Liga Pokémon" : "Torre de combate"}</h1>
                {league ? (
                    <>
                        <p className="muted">Lucharás contra el Alto Mando y el campeón seguidos, sin pasar por el Centro Pokémon.</p>
                        {info && !info.exists && <p className="toast error">Todavía no hay Liga: la tiene que crear un administrador.</p>}
                        {info?.exists && (
                            <div className="chip-row">
                                <span className="chip">{info.badges}/{info.required} medallas</span>
                                {info.trainers.map((name) => <span key={name} className="chip">{name}</span>)}
                                {info.championships > 0 && <span className="chip gold">Campeón ×{info.championships}</span>}
                            </div>
                        )}
                    </>
                ) : (
                    <>
                        <p className="muted">Entrenadores uno detrás de otro, cada vez más fuertes, sin curarte. ¿Hasta dónde llegas? Cada victoria da dinero.</p>
                        <p className="muted small">Perder en la Torre no cuenta para el modo Iron Man.</p>
                        <div className="chip-row">
                            <span className="chip gold">Tu récord: {info?.towerRecord ?? 0}</span>
                        </div>
                    </>
                )}
                <button className="btn-primary challenge-card__enter" disabled={locked || (league && info && !info.exists)} onClick={() => setStarted(true)}>
                    {locked ? <><Lock size={18} aria-hidden="true" /> Te faltan medallas</> : <>Entrar <ChevronRight size={20} aria-hidden="true" /></>}
                </button>
            </article>
            {league && info?.gymId && <GymDomain gymId={info.gymId} onChallenge={(stake) => setChallenge({ gymId: info.gymId, stake })} />}
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export const LeagueView = ({ onFinish }) => <ChallengeView kind="league" onFinish={onFinish} />;
export const TowerView = ({ onFinish }) => <ChallengeView kind="tower" onFinish={onFinish} />;

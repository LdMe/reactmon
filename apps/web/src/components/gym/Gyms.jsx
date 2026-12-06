import { useContext, useEffect, useState } from "react"
import loggedInContext from "../../context/loggedInContext";
import { Shield, Users, ChevronRight, Gift, Lock } from "lucide-react";
import { getGymByZone } from "../../utils/fetchPokemons"
import { getItems } from "../../utils/api/game";
import ItemIcon from "../../views/game/ItemIcon";
import { cap } from "../../utils/battleEvents";
import Type from "../types/Type";
import GymDomain from "./GymDomain";

import './Gym.css';

/** Gimnasio de la zona actual. */
const Gyms = ({ onSelect, onChallenge }) => {
    const [gym, setGym] = useState(undefined);
    const { user } = useContext(loggedInContext);
    const [catalog, setCatalog] = useState({});
    useEffect(() => {
        getGymByZone().then((data) => setGym(data && !data.error ? data : null));
        getItems().then((data) => Array.isArray(data) && setCatalog(Object.fromEntries(data.map((i) => [i.key, i]))));
    }, []);

    if (gym === undefined) {
        return <div className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></div>;
    }
    if (!gym) {
        return (
            <div className="panel gym-card">
                <h1>Gimnasio</h1>
                <p className="empty-state">Esta zona no tiene gimnasio. Prueba en otra zona.</p>
            </div>
        );
    }
    const hasBadge = user?.badges?.some((b) => String(b.gym) === String(gym._id));
    const rewards = gym.rewards || {};
    // Nivel máximo tras ganarlo (sin dato propio, el de Ajustes; el servidor manda)
    const newMax = rewards.levelBonus > 0 ? gym.maxLevel + rewards.levelBonus : null;
    const prizes = [
        ...(newMax && newMax > (user?.maxLevel || 0) ? [{ key: "level", label: `Nivel máximo ${newMax}` }] : []),
        ...(rewards.items || []).map((r) => ({ key: r.item, item: catalog[r.item], label: `${r.quantity > 1 ? `${r.quantity} × ` : ""}${catalog[r.item]?.name || r.item}` })),
        ...(rewards.pokemon?.species ? [{ key: "pokemon", label: `Un ${cap(rewards.pokemon.species)}` }] : []),
    ];
    return (
        <>
        <article className="panel gym-card">
            <span className="gym-card__icon"><Shield size={30} aria-hidden="true" /></span>
            <p className="muted gym-card__label">Gimnasio de la zona</p>
            <h1>{gym.name}</h1>
            {gym.leader && <p className="gym-card__leader">Líder: <strong>{gym.leader}</strong></p>}
            <div className="gym-card__facts">
                <span className="chip"><Users size={14} aria-hidden="true" /> {gym.trainers.length} entrenadores</span>
                <span className="chip">Nivel {gym.maxLevel}</span>
            </div>
            {gym.types?.length > 0 &&
                <div className="types">{gym.types.map((t) => <Type key={t.name} type={t} />)}</div>}
            {!hasBadge && prizes.length > 0 &&
                <div className="gym-card__prizes">
                    <p><Gift size={16} aria-hidden="true" /> Premios por ganar</p>
                    <ul>
                        {prizes.map((p) => (
                            <li key={p.key} className="chip">{p.item && <ItemIcon item={p.item} size={14} />}{p.label}</li>
                        ))}
                    </ul>
                </div>}
            {gym.blocked && <p className="gym-card__blocked"><Lock size={16} aria-hidden="true" /> {gym.blocked}</p>}
            {hasBadge
                ? <p className="muted">Ya tienes esta medalla: es una <strong>revancha</strong>. Los rivales suben hasta tu nivel máximo ({user.maxLevel}) y el premio es mayor.</p>
                : <p className="muted">Lucharás contra todos los entrenadores seguidos, sin pasar por el Centro Pokémon. Si ganas, consigues la medalla y subes tu nivel máximo.</p>}
            <button className="btn-primary gym-card__enter" onClick={() => onSelect(gym)} disabled={Boolean(gym.blocked)}>
                Entrar al gimnasio <ChevronRight size={20} aria-hidden="true" />
            </button>
        </article>
        {onChallenge && <GymDomain gymId={gym._id} onChallenge={(stake) => onChallenge(gym._id, stake)} />}
        </>
    )
}

export default Gyms

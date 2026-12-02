import { useContext, useEffect, useState } from "react"
import loggedInContext from "../../context/loggedInContext";
import { Shield, Users, ChevronRight } from "lucide-react";
import { getGymByZone } from "../../utils/fetchPokemons"
import Type from "../types/Type";

import './Gym.css';

/** Gimnasio de la zona actual. */
const Gyms = ({ onSelect }) => {
    const [gym, setGym] = useState(undefined);
    const { user } = useContext(loggedInContext);
    useEffect(() => {
        getGymByZone().then((data) => setGym(data && !data.error ? data : null));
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
    return (
        <article className="panel gym-card">
            <span className="gym-card__icon"><Shield size={30} aria-hidden="true" /></span>
            <p className="muted gym-card__label">Gimnasio de la zona</p>
            <h1>{gym.name}</h1>
            <div className="gym-card__facts">
                <span className="chip"><Users size={14} aria-hidden="true" /> {gym.trainers.length} entrenadores</span>
                <span className="chip">Nivel {gym.maxLevel}</span>
            </div>
            {gym.types?.length > 0 &&
                <div className="types">{gym.types.map((t) => <Type key={t.name} type={t} />)}</div>}
            {user?.badges?.some((b) => String(b.gym) === String(gym._id))
                ? <p className="muted">Ya tienes esta medalla: es una <strong>revancha</strong>. Los rivales suben hasta tu nivel máximo ({user.maxLevel}) y el premio es mayor.</p>
                : <p className="muted">Lucharás contra todos los entrenadores seguidos, sin pasar por el Centro Pokémon. Si ganas, consigues la medalla y subes tu nivel máximo.</p>}
            <button className="btn-primary gym-card__enter" onClick={() => onSelect(gym)}>
                Entrar al gimnasio <ChevronRight size={20} aria-hidden="true" />
            </button>
        </article>
    )
}

export default Gyms

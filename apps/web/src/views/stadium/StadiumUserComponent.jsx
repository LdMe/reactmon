import { Swords } from "lucide-react";
import { useEffect, useState } from "react";
import { getUserData } from "../../utils/fetchPokemons";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import PokeSlot from "../../components/pokemon/PokeSlot";

/**
 * Entrenador conectado en el estadio: aspecto, nombre y título, su equipo en huecos (tocar uno abre
 * su ficha con onShow(lista, índice)) y el botón de retar.
 */
const StadiumUserComponent = ({ username, onClick, onShow }) => {
    const [user, setUser] = useState(null);
    useEffect(() => {
        let alive = true;
        getUserData(username).then((data) => alive && data && !data.error && setUser(data));
        return () => { alive = false; };
    }, [username]);
    if (user === null) return null;
    const team = user.pokemons || [];
    return (
        <article className="user-card">
            <div className="user-card__row">
                <TrainerSprite sprite={user.appearance} size={44} />
                <span className="user-card__who">
                    <strong>{user.username}</strong>
                    {user.title && <small className="muted">«{user.title}»</small>}
                </span>
                <button className="btn-primary" onClick={onClick} aria-label={`Retar a ${user.username}`}>
                    <Swords size={18} aria-hidden="true" /> Retar
                </button>
            </div>
            {team.length > 0 &&
                <ul className="slot-strip" aria-label={`Equipo de ${user.username}`}>
                    {team.map((pokemon, i) => (
                        <li key={pokemon._id}><PokeSlot pokemon={pokemon} variant="team" showHp={false} onClick={() => onShow?.(team, i, user.username)} /></li>
                    ))}
                </ul>}
        </article>
    );
};

export default StadiumUserComponent;

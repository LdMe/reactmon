import { useEffect, useState } from "react";
import { ClipboardList, Plus, Check, MapPin } from "lucide-react";
import { getBoard, noteBoardPost } from "../../utils/api/social";
import Sprite from "../pokemon/Sprite";
import { cap } from "../../utils/battleEvents";

const ago = (date) => {
    const hours = Math.round((Date.now() - new Date(date).getTime()) / 3600000);
    if (hours < 1) return "hace un rato";
    if (hours < 24) return `hace ${hours} h`;
    const days = Math.round(hours / 24);
    return `hace ${days} día${days === 1 ? "" : "s"}`;
};

/**
 * Tablón del Centro Pokémon (ver board.js en la API): lo raro que han capturado otros jugadores estos días.
 * Cada aviso se puede apuntar como rumor en tu Diario. `onNoted(diario)`: tras apuntar uno.
 */
const RumorBoard = ({ onNoted }) => {
    const [posts, setPosts] = useState(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => { getBoard().then((res) => setPosts(res?.error ? [] : res)); }, []);

    const note = async (post) => {
        setBusy(true);
        setError(null);
        const res = await noteBoardPost(post.id);
        setBusy(false);
        if (res?.error) return setError(res.error);
        setPosts(res.board);
        onNoted?.(res);
    };

    if (!posts || posts.length === 0) return null;
    return (
        <section className="panel journal-rumors rumor-board">
            <h2><ClipboardList size={18} aria-hidden="true" /> Tablón del Centro Pokémon</h2>
            <p className="muted small">Lo raro que han capturado otros entrenadores estos días. Apúntalo y saldrá más en esa zona hasta que lo veas.</p>
            <ul>
                {posts.map((p) => (
                    <li key={p.id} className="rumor board-post">
                        <Sprite className="rumor__sprite" src={p.sprite} id={p.speciesId} alt="" loading="lazy" />
                        <div className="rumor__text">
                            <strong>{cap(p.species)}</strong>
                            <span className="rumor__place"><MapPin size={13} aria-hidden="true" /> {p.zone} · {p.regionName}</span>
                            <small className="muted">— {p.username}, {ago(p.date)}</small>
                        </div>
                        {p.noted
                            ? <span className="rumor__found"><Check size={14} aria-hidden="true" /> Apuntado</span>
                            : <button className="btn-ghost board-post__note" disabled={busy} onClick={() => note(p)}><Plus size={15} aria-hidden="true" /> Apuntar</button>}
                    </li>
                ))}
            </ul>
            {error && <p className="trainer-card__warning">{error}</p>}
        </section>
    );
};

export default RumorBoard;

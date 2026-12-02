import { useEffect, useState } from "react";
import { Swords } from "lucide-react";
import { getRival } from "../../utils/api/battle";
import Sprite from "../../components/pokemon/Sprite";
import { cap } from "../../utils/battleEvents";

const STARTER_IDS = { bulbasaur: 1, charmander: 4, squirtle: 7 };

/** Aviso en el mapa cuando el rival te espera en la zona actual. */
const RivalBanner = ({ zone, onFight }) => {
    const [rival, setRival] = useState(null);
    useEffect(() => {
        getRival().then((data) => setRival(data && !data.error ? data : null));
    }, [zone]);
    if (!rival?.pending) return null;
    return (
        <article className="panel rival-banner">
            <Sprite id={STARTER_IDS[rival.starter]} alt={cap(rival.starter)} />
            <div>
                <p className="rival-banner__who"><strong>{rival.name}</strong> <span className="chip">{rival.personality}</span></p>
                <p className="rival-banner__says">«{rival.pending.intro}»</p>
                <small className="muted">{rival.pending.size} pokemon · nivel {rival.pending.level} aprox.</small>
            </div>
            <button className="btn-primary" onClick={onFight}><Swords size={18} aria-hidden="true" /> Combatir</button>
        </article>
    );
};

export default RivalBanner;

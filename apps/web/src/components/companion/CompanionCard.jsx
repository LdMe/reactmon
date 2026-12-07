import { useEffect, useState } from "react";
import { Footprints, ChevronRight } from "lucide-react";
import { getCompanion } from "../../utils/api/pc";
import ArenaSprite from "../combat/ArenaSprite";
import BondHearts from "../pokemon/BondHearts";
import { cap } from "../../utils/battleEvents";
import "./CompanionCard.css";

/**
 * Tu compañero en el mapa: va contigo y comenta lo que pasa en la zona (un rumor, una leyenda, el sitio...).
 * Sin compañero, una invitación a elegirlo. `refresh`: cambia cuando hay que volver a preguntar (zona, equipo...).
 */
const CompanionCard = ({ refresh, onChoose }) => {
    const [data, setData] = useState(null);
    useEffect(() => {
        let cancelled = false;
        getCompanion().then((res) => !cancelled && !res?.error && setData(res)).catch(() => { });
        return () => { cancelled = true; };
    }, [refresh]);

    if (!data) return null;
    if (!data.pokemon) {
        return (
            <button type="button" className="panel companion-card empty" onClick={onChoose}>
                <Footprints size={22} aria-hidden="true" />
                <span><strong>Elige un compañero</strong><small className="muted">Uno de tu equipo que vaya contigo y te cuente lo que ve.</small></span>
                <ChevronRight size={18} aria-hidden="true" />
            </button>
        );
    }
    const p = data.pokemon;
    return (
        <button type="button" className="panel companion-card" onClick={onChoose} aria-label={`Tu compañero, ${cap(p.name)}: ${data.line}`}>
            <ArenaSprite pokemon={p} id={p.id} shiny={p.shiny} boxClass="companion-card__sprite" alt="" />
            <span className="companion-card__bubble">
                <span className="companion-card__who"><strong>{cap(p.name)}</strong><BondHearts bond={p.bond} size={12} /></span>
                <span>{data.line}</span>
            </span>
        </button>
    );
};

export default CompanionCard;

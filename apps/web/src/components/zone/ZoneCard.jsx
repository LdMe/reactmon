import { useContext } from "react"
import { Award, Lock, MapPin, Shield } from "lucide-react";
import pokemonContext from "../../context/pokemonContext"

const zoneImage = (zone) => zone.image || `/${zone.name.toLowerCase().replace(/\s/g, "-")}.png`;

/** Tarjeta de una zona: imagen, gimnasio, requisitos y si está bloqueada o es la actual. */
const ZoneCard = ({ zone, onClick }) => {
    const { zone: currentZone } = useContext(pokemonContext);
    const locked = Boolean(zone.lockedReason);
    const current = zone.name === currentZone;
    const { level = 0, badges = 0 } = zone.requirements || {};
    return (
        <button
            className={"zone-card" + (locked ? " locked" : "") + (current ? " current" : "")}
            onClick={() => onClick(zone)}
            aria-label={zone.name}
            title={zone.lockedReason || zone.description || undefined}
        >
            <img className="zone-card__image" src={zoneImage(zone)} alt="" loading="lazy" />
            <span className="zone-card__overlay">
                <strong>{zone.name}</strong>
                {zone.description && <span className="zone-card__description">{zone.description}</span>}
                <span className="zone-card__meta">
                    {zone.gym
                        ? <span className="chip"><Shield size={13} aria-hidden="true" /> {zone.gym.name}</span>
                        : <span className="chip">Sin gimnasio</span>}
                    {level > 0 && <span className="chip">Nivel {level}</span>}
                    {badges > 0 && <span className="chip"><Award size={13} aria-hidden="true" /> {badges}</span>}
                    {current && <span className="chip current-chip"><MapPin size={13} aria-hidden="true" /> Estás aquí</span>}
                    {locked && <span className="chip locked-chip"><Lock size={13} aria-hidden="true" /> Bloqueada</span>}
                </span>
            </span>
        </button>
    )
}

export default ZoneCard

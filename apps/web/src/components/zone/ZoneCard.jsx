import { useContext } from "react"
import { Lock, MapPin, Shield } from "lucide-react";
import pokemonContext from "../../context/pokemonContext"

const zoneImage = (zone) => `/${zone.name.toLowerCase().replace(/\s/g, "-")}.png`;

/** Tarjeta de una zona: imagen, nivel del gimnasio, bloqueada o actual. */
const ZoneCard = ({ zone, onClick }) => {
    const { getMaxLevel, zone: currentZone } = useContext(pokemonContext);
    const locked = Boolean(zone.gym && zone.gym.maxLevel > getMaxLevel());
    const current = zone.name === currentZone;
    return (
        <button
            className={"zone-card" + (locked ? " locked" : "") + (current ? " current" : "")}
            onClick={() => onClick(zone)}
            aria-label={zone.name}
        >
            <img className="zone-card__image" src={zoneImage(zone)} alt="" loading="lazy" />
            <span className="zone-card__overlay">
                <strong>{zone.name}</strong>
                <span className="zone-card__meta">
                    {zone.gym
                        ? <span className="chip"><Shield size={13} aria-hidden="true" /> Nivel {zone.gym.maxLevel}</span>
                        : <span className="chip">Sin gimnasio</span>}
                    {current && <span className="chip current-chip"><MapPin size={13} aria-hidden="true" /> Estás aquí</span>}
                    {locked && <span className="chip locked-chip"><Lock size={13} aria-hidden="true" /> Bloqueada</span>}
                </span>
            </span>
        </button>
    )
}

export default ZoneCard

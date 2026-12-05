import { useEffect, useState } from "react";
import { MapPin, Sun, Moon } from "lucide-react";
import { getSeenLocations } from "../../utils/api/game";

const TIME_ICON = { day: Sun, night: Moon };
const TIME_LABEL = { day: "de día", night: "de noche" };

/**
 * Zonas donde el jugador ha visto la especie en estado salvaje (solo esas: las demás no se desvelan).
 * Con el sol o la luna, cuándo lo vio; si ya no sale ahí (evento o cambio de la zona), se avisa.
 */
const SeenLocations = ({ id }) => {
    const [locations, setLocations] = useState(null);
    useEffect(() => {
        let cancelled = false;
        setLocations(null);
        getSeenLocations(id).then((res) => !cancelled && setLocations(Array.isArray(res) ? res : []));
        return () => { cancelled = true; };
    }, [id]);

    if (!locations) return null;
    return (
        <section className="seen-locations">
            <h3><MapPin size={16} aria-hidden="true" /> Dónde lo has visto</h3>
            {locations.length === 0
                ? <p className="muted small">Todavía no lo has visto en estado salvaje.</p>
                : <ul>
                    {locations.map((l) => (
                        <li key={l.zone} className={l.available ? "" : "gone"}>
                            <strong>{l.zone}</strong>
                            <span className="seen-locations__times">
                                {l.seen.map((t) => {
                                    const Icon = TIME_ICON[t];
                                    return Icon ? <Icon key={t} size={14} aria-label={`Visto ${TIME_LABEL[t]}`} /> : null;
                                })}
                            </span>
                            {!l.available
                                ? <small className="muted">Ya no sale aquí</small>
                                : l.times.length === 1 && <small className="muted">Solo {TIME_LABEL[l.times[0]]}</small>}
                        </li>
                    ))}
                </ul>}
        </section>
    );
};

export default SeenLocations;

import { useEffect, useState } from "react";
import { Sparkles, MapPin } from "lucide-react";
import { getLegends } from "../../utils/api/battle";

/**
 * Leyendas (post-juego): si una espera en esta zona, un aviso para acercarse;
 * si no, las pistas de dónde están las demás.
 */
const LegendBanner = ({ zone, onApproach }) => {
    const [data, setData] = useState(null);
    useEffect(() => {
        getLegends().then((d) => setData(d && !d.error ? d : null));
    }, [zone]);
    if (!data || (!data.here && data.clues.length === 0)) return null;
    return (
        <article className={"panel legend-banner" + (data.here ? " here" : "")}>
            <p className="legend-banner__title"><Sparkles size={16} aria-hidden="true" /> Leyendas <span>{data.caught}/{data.total}</span></p>
            {data.here
                ? <>
                    <p className="legend-banner__clue">{data.here.clue}</p>
                    <p className="legend-banner__hint">Notas una presencia muy cerca de aquí.</p>
                    <button className="btn-primary" onClick={onApproach}><Sparkles size={18} aria-hidden="true" /> Acercarse</button>
                </>
                : <ul className="legend-banner__clues">
                    {data.clues.map((c) => (
                        <li key={c.zone}><MapPin size={14} aria-hidden="true" /> <span><strong>{c.zone}</strong> {c.clue}</span></li>
                    ))}
                </ul>}
        </article>
    );
};

export default LegendBanner;

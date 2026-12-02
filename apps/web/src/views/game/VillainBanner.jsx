import { useEffect, useState } from "react";
import { Swords, Lock } from "lucide-react";
import { getVillain } from "../../utils/api/battle";

/** Aviso en el mapa cuando el Equipo Ocaso está en la zona: la historia, el progreso y el siguiente combate. */
const VillainBanner = ({ zone, onFight }) => {
    const [data, setData] = useState(null);
    useEffect(() => {
        getVillain().then((d) => setData(d && !d.error ? d : null));
    }, [zone]);
    const active = data?.active;
    if (!active) return null;
    return (
        <article className="panel villain-banner">
            <p className="villain-banner__team">{data.team}</p>
            <h2>{active.title}</h2>
            <p>{active.story}</p>
            <ol className="villain-banner__steps" aria-label={`Combate ${active.step} de ${active.steps}`}>
                {Array.from({ length: active.steps }, (_, i) => (
                    <li key={i} className={i < active.step - 1 ? "done" : i === active.step - 1 ? "current" : ""} />
                ))}
            </ol>
            <p className="villain-banner__next">
                Siguiente: <strong>{active.trainer}</strong> · {active.size} pokemon · nivel {active.level}
            </p>
            {active.blocksGym && <p className="villain-banner__lock"><Lock size={14} aria-hidden="true" /> El gimnasio de la zona sigue cerrado</p>}
            <button className="btn-primary" onClick={onFight}><Swords size={18} aria-hidden="true" /> Enfrentarse</button>
        </article>
    );
};

export default VillainBanner;

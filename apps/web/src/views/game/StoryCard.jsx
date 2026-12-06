import { useEffect, useState } from "react";
import { Sparkles, ChevronDown } from "lucide-react";
import { getVillain, getRival, getLegends } from "../../utils/api/battle";
import VillainBanner from "./VillainBanner";
import RivalBanner from "./RivalBanner";
import LegendBanner from "./LegendBanner";

/**
 * Aviso de la historia en la zona: solo uno, el más urgente (Equipo Ocaso > rival > leyenda aquí).
 * Las pistas de leyendas de otras zonas, plegadas en una línea.
 * onStory(info): avisa de lo que hay ({ villain, rival, legend }) para el resto de la pantalla
 * (p. ej. si Ocaso tiene cerrado el gimnasio).
 */
const StoryCard = ({ zone, onFight, onStory }) => {
    const [data, setData] = useState(null);
    const [cluesOpen, setCluesOpen] = useState(false);
    useEffect(() => {
        let cancelled = false;
        Promise.all([getVillain(), getRival(), getLegends()]).then(([villain, rival, legends]) => {
            if (cancelled) return;
            const next = {
                villain: villain && !villain.error ? villain : null,
                rival: rival && !rival.error ? rival : null,
                legends: legends && !legends.error ? legends : null,
            };
            setData(next);
            onStory?.(next);
        });
        return () => { cancelled = true; };
    }, [zone]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!data) return null;
    if (data.villain?.active) return <VillainBanner zone={zone} onFight={() => onFight("villain")} />;
    if (data.rival?.pending) return <RivalBanner zone={zone} onFight={() => onFight("rival")} />;
    if (data.legends?.here) return <LegendBanner zone={zone} onApproach={() => onFight("legendary")} />;
    if (data.legends?.clues?.length) {
        return cluesOpen
            ? <LegendBanner zone={zone} onApproach={() => onFight("legendary")} />
            : <button type="button" className="panel story-clues" onClick={() => setCluesOpen(true)}>
                <Sparkles size={16} aria-hidden="true" /> {data.legends.clues.length === 1 ? "Hay una pista de una leyenda" : `Hay ${data.legends.clues.length} pistas de leyendas`}
                <ChevronDown size={16} aria-hidden="true" />
            </button>;
    }
    return null;
};

export default StoryCard;

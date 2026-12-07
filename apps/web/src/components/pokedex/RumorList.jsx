import { Binoculars } from "lucide-react";
import RumorPlace from "../journal/RumorPlace";

/** Rumores sin comprobar de una especie (ficha de la Pokédex): dónde, cuándo y quién lo contó. */
const RumorList = ({ rumors }) => {
    if (!rumors?.length) return null;
    return (
        <section className="seen-locations rumor-list">
            <h3><Binoculars size={16} aria-hidden="true" /> Rumores</h3>
            <ul>
                {rumors.map((r) => (
                    <li key={r.id}>
                        <RumorPlace rumor={r} />
                        <q>{r.text}</q>
                        <small className="muted">— {r.from}</small>
                    </li>
                ))}
            </ul>
        </section>
    );
};

export default RumorList;

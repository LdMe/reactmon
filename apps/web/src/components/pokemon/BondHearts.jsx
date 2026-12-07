import { Heart } from "lucide-react";

/** Vínculo con su entrenador: cinco corazones (llenos según el tramo) y, si se pide, lo que significa. */
const BondHearts = ({ bond, size = 14, showLabel = false }) => {
    if (!bond) return null;
    return (
        <span className="bond-hearts" title={`${bond.label} (${bond.value}/255)`} aria-label={`Vínculo: ${bond.label}`}>
            <span className="bond-hearts__icons" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => <Heart key={i} size={size} className={i <= bond.hearts ? "on" : ""} fill={i <= bond.hearts ? "currentColor" : "none"} />)}
            </span>
            {showLabel && <small>{bond.label}</small>}
        </span>
    );
};

export default BondHearts;

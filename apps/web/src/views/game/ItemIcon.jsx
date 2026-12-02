import { useState } from "react";
import { FlaskConical, Sparkles, Star, Gem, Package, ArrowUpCircle, BatteryCharging } from "lucide-react";

const ICONS = { heal: FlaskConical, cure: Sparkles, revive: Star, evolve: Gem, level: ArrowUpCircle, pp: BatteryCharging };
const SPRITES = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items";

/** Imagen de un objeto de PokeAPI por nombre (los iconos que se pueden elegir en el panel). */
export const itemSprite = (icon) => `${SPRITES}/${icon}.png`;

/**
 * Icono de un objeto: su sprite de PokeAPI (`item.icon`, o la clave) y, si no hay o no carga,
 * un icono según su tipo. Admite `kind` suelto para los usos antiguos.
 */
const ItemIcon = ({ item, kind = item?.kind, size = 24 }) => {
    const icon = item?.icon || item?.key;
    const [failed, setFailed] = useState(false);
    if (icon && !failed) {
        return <img className="item-icon__sprite" src={itemSprite(icon)} alt="" width={size + 8} height={size + 8} onError={() => setFailed(true)} />;
    }
    if (kind === "ball") return <img className="item-icon__ball" src="/pokeball.svg" alt="" width={size} height={size} />;
    const Icon = ICONS[kind] || Package;
    return <Icon size={size} aria-hidden="true" />;
};

export default ItemIcon;

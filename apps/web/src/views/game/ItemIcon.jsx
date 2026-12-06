import { useEffect, useState } from "react";
import { POKEAPI_SPRITES, localSprite } from "../../utils/sprites";
import { FlaskConical, Sparkles, Star, Gem, Package, ArrowUpCircle, BatteryCharging } from "lucide-react";

const ICONS = { heal: FlaskConical, cure: Sparkles, revive: Star, evolve: Gem, level: ArrowUpCircle, pp: BatteryCharging };
/** Imagen de un objeto de PokeAPI por nombre, en GitHub (los iconos que se pueden elegir en el panel). */
export const remoteItemSprite = (icon) => `${POKEAPI_SPRITES}items/${icon}.png`;
/** La misma, en la copia local (ver utils/sprites.js). Para <img> sueltos: onError={remoteFallback(remoteItemSprite(icon))}. */
export const itemSprite = (icon) => localSprite(remoteItemSprite(icon));

/**
 * Icono de un objeto: su sprite de PokeAPI (`item.icon`, o la clave; primero la copia local, luego GitHub)
 * y, si no hay o no carga, un icono según su tipo. Admite `kind` suelto para los usos antiguos.
 */
const ItemIcon = ({ item, kind = item?.kind, size = 24 }) => {
    const icon = item?.icon || item?.key;
    // 0: copia local, 1: GitHub, 2: icono según el tipo
    const [step, setStep] = useState(0);
    useEffect(() => setStep(0), [icon]);
    if (icon && step < 2) {
        const src = step === 0 ? itemSprite(icon) : remoteItemSprite(icon);
        return <img key={src} className="item-icon__sprite" src={src} alt="" width={size + 8} height={size + 8} onError={() => setStep((s) => s + 1)} />;
    }
    if (kind === "ball") return <img className="item-icon__ball" src="/pokeball.svg" alt="" width={size} height={size} />;
    const Icon = ICONS[kind] || Package;
    return <Icon size={size} aria-hidden="true" />;
};

export default ItemIcon;

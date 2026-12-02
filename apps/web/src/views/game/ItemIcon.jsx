import { FlaskConical, Sparkles, Star, Gem, Package } from "lucide-react";

const ICONS = { heal: FlaskConical, cure: Sparkles, revive: Star, evolve: Gem };

/** Icono de un objeto según su tipo; las balls usan la imagen de la pokeball. */
const ItemIcon = ({ kind, size = 24 }) => {
    if (kind === "ball") return <img className="item-icon__ball" src="/pokeball.svg" alt="" width={size} height={size} />;
    const Icon = ICONS[kind] || Package;
    return <Icon size={size} aria-hidden="true" />;
};

export default ItemIcon;

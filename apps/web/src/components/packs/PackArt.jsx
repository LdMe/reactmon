import { itemSprite, remoteItemSprite } from "../../views/game/ItemIcon";
import { remoteFallback } from "../../utils/sprites";
import "./Packs.css";

const TIER_LABEL = { common: "Común", rare: "Raro", epic: "Épico" };

/** Dibujo de un sobre: su color, su icono y su nombre; el borde y el brillo según lo bueno que es. */
const PackArt = ({ pack, size = "md", children, className = "" }) => (
    <div className={`pack-art ${size} tier-${pack?.tier || "common"} ${className}`} style={{ "--pack": pack?.color || "#2a75bb" }}>
        <span className="pack-art__crimp top" aria-hidden="true" />
        <span className="pack-art__body">
            <img className="pack-art__icon" src={itemSprite(pack?.icon || "poke-ball")} onError={remoteFallback(remoteItemSprite(pack?.icon || "poke-ball"))} alt="" />
            {size !== "xs" && <strong className="pack-art__name">{pack?.name}</strong>}
            {size === "lg" && <small className="pack-art__tier">{TIER_LABEL[pack?.tier] || ""}</small>}
        </span>
        <span className="pack-art__crimp bottom" aria-hidden="true" />
        {children}
    </div>
);

export default PackArt;

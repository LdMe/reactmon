import { Coins, Sparkles } from "lucide-react";
import ItemIcon from "../../views/game/ItemIcon";
import ArenaSprite from "../combat/ArenaSprite";
import TrainerSprite from "../trainer/TrainerSprite";
import { cap } from "../../utils/battleEvents";

/** Cara de una carta del sobre: dinero, un objeto, un aspecto de entrenador o un pokemon. */
export const PackCardFace = ({ prize }) => {
    if (prize.kind === "money") {
        return (
            <>
                <Coins size={40} className="pack-card__coins" aria-hidden="true" />
                <strong>{prize.amount}</strong>
                <small>monedas</small>
            </>
        );
    }
    if (prize.kind === "appearance") {
        return (
            <>
                <TrainerSprite sprite={prize.key} size={64} className="pack-card__sprite" />
                <strong>{prize.name}</strong>
                <small>{prize.converted ? `Ya lo tenías: ${prize.converted} monedas` : "Aspecto nuevo · Armario"}</small>
            </>
        );
    }
    if (prize.kind === "item") {
        return (
            <>
                <span className={"item-icon kind-" + prize.itemKind}><ItemIcon item={{ key: prize.key, icon: prize.icon, kind: prize.itemKind }} size={30} /></span>
                <strong>{prize.name}</strong>
                <small>× {prize.qty}{prize.lost ? ` (${prize.lost} no caben)` : ""}</small>
            </>
        );
    }
    return (
        <>
            {prize.converted
                ? <Coins size={40} className="pack-card__coins" aria-hidden="true" />
                : <ArenaSprite src={prize.sprite || null} id={prize.id} shiny={prize.shiny} boxClass="pack-card__sprite" />}
            <strong>{cap(prize.name)}{prize.shiny && <Sparkles size={14} className="pack-card__shiny" aria-label="shiny" />}</strong>
            <small>
                {prize.converted
                    ? `Sin sitio: ${prize.converted} monedas`
                    : `Nv. ${prize.level} · ${prize.where === "pc" ? "al PC" : "al equipo"}`}
            </small>
        </>
    );
};

/** Carta: boca abajo hasta que se toca (o se destapan todas). */
const PackCard = ({ prize, revealed, onReveal, index }) => (
    <button type="button" className={`pack-card rarity-${prize.kind === "pokemon" ? (prize.shiny ? "shiny" : "pokemon") : prize.rarity || "common"}` + (revealed ? " revealed" : "")}
        style={{ "--i": index }} onClick={onReveal} disabled={revealed}
        aria-label={revealed ? undefined : "Carta boca abajo: toca para darle la vuelta"}>
        <span className="pack-card__inner">
            <span className="pack-card__back" aria-hidden="true"><img src="/pokeball.svg" alt="" /></span>
            <span className="pack-card__front">{revealed && <PackCardFace prize={prize} />}</span>
        </span>
    </button>
);

export default PackCard;

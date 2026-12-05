import { ChevronRight, Sparkles } from "lucide-react";
import { endsIn } from "../../utils/timeLeft";
import ItemIcon from "./ItemIcon";
import "./Game.css";

/**
 * Anuncio de los productos estrella de la tienda (oferta del día y eventos) en la pantalla principal.
 * `offers`: los que aún se pueden comprar; `fresh`: cuántos no ha visto todavía.
 */
const ShopBanner = ({ offers, fresh = 0, onOpen }) => {
    if (!offers?.length) return null;
    const [first, ...rest] = offers;
    const soonest = offers.reduce((min, item) => (item.offer.until < min ? item.offer.until : min), first.offer.until);
    const names = rest.length === 0 ? first.name : rest.length === 1 ? `${first.name} y ${rest[0].name}` : `${first.name} y ${rest.length} más`;
    return (
        <button type="button" className="shop-banner" onClick={onOpen}>
            <span className={"item-icon kind-" + first.kind}><ItemIcon item={first} /></span>
            <span className="shop-banner__text">
                <small><Sparkles size={13} aria-hidden="true" /> {offers.length === 1 ? "Producto estrella" : "Productos estrella"} en la tienda{fresh > 0 && <span className="shop-banner__new">Nuevo</span>}</small>
                <strong>{names}</strong>
                <small className="muted">Solo por tiempo limitado · {endsIn(soonest)}</small>
            </span>
            <ChevronRight size={20} aria-hidden="true" />
        </button>
    );
};

export default ShopBanner;

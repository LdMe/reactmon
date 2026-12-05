import { ChevronRight, Coins, X } from "lucide-react";
import { cap } from "../../utils/battleEvents";
import "./Game.css";

/**
 * Aviso en la pantalla principal: otros entrenadores han comprado pokemon que tenías a la venta.
 * Tocarlo abre el mercado; la X lo cierra. En los dos casos las ventas quedan vistas.
 */
const MarketSalesBanner = ({ sales, onOpen, onDismiss }) => {
    if (!sales?.length) return null;
    const total = sales.reduce((sum, s) => sum + (s.earned || 0), 0);
    const text = sales.length === 1
        ? `Has vendido a ${cap(sales[0].name)} por ${sales[0].earned} monedas`
        : `Has vendido ${sales.length} pokemon por ${total} monedas`;
    return (
        <div className="shop-banner market-banner">
            <button type="button" className="market-banner__open" onClick={onOpen}>
                <span className="item-icon"><Coins size={22} aria-hidden="true" /></span>
                <span className="shop-banner__text">
                    <small>Mercado</small>
                    <strong>{text}</strong>
                    <small className="muted">Ya está en tu cuenta (descontada la comisión)</small>
                </span>
                <ChevronRight size={20} aria-hidden="true" />
            </button>
            <button type="button" className="btn-ghost market-banner__close" onClick={onDismiss} aria-label="Cerrar aviso"><X size={18} aria-hidden="true" /></button>
        </div>
    );
};

export default MarketSalesBanner;

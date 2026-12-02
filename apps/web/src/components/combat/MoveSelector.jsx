import { useState } from "react";
import { Info } from "lucide-react";
import Type from "../types/Type";
import { MoveInfoModal } from "../moves/MoveInfo";
import "./MoveSelector.css";

/**
 * Los movimientos del pokemon activo con su tipo y PP; ⓘ abre la ficha (potencia, clase...).
 * Siempre en una rejilla de 2×2: con menos de cuatro, cada uno ocupa igualmente un cuarto.
 */
const MoveSelector = ({ moves, disabled, onSelect, onClose, choiceLock = null }) => {
    const [info, setInfo] = useState(null);
    const noPp = moves.every((m) => m.ppLeft <= 0);
    return (
        <section className="move-selector move-selector--moves">
            <div className="move-selector__list">
            {noPp ?
                <button className="move" disabled={disabled} onClick={() => onSelect(0)}>
                    <strong>Forcejeo</strong>
                    <small>No quedan PP</small>
                </button>
                :
                moves.map((move, index) => (
                    <div key={move.name} className="move-slot" data-type={move.type}>
                        <button
                            className="move"
                            data-type={move.type}
                            disabled={disabled || move.ppLeft <= 0 || Boolean(choiceLock && choiceLock !== move.name)}
                            title={choiceLock && choiceLock !== move.name ? "Su objeto elegido solo le deja usar el primer movimiento" : undefined}
                            onClick={() => onSelect(index)}
                        >
                            <strong>{move.label || move.name}</strong>
                            <Type type={move.type} />
                            <small>PP {move.ppLeft}/{move.pp}</small>
                        </button>
                        <button type="button" className="move-info btn-ghost" onClick={() => setInfo(move)} aria-label={`Qué hace ${move.label || move.name}`}>
                            <Info size={18} aria-hidden="true" />
                        </button>
                    </div>
                ))
            }
            </div>
            <button className="move back" onClick={onClose}>Volver</button>
            {info && <MoveInfoModal name={info.name} label={info.label} ppLeft={info.ppLeft} onClose={() => setInfo(null)} />}
        </section>
    );
};

export default MoveSelector;

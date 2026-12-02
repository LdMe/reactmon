import Type from "../types/Type";
import { damageClassLabel } from "../../utils/utils";
import "./MoveSelector.css";

/** Los cuatro movimientos del pokemon activo con su tipo y PP. */
const MoveSelector = ({ moves, disabled, onSelect, onClose }) => {
    const noPp = moves.every((m) => m.ppLeft <= 0);
    return (
        <section className="move-selector">
            {noPp ?
                <button className="move" disabled={disabled} onClick={() => onSelect(0)}>
                    <strong>Forcejeo</strong>
                    <small>No quedan PP</small>
                </button>
                :
                moves.map((move, index) => (
                    <button
                        key={move.name}
                        className="move"
                        data-type={move.type}
                        disabled={disabled || move.ppLeft <= 0}
                        onClick={() => onSelect(index)}
                        title={move.damageClass === "status" ? "Movimiento de estado"
                            : `${damageClassLabel(move.damageClass)}: usa ${move.damageClass === "special" ? "el ataque especial contra la defensa especial" : "el ataque contra la defensa"} · potencia ${move.power}`}
                    >
                        <strong>{move.label || move.name}</strong>
                        <Type type={{ name: move.type }} />
                        <small>
                            {move.damageClass === "status" ? "Estado" : `${damageClassLabel(move.damageClass)} · pot. ${move.power}`} · PP {move.ppLeft}/{move.pp}
                        </small>
                    </button>
                ))
            }
            <button className="move back" onClick={onClose}>Volver</button>
        </section>
    );
};

export default MoveSelector;

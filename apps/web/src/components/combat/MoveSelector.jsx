import Type from "../types/Type";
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
                        title={move.damageClass === "status" ? "Movimiento de estado" : `Potencia ${move.power}`}
                    >
                        <strong>{move.label || move.name}</strong>
                        <Type type={{ name: move.type }} />
                        <small>
                            {move.damageClass === "status" ? "estado" : `pot. ${move.power}`} · PP {move.ppLeft}/{move.pp}
                        </small>
                    </button>
                ))
            }
            <button className="move back" onClick={onClose}>Volver</button>
        </section>
    );
};

export default MoveSelector;

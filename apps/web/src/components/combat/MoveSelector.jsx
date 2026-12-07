import { useState } from "react";
import { Info } from "lucide-react";
import Type from "../types/Type";
import { MoveInfoModal } from "../moves/MoveInfo";
import "./MoveSelector.css";
import BattlePanelHead from "./BattlePanelHead";

/**
 * Los movimientos del pokemon activo con su tipo y PP; ⓘ abre la ficha (potencia, clase...).
 * Siempre en una rejilla de 2×2: con menos de cuatro, cada uno ocupa igualmente un cuarto. Todas las tarjetas
 * reservan dos líneas para el nombre, así miden lo mismo y el pie (tipo y PP) nunca se corta.
 */
/** Por qué no se puede elegir un movimiento (motivos que manda el servidor en `restrictions`). */
const RESTRICTION_TEXT = {
    disabled: "Está anulado",
    encore: "Otra vez: solo puede repetir su último movimiento",
    taunt: "Mofa: no puede usar movimientos de estado",
    torment: "Tormento: no puede repetir el mismo movimiento",
};

const MoveSelector = ({ moves, disabled, onSelect, onClose, choiceLock = null, restrictions = null }) => {
    const [info, setInfo] = useState(null);
    // Sin PP o sin ninguno que pueda elegir (Mofa, Anulación...): solo queda Forcejeo
    const noPp = moves.every((m) => m.ppLeft <= 0 || restrictions?.[m.name]);
    return (
        <section className="move-selector move-selector--moves">
            <BattlePanelHead title="¿Qué movimiento?" onBack={onClose} />
            <div className="move-selector__list">
            {noPp ?
                <button className="move" disabled={disabled} onClick={() => onSelect(0)}>
                    <strong className="move__name">Forcejeo</strong>
                    <small>{moves.every((m) => m.ppLeft <= 0) ? "No quedan PP" : "No puede usar ninguno"}</small>
                </button>
                :
                moves.map((move, index) => {
                    const restricted = restrictions?.[move.name];
                    const locked = Boolean(choiceLock && choiceLock !== move.name);
                    return (
                    <div key={move.name} className="move-slot" data-type={move.type}>
                        <button
                            className="move"
                            data-type={move.type}
                            disabled={disabled || move.ppLeft <= 0 || locked || Boolean(restricted)}
                            title={locked ? "Su objeto elegido solo le deja usar el primer movimiento" : restricted ? RESTRICTION_TEXT[restricted] : undefined}
                            onClick={() => onSelect(index)}
                        >
                            <strong className="move__name">{move.label || move.name}</strong>
                            {/* Tipo y PP en una fila al pie: con el nombre en dos líneas cabe igual */}
                            <span className="move__foot">
                                <Type type={move.type} />
                                <small>{restricted ? RESTRICTION_TEXT[restricted].split(":")[0] : `PP ${move.ppLeft}/${move.pp}`}</small>
                            </span>
                        </button>
                        <button type="button" className="move-info btn-ghost" onClick={() => setInfo(move)} aria-label={`Qué hace ${move.label || move.name}`}>
                            <Info size={18} aria-hidden="true" />
                        </button>
                    </div>
                    );
                })
            }
            </div>
            {info && <MoveInfoModal name={info.name} label={info.label} ppLeft={info.ppLeft} onClose={() => setInfo(null)} />}
        </section>
    );
};

export default MoveSelector;

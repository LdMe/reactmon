import { useEffect, useState } from "react"
import { ArrowDown, ArrowUp, Info } from "lucide-react"
import { damageClassLabel, getName } from "../../utils/utils"
import Type from "../types/Type"
import { MoveInfoModal } from "./MoveInfo"

/**
 * Movimientos de un pokemon; al tocar uno se abre su ficha.
 * Con `onReorder(nombres)` (pokemon propios) se pueden subir y bajar: el orden es el del combate.
 */
const Moves = ({ moves: initial, onReorder }) => {
    const [open, setOpen] = useState(null);
    const [moves, setMoves] = useState(initial);
    const [saving, setSaving] = useState(false);
    useEffect(() => setMoves(initial), [initial]);
    const shift = async (index, delta) => {
        const next = [...moves];
        [next[index], next[index + delta]] = [next[index + delta], next[index]];
        setMoves(next);
        setSaving(true);
        const ok = await onReorder(next.map((m) => m.name));
        setSaving(false);
        if (!ok) setMoves(initial);
    };
    const movesPad = [];
    for (let i = moves.length; i < 4; i++) {
        movesPad.push(
            <tr key={"pad" + i} className="moves-table__pad">
                <td colSpan={onReorder ? 5 : 4}>—</td>
            </tr>
        )
    }
    return (
        <>
            <table className="moves-table">
                <thead>
                    <tr>
                        <th>movimiento</th>
                        <th>clase</th>
                        <th><abbr title="Potencia">pot.</abbr></th>
                        <th>tipo</th>
                        {onReorder && <th><span className="sr-only">Orden</span></th>}
                    </tr>
                </thead>
                <tbody>
                    {moves.map((move, index) => (
                        <tr key={move.name}>
                            <td>
                                <button type="button" className="link-button move-link" onClick={(e) => { e.stopPropagation(); setOpen(move); }}
                                    title="Ver qué hace">
                                    {getName(move, "es")} <Info size={13} aria-hidden="true" />
                                </button>
                            </td>
                            <td>{damageClassLabel(move.damage_class)}</td>
                            <td>{move.power || "—"}</td>
                            <td><Type type={move.type} /></td>
                            {onReorder && (
                                <td className="moves-table__order">
                                    <span className="moves-table__arrows">
                                    <button type="button" className="btn-ghost" disabled={saving || index === 0}
                                        onClick={(e) => { e.stopPropagation(); shift(index, -1); }} aria-label={`Subir ${getName(move, "es")}`}><ArrowUp size={15} /></button>
                                    <button type="button" className="btn-ghost" disabled={saving || index === moves.length - 1}
                                        onClick={(e) => { e.stopPropagation(); shift(index, 1); }} aria-label={`Bajar ${getName(move, "es")}`}><ArrowDown size={15} /></button>
                                    </span>
                                </td>
                            )}
                        </tr>
                    ))}
                    {movesPad}
                </tbody>
            </table>
            {open && <MoveInfoModal name={open.name} label={getName(open, "es")} onClose={() => setOpen(null)} />}
        </>
    )
}

export default Moves

import { useState } from "react"
import { Info } from "lucide-react"
import { damageClassLabel, getName } from "../../utils/utils"
import Type from "../types/Type"
import { MoveInfoModal } from "./MoveInfo"

/** Movimientos de un pokemon; al tocar uno se abre su ficha. */
const Moves = ({ moves }) => {
    const [open, setOpen] = useState(null);
    const movesPad = [];
    for (let i = moves.length; i < 4; i++) {
        movesPad.push(
            <tr key={"pad" + i} className="moves-table__pad">
                <td colSpan={4}>—</td>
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
                        <th>potencia</th>
                        <th>tipo</th>
                    </tr>
                </thead>
                <tbody>
                    {moves.map((move) => (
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

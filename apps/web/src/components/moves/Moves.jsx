import { damageClassLabel, getName } from "../../utils/utils"
import Type from "../types/Type"

const Moves = ({ moves }) => {
    const movesPad = [];
    for (let i = moves.length; i < 4; i++) {
        movesPad.push(
            <tr key={"pad" + i}>
                <td></td>
                <td></td>
                <td></td>
                <td></td>
            </tr>
        )
    }
    return (
        <table >
            <thead>
                <tr>
                    <th>movimiento</th>
                    <th>clase</th>
                    <th>potencia</th>
                    <th>tipo</th>
                </tr>
            </thead>
            <tbody>
                {moves.map((move) => {
                    return (
                        <tr key={move.name}>
                            <td>{getName(move, "es")}</td>
                            <td>{damageClassLabel(move.damage_class)}</td>
                            <td>{move.power || "—"}</td>
                            <td><Type type={move.type} /></td>
                        </tr>
                    )
                }
                )}
                {
                    movesPad
                }
            </tbody>
        </table>
    )
}

export default Moves
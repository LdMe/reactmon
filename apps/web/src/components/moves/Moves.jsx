import { useEffect, useRef, useState } from "react"
import { GripVertical, Info } from "lucide-react"
import { damageClassLabel, getName } from "../../utils/utils"
import Type from "../types/Type"
import { MoveInfoModal } from "./MoveInfo"

/** Mueve el elemento `from` a la posición `to`. */
const moveItem = (list, from, to) => {
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
};

/**
 * Movimientos de un pokemon; al tocar uno se abre su ficha.
 * Con `onReorder(nombres)` (pokemon propios) se ordenan arrastrando el asa ⠿ (dedo o ratón) o, con el
 * asa enfocada, con las flechas del teclado. El orden es el del combate.
 * `pp`: PP que quedan por movimiento ({ nombre: PP }, los que faltan están llenos), para tus pokemon.
 */
const Moves = ({ moves: initial, onReorder, pp = null }) => {
    const [open, setOpen] = useState(null);
    const [moves, setMoves] = useState(initial);
    const [saving, setSaving] = useState(false);
    // Arrastre en curso: { from, over, startY, dy, rowHeight }
    const [drag, setDrag] = useState(null);
    const rows = useRef([]);
    const handles = useRef([]);
    useEffect(() => setMoves(initial), [initial]);

    const commit = async (next, focusIndex = null) => {
        setMoves(next);
        if (focusIndex !== null) requestAnimationFrame(() => handles.current[focusIndex]?.focus());
        setSaving(true);
        const ok = await onReorder(next.map((m) => m.name));
        setSaving(false);
        if (!ok) setMoves(initial);
    };

    const startDrag = (e, index) => {
        if (saving || e.button > 0) return;
        e.preventDefault();
        e.stopPropagation();
        // Así los movimientos siguen llegando al asa aunque el dedo salga de ella
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura también funciona */ }
        const rowHeight = rows.current[index]?.getBoundingClientRect().height || 36;
        setDrag({ from: index, over: index, startY: e.clientY, dy: 0, rowHeight });
    };
    const moveDrag = (e) => {
        if (!drag) return;
        const dy = e.clientY - drag.startY;
        const over = Math.max(0, Math.min(moves.length - 1, drag.from + Math.round(dy / drag.rowHeight)));
        setDrag({ ...drag, dy, over });
    };
    const endDrag = (e) => {
        if (!drag) return;
        e.stopPropagation();
        const { from, over } = drag;
        setDrag(null);
        if (over !== from) commit(moveItem(moves, from, over));
    };
    const onHandleKey = (e, index) => {
        const delta = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
        if (!delta || saving) return;
        e.preventDefault();
        const to = index + delta;
        if (to < 0 || to >= moves.length) return;
        commit(moveItem(moves, index, to), to);
    };

    /** Desplazamiento de cada fila mientras se arrastra: la arrastrada sigue al dedo, las demás le hacen hueco. */
    const offsetOf = (index) => {
        if (!drag) return 0;
        const { from, over, dy, rowHeight } = drag;
        if (index === from) return dy;
        if (from < over && index > from && index <= over) return -rowHeight;
        if (from > over && index < from && index >= over) return rowHeight;
        return 0;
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
            <table className={"moves-table" + (drag ? " dragging" : "")}>
                <thead>
                    <tr>
                        {onReorder && <th><span className="sr-only">Orden</span></th>}
                        <th>movimiento</th>
                        <th>clase</th>
                        <th><abbr title="Potencia">pot.</abbr></th>
                        <th>tipo</th>
                    </tr>
                </thead>
                <tbody>
                    {moves.map((move, index) => {
                        const offset = offsetOf(index);
                        const isDragged = drag?.from === index;
                        return (
                            <tr key={move.name} ref={(el) => { rows.current[index] = el; }}
                                className={isDragged ? "is-dragged" : ""}
                                style={offset ? { transform: `translateY(${offset}px)` } : undefined}>
                                {onReorder && (
                                    <td className="moves-table__grip">
                                        <button type="button" className="btn-ghost" ref={(el) => { handles.current[index] = el; }}
                                            disabled={saving}
                                            onPointerDown={(e) => startDrag(e, index)}
                                            onPointerMove={moveDrag}
                                            onPointerUp={endDrag}
                                            onPointerCancel={() => setDrag(null)}
                                            onClick={(e) => e.stopPropagation()}
                                            onKeyDown={(e) => onHandleKey(e, index)}
                                            aria-label={`Mover ${getName(move, "es")} (posición ${index + 1} de ${moves.length}; flechas arriba y abajo)`}
                                            title="Arrastra para cambiar el orden">
                                            <GripVertical size={16} aria-hidden="true" />
                                        </button>
                                    </td>
                                )}
                                <td>
                                    <button type="button" className="link-button move-link" onClick={(e) => { e.stopPropagation(); setOpen(move); }}
                                        title="Ver qué hace">
                                        {getName(move, "es")} <Info size={13} aria-hidden="true" />
                                    </button>
                                    {pp && move.pp > 0 && (() => {
                                        const left = pp[move.name] ?? move.pp;
                                        return <small className={"move-pp" + (left === 0 ? " empty" : left <= move.pp / 4 ? " low" : "")}>PP {left}/{move.pp}</small>;
                                    })()}
                                </td>
                                <td>{damageClassLabel(move.damage_class)}</td>
                                <td>{move.power || "—"}</td>
                                <td><Type type={move.type} /></td>
                            </tr>
                        );
                    })}
                    {movesPad}
                </tbody>
            </table>
            {open && <MoveInfoModal name={open.name} label={getName(open, "es")} onClose={() => setOpen(null)} />}
        </>
    )
}

export default Moves

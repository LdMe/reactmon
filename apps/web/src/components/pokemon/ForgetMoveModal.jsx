import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import Modal from "../modal/Modal";
import { learnMove } from "../../utils/fetchPokemons";
import { damageClassLabel, getName } from "../../utils/utils";
import { MoveCard, MoveInfoModal } from "../moves/MoveInfo";
import Type from "../types/Type";
import { cap } from "../../utils/battleEvents";
import "./PendingMoves.scss";

const SKIP = "__skip__";

/**
 * Un pokemon que ya sabe cuatro movimientos quiere aprender `move` (pendiente en el servidor):
 * elige cuál olvida o decide no aprenderlo. Olvidar y "No aprender" piden un segundo toque.
 * onDone({ learned, forgot, forgotName, pokemon }) tras decidir (forgot: nombre en castellano); onClose al cerrar sin decidir (queda pendiente).
 * Se usa en el mapa, en mitad de un combate y en la mochila (caramelos).
 */
const ForgetMoveModal = ({ pokemon, move, label, onDone, onClose, closeLabel = null }) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    // armed: nombre del movimiento a olvidar, SKIP (no aprender) o null
    const [armed, setArmed] = useState(null);
    const [info, setInfo] = useState(null);
    useEffect(() => {
        if (!armed) return undefined;
        const timer = setTimeout(() => setArmed(null), 3500);
        return () => clearTimeout(timer);
    }, [armed]);

    const newLabel = label || move;
    const known = (pokemon.activeMoves || []).filter(Boolean);
    const decide = async (forget) => {
        setBusy(true);
        const res = await learnMove(pokemon._id, move, forget);
        setBusy(false);
        if (!res || res.error) {
            setError(res?.error || "No se ha podido guardar la decisión");
            return;
        }
        const forgotMove = known.find((m) => m.name === forget);
        onDone({ learned: Boolean(forget), forgot: forgotMove ? getName(forgotMove) : null, forgotName: forget, pokemon: res });
    };
    const skipArmed = armed === SKIP;
    const skip = () => {
        if (!skipArmed) return setArmed(SKIP);
        decide(null);
    };
    const forget = (name) => {
        if (armed !== name) return setArmed(name);
        decide(name);
    };

    return (
        <>
            <Modal onClose={onClose}>
                <h3 className="pending-moves__title">{cap(pokemon.name)} quiere aprender {newLabel}</h3>
                <MoveCard name={move} label={newLabel} compact />
                <p className="pending-moves__question">Ya sabe cuatro movimientos. ¿Cuál olvida para aprender {newLabel}?</p>
                {error && <p className="toast error" role="alert">{error}</p>}
                <ul className="forget-list">
                    {known.map((m) => {
                        const ppLeft = pokemon.movePp?.[m.name] ?? m.pp;
                        const isArmed = armed === m.name;
                        const typeName = m.type?.name;
                        return (
                            <li key={m.name} className={"forget-row" + (isArmed ? " armed" : "")} data-type={typeName}>
                                <button type="button" className="forget-row__main" disabled={busy} onClick={() => forget(m.name)}
                                    aria-label={isArmed ? `¿Seguro? Toca otra vez para olvidar ${getName(m)} y aprender ${newLabel}` : `Olvidar ${getName(m)} y aprender ${newLabel}`}>
                                    <span className="forget-row__text">
                                        <strong>{getName(m)}</strong>
                                        {m.pp > 0 &&
                                            <small>
                                                {damageClassLabel(m.damage_class)}{m.power ? ` · pot. ${m.power}` : ""} · PP {ppLeft}/{m.pp}
                                            </small>}
                                    </span>
                                    {typeName && <Type type={m.type} />}
                                    <span className="forget-row__action">{isArmed ? "¿Seguro?" : "Olvidar"}</span>
                                </button>
                                <button type="button" className="forget-row__info btn-ghost" onClick={() => setInfo(m)} aria-label={`Qué hace ${getName(m)}`}>
                                    <Info size={18} aria-hidden="true" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <button className={"skip btn-ghost" + (skipArmed ? " armed" : "")} disabled={busy} onClick={skip}>
                    {skipArmed ? `¿Seguro? Toca otra vez para no aprender ${newLabel}` : `No aprender ${newLabel}`}
                </button>
                {closeLabel && <button className="skip btn-ghost" disabled={busy} onClick={onClose}>{closeLabel}</button>}
            </Modal>
            {info && <MoveInfoModal name={info.name} label={getName(info)} onClose={() => setInfo(null)} />}
        </>
    );
};

export default ForgetMoveModal;

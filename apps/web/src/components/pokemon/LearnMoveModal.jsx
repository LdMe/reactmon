import { useEffect, useState } from "react";
import Modal from "../modal/Modal";
import Type from "../types/Type";
import { MoveCard } from "../moves/MoveInfo";
import { getRelearnMoves } from "../../utils/api/game";
import { getName } from "../../utils/utils";
import { cap } from "../../utils/battleEvents";
import "./PendingMoves.scss";

/**
 * Enseñar un movimiento con un objeto: MT/MO (el movimiento ya viene dado) o Escama corazón
 * (primero se elige qué movimiento recordar). Si ya sabe cuatro, se elige cuál olvida,
 * con un segundo toque para confirmar (como al aprender subiendo de nivel).
 * onConfirm(move, forget) hace la petición; devuelve un error (texto) o nada.
 */
const LearnMoveModal = ({ item, pokemon, onConfirm, onClose }) => {
    const reminder = item.kind === "reminder";
    const [options, setOptions] = useState(null); // Escama corazón: movimientos que puede recordar
    const [move, setMove] = useState(reminder ? null : { name: item.move, label: item.name.replace(/^M[TO] /, "") });
    const [armed, setArmed] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!reminder) return;
        getRelearnMoves(pokemon._id).then((data) => setOptions(Array.isArray(data) ? data : []));
    }, [reminder, pokemon._id]);
    useEffect(() => {
        if (!armed) return undefined;
        const timer = setTimeout(() => setArmed(null), 3500);
        return () => clearTimeout(timer);
    }, [armed]);

    const known = (pokemon.activeMoves || []).filter(Boolean);
    const confirm = async (forget = null) => {
        setBusy(true);
        const err = await onConfirm(move.name, forget);
        setBusy(false);
        if (err) setError(err);
    };
    const forget = (name) => {
        if (armed !== name) return setArmed(name);
        confirm(name);
    };

    return (
        <Modal onClose={onClose}>
            {!move
                ? <>
                    <h3 className="pending-moves__title">¿Qué movimiento recuerda {cap(pokemon.name)}?</h3>
                    {options === null && <p className="muted">Cargando...</p>}
                    {options?.length === 0 && <p className="muted">No hay ningún movimiento que pueda recordar.</p>}
                    <ul className="forget-list">
                        {options?.map((m) => (
                            <li key={m.name} className="forget-row" data-type={m.type}>
                                <button type="button" className="forget-row__main" onClick={() => setMove(m)}>
                                    <span className="forget-row__text">
                                        <strong>{m.label}</strong>
                                        <small>{m.level > 1 ? `Nivel ${m.level}` : "Desde el principio"}</small>
                                    </span>
                                    {m.type && <Type type={m.type} />}
                                    <span className="forget-row__action learn">Elegir</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
                : <>
                    <h3 className="pending-moves__title">{cap(pokemon.name)} va a aprender {move.label}</h3>
                    <MoveCard name={move.name} label={move.label} compact />
                    {error && <p className="toast error" role="alert">{error}</p>}
                    {known.length < 4
                        ? <button className="btn-primary" disabled={busy} onClick={() => confirm()}>Aprender {move.label}</button>
                        : <>
                            <p className="pending-moves__question">Ya sabe cuatro movimientos. ¿Cuál olvida?</p>
                            <ul className="forget-list">
                                {known.map((m) => {
                                    const isArmed = armed === m.name;
                                    return (
                                        <li key={m.name} className={"forget-row" + (isArmed ? " armed" : "")} data-type={m.type?.name}>
                                            <button type="button" className="forget-row__main" disabled={busy} onClick={() => forget(m.name)}
                                                aria-label={isArmed ? `¿Seguro? Toca otra vez para olvidar ${getName(m)}` : `Olvidar ${getName(m)}`}>
                                                <span className="forget-row__text"><strong>{getName(m)}</strong></span>
                                                {m.type && <Type type={m.type} />}
                                                <span className="forget-row__action">{isArmed ? "¿Seguro?" : "Olvidar"}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </>}
                    {reminder && <button className="skip btn-ghost" disabled={busy} onClick={() => { setMove(null); setError(null); }}>Elegir otro</button>}
                </>}
        </Modal>
    );
};

export default LearnMoveModal;

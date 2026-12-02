import { useContext, useEffect, useState } from "react";
import { Info } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import Modal from "../modal/Modal";
import { learnMove } from "../../utils/fetchPokemons";
import { damageClassLabel, getName, pendingMoveLabel } from "../../utils/utils";
import { MoveCard, MoveInfoModal } from "../moves/MoveInfo";
import Type from "../types/Type";
import { cap } from "../../utils/battleEvents";
import "./PendingMoves.scss";

/**
 * Aviso de los pokemon del equipo que quieren aprender un movimiento y ya saben cuatro:
 * el jugador elige cuál olvidar o decide no aprenderlo.
 * La ventana cabe en el móvil: el movimiento nuevo resumido y los cuatro que sabe en una línea cada uno.
 */
const SKIP = "__skip__";

const PendingMoves = () => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const [selected, setSelected] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    // Olvidar un movimiento y "No aprender" piden un segundo toque, para no decidir sin querer.
    // armed: nombre del movimiento a olvidar, SKIP (no aprender) o null
    const [armed, setArmed] = useState(null);
    const [info, setInfo] = useState(null);
    useEffect(() => {
        if (!armed) return undefined;
        const timer = setTimeout(() => setArmed(null), 3500);
        return () => clearTimeout(timer);
    }, [armed]);

    const pending = misPokemons.filter((p) => p.pendingMoves?.length > 0);
    if (pending.length === 0) return null;

    const close = () => {
        setSelected(null);
        setError(null);
        setArmed(null);
    };
    const decide = async (forget) => {
        setBusy(true);
        const res = await learnMove(selected._id, selected.pendingMoves[0], forget);
        setBusy(false);
        if (res.error) {
            setError(res.error);
            return;
        }
        close();
        await getMisPokemons();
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

    const newLabel = selected ? pendingMoveLabel(selected) : "";
    return (
        <section className="pending-moves">
            {pending.map((pokemon) => (
                <button key={pokemon._id} onClick={() => setSelected(pokemon)}>
                    ¡{cap(pokemon.name)} quiere aprender {pendingMoveLabel(pokemon)}! Toca para elegir.
                </button>
            ))}
            {selected &&
                <Modal onClose={close}>
                    <h3 className="pending-moves__title">{cap(selected.name)} quiere aprender {newLabel}</h3>
                    <MoveCard name={selected.pendingMoves[0]} label={newLabel} compact />
                    <p className="pending-moves__question">Ya sabe cuatro movimientos. ¿Cuál olvida para aprender {newLabel}?</p>
                    {error && <p className="toast error" role="alert">{error}</p>}
                    <ul className="forget-list">
                        {selected.activeMoves.map((move) => {
                            const ppLeft = selected.movePp?.[move.name] ?? move.pp;
                            const isArmed = armed === move.name;
                            return (
                                <li key={move.name} className={"forget-row" + (isArmed ? " armed" : "")} data-type={move.type?.name}>
                                    <button type="button" className="forget-row__main" disabled={busy} onClick={() => forget(move.name)}
                                        aria-label={isArmed ? `¿Seguro? Toca otra vez para olvidar ${getName(move)} y aprender ${newLabel}` : `Olvidar ${getName(move)} y aprender ${newLabel}`}>
                                        <span className="forget-row__text">
                                            <strong>{getName(move)}</strong>
                                            <small>
                                                {damageClassLabel(move.damage_class)}{move.power ? ` · pot. ${move.power}` : ""} · PP {ppLeft}/{move.pp}
                                            </small>
                                        </span>
                                        {move.type && <Type type={move.type} />}
                                        <span className="forget-row__action">{isArmed ? "¿Seguro?" : "Olvidar"}</span>
                                    </button>
                                    <button type="button" className="forget-row__info btn-ghost" onClick={() => setInfo(move)} aria-label={`Qué hace ${getName(move)}`}>
                                        <Info size={18} aria-hidden="true" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    <button className={"skip btn-ghost" + (skipArmed ? " armed" : "")} disabled={busy} onClick={skip}>
                        {skipArmed ? `¿Seguro? Toca otra vez para no aprender ${newLabel}` : `No aprender ${newLabel}`}
                    </button>
                </Modal>
            }
            {info && <MoveInfoModal name={info.name} label={getName(info)} onClose={() => setInfo(null)} />}
        </section>
    );
};

export default PendingMoves;

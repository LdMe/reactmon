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
const PendingMoves = () => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const [selected, setSelected] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [skipArmed, setSkipArmed] = useState(false); // "No aprender" pide un segundo toque
    const [info, setInfo] = useState(null);
    useEffect(() => {
        if (!skipArmed) return undefined;
        const timer = setTimeout(() => setSkipArmed(false), 3500);
        return () => clearTimeout(timer);
    }, [skipArmed]);

    const pending = misPokemons.filter((p) => p.pendingMoves?.length > 0);
    if (pending.length === 0) return null;

    const close = () => {
        setSelected(null);
        setError(null);
        setSkipArmed(false);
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
    const skip = () => {
        if (!skipArmed) return setSkipArmed(true);
        decide(null);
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
                            return (
                                <li key={move.name} className="forget-row" data-type={move.type?.name}>
                                    <button type="button" className="forget-row__main" disabled={busy} onClick={() => decide(move.name)}
                                        aria-label={`Olvidar ${getName(move)} y aprender ${newLabel}`}>
                                        <span className="forget-row__text">
                                            <strong>{getName(move)}</strong>
                                            <small>
                                                {damageClassLabel(move.damage_class)}{move.power ? ` · pot. ${move.power}` : ""} · PP {ppLeft}/{move.pp}
                                            </small>
                                        </span>
                                        {move.type && <Type type={move.type} />}
                                        <span className="forget-row__action">Olvidar</span>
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

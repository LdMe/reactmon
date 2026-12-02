import { useContext, useState } from "react";
import PokemonContext from "../../context/pokemonContext";
import Modal from "../modal/Modal";
import { learnMove } from "../../utils/fetchPokemons";
import { getName, pendingMoveLabel } from "../../utils/utils";
import { MoveCard } from "../moves/MoveInfo";
import { cap } from "../../utils/battleEvents";
import "./PendingMoves.scss";

/**
 * Aviso de los pokemon del equipo que quieren aprender un movimiento y ya saben cuatro:
 * el jugador elige cuál olvidar o decide no aprenderlo.
 */
const PendingMoves = () => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const [selected, setSelected] = useState(null);
    const [busy, setBusy] = useState(false);
    const pending = misPokemons.filter((p) => p.pendingMoves?.length > 0);
    if (pending.length === 0) return null;

    const decide = async (forget) => {
        setBusy(true);
        const res = await learnMove(selected._id, selected.pendingMoves[0], forget);
        setBusy(false);
        if (res.error) {
            alert(res.error);
            return;
        }
        setSelected(null);
        await getMisPokemons();
    };

    return (
        <section className="pending-moves">
            {pending.map((pokemon) => (
                <button key={pokemon._id} onClick={() => setSelected(pokemon)}>
                    ¡{cap(pokemon.name)} quiere aprender {pendingMoveLabel(pokemon)}!
                </button>
            ))}
            {selected &&
                <Modal onClose={() => setSelected(null)}>
                    <h3>{cap(selected.name)} quiere aprender {pendingMoveLabel(selected)}</h3>
                    <MoveCard name={selected.pendingMoves[0]} label={pendingMoveLabel(selected)} />
                    <p className="pending-moves__question">Ya conoce cuatro movimientos. ¿Cuál olvida?</p>
                    <section className="pending-moves__options">
                        {selected.activeMoves.map((move) => (
                            <div key={move.name} className="pending-moves__option">
                                <MoveCard name={move.name} label={getName(move)} compact />
                                <button disabled={busy} onClick={() => decide(move.name)}>
                                    Olvidar {getName(move)}
                                </button>
                            </div>
                        ))}
                    </section>
                    <button className="skip" disabled={busy} onClick={() => decide(null)}>
                        No aprender {pendingMoveLabel(selected)}
                    </button>
                </Modal>
            }
        </section>
    );
};

export default PendingMoves;

import { useContext, useState } from "react";
import PokemonContext from "../../context/pokemonContext";
import { pendingMoveLabel } from "../../utils/utils";
import { cap } from "../../utils/battleEvents";
import ForgetMoveModal from "./ForgetMoveModal";
import "./PendingMoves.scss";

/**
 * Aviso de los pokemon del equipo que quieren aprender un movimiento y ya saben cuatro
 * (los que se dejaron para más tarde en combate o en la mochila): al tocarlo se elige cuál olvidar.
 */
const PendingMoves = () => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const [selected, setSelected] = useState(null);

    const pending = misPokemons.filter((p) => p.pendingMoves?.length > 0);
    if (pending.length === 0) return null;

    return (
        <section className="pending-moves">
            {pending.map((pokemon) => (
                <button key={pokemon._id} onClick={() => setSelected(pokemon)}>
                    ¡{cap(pokemon.name)} quiere aprender {pendingMoveLabel(pokemon)}! Toca para elegir.
                </button>
            ))}
            {selected &&
                <ForgetMoveModal
                    key={selected._id + selected.pendingMoves[0]}
                    pokemon={selected}
                    move={selected.pendingMoves[0]}
                    label={pendingMoveLabel(selected)}
                    onClose={() => setSelected(null)}
                    onDone={async () => {
                        setSelected(null);
                        await getMisPokemons();
                    }}
                />
            }
        </section>
    );
};

export default PendingMoves;

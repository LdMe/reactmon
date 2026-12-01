import { useContext, useState } from "react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import useBattle from "../../hooks/useBattle";
import Combat from "../../components/combat/CombatComponent";
import MoveSelector from "../../components/combat/MoveSelector";
import MisPokemons from "../MisPokemons";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Combate contra la máquina (salvaje, entrenador o gimnasio).
 * Todo lo decide el servidor; esta vista solo envía la acción elegida y anima el resultado.
 */
const BattleView = ({ kind, gymId = null, onFinish }) => {
    const { getMisPokemons } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    const [showMoves, setShowMoves] = useState(false);

    const handleEnd = async (battle, events) => {
        await sleep(800);
        await refreshUserData();
        if (battle.status === "lost") {
            if (events.at(-1)?.ironMan) {
                await getMisPokemons();
                onFinish("choose");
                return;
            }
            onFinish("heal");
            return;
        }
        onFinish("map");
    };

    const battle = useBattle(kind, { gymId, onEnd: handleEnd });

    if (battle.error) {
        return (
            <section className="loading-section">
                <p className="battle-message">{battle.error}</p>
                <section className="pokemon-buttons button-footer">
                    <button onClick={() => onFinish("map")}>Volver al mapa</button>
                </section>
            </section>
        );
    }
    if (!battle.battle || !battle.player || !battle.enemy) {
        return (
            <section className="loading-section">
                <img className="pokeball-loading rotate" src="/pokeball.svg" />
            </section>
        );
    }

    const state = battle.battle;
    const buttons = kind === "wild"
        ? [{ name: "Capturar", onClick: battle.capture, image: "/pokeball.svg" }]
        : [];

    return (
        <section className="combat-section">
            {kind !== "wild" &&
                <section className="pokeballs-section">
                    {state.trainer?.name && <strong>{state.trainer.name}</strong>}
                    {state.enemyTeam.map((pokemon) => (
                        <img key={pokemon._id} className={"pokeball-button " + (pokemon.hp === 0 ? "disabled" : "")} src="/pokeball.svg" alt="pokemon" />
                    ))}
                </section>
            }
            <Combat
                playerPokemon={battle.player}
                enemyPokemon={battle.enemy}
                isPlayerTurn={!battle.busy}
                canExit={kind === "wild"}
                onRun={battle.run}
                onAttack={() => setShowMoves(true)}
                buttons={buttons}
            />
            <p className="battle-message">{battle.message}</p>
            {showMoves && !battle.busy &&
                <MoveSelector
                    moves={state.moves}
                    disabled={battle.busy}
                    onSelect={(index) => { setShowMoves(false); battle.attack(index); }}
                    onClose={() => setShowMoves(false)}
                />
            }
            <MisPokemons
                onFinish={() => { }}
                isView={false}
                isCombat={true}
                disabled={battle.busy}
                onCombatSwap={(pokemon) => battle.swap(pokemon._id)}
            />
        </section>
    );
};

export default BattleView;

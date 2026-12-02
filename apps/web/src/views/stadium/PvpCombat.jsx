import { useState } from "react";
import usePvpBattle from "../../hooks/usePvpBattle";
import Combat from "../../components/combat/CombatComponent";
import MoveSelector from "../../components/combat/MoveSelector";
import Pokemon from "../../components/pokemon/PokemonComponent";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Combate PvP: los dos jugadores eligen a la vez y el servidor resuelve el turno. */
const PvpCombat = ({ socket, initial, onFinish }) => {
    const [showMoves, setShowMoves] = useState(false);
    const pvp = usePvpBattle(socket, initial, {
        onEnd: async () => {
            await sleep(1500);
            onFinish();
        },
    });
    const { battle } = pvp;

    const handleSurrender = () => {
        if (confirm("¿Seguro que quieres rendirte?")) {
            setShowMoves(false);
            pvp.surrender();
        }
    };

    return (
        <section className="combat-section">
            <section className="pokeballs-section">
                <strong>{battle.rival.username}</strong>
                <small>{battle.mode === "real" ? "niveles reales" : "nivel 50"}</small>
                {battle.rival.team.map((pokemon) => (
                    <img key={pokemon._id} className={"pokeball-button " + (pokemon.hp === 0 ? "disabled" : "")} src="/pokeball.svg" alt="pokemon" />
                ))}
                {pvp.rivalReady && <small> ya ha elegido</small>}
            </section>
            <Combat
                playerPokemon={pvp.player}
                enemyPokemon={pvp.enemy}
                isPlayerTurn={!pvp.busy}
                canExit={true}
                onRun={handleSurrender}
                runLabel="Rendirse"
                onAttack={() => (pvp.locked ? pvp.attack(0) : setShowMoves(true))}
                fx={pvp.fx}
                weather={pvp.weather}
                locked={pvp.locked}
                markMaxLevel={false}
            >
                <p className="battle-message" aria-live="polite">{pvp.message}</p>
            </Combat>
            {showMoves && !pvp.busy &&
                <MoveSelector
                    moves={battle.moves}
                    disabled={pvp.busy}
                    onSelect={(index) => { setShowMoves(false); pvp.attack(index); }}
                    onClose={() => setShowMoves(false)}
                />
            }
            {battle.me.team.length > 1 &&
            <section className="mis-pokemons">
                <h2>Cambiar de pokemon</h2>
                <section className="pokemon-container combat">
                    {battle.me.team.map((pokemon) => pokemon.index !== battle.me.active.index && (
                        <Pokemon
                            key={pokemon._id}
                            data={pokemon}
                            isCombat={true}
                            onClick={() => !pvp.busy && pokemon.hp > 0 && pvp.swap(pokemon.index)}
                            defaultClassName={pokemon.hp === 0 || pvp.busy ? "disabled" : ""}
                            markMaxLevel={false}
                        />
                    ))}
                </section>
            </section>
            }
        </section>
    );
};

export default PvpCombat;

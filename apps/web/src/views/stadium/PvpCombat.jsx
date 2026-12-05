import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import usePvpBattle from "../../hooks/usePvpBattle";
import { skipWait } from "../../utils/battleEvents";
import Combat from "../../components/combat/CombatComponent";
import MoveSelector from "../../components/combat/MoveSelector";
import Pokemon from "../../components/pokemon/PokemonComponent";
import TrainerSprite from "../../components/trainer/TrainerSprite";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Combate PvP: los dos jugadores eligen a la vez y el servidor resuelve el turno. */
const PvpCombat = ({ socket, initial, onFinish }) => {
    // Panel abierto en la zona de acciones: "moves" | "team" | null
    const [panel, setPanel] = useState(null);
    const pvp = usePvpBattle(socket, initial, {
        onEnd: async () => {
            await sleep(1500);
            onFinish();
        },
    });
    const { battle } = pvp;

    const handleSurrender = () => {
        if (confirm("¿Seguro que quieres rendirte?")) {
            setPanel(null);
            pvp.surrender();
        }
    };

    const canSwap = battle.me.team.length > 1;
    let panelNode = null;
    if (!pvp.busy && panel === "moves") {
        panelNode = (
            <MoveSelector
                moves={battle.moves}
                disabled={pvp.busy}
                onSelect={(index) => { setPanel(null); pvp.attack(index); }}
                onClose={() => setPanel(null)}
            />
        );
    } else if (!pvp.busy && panel === "team" && canSwap) {
        panelNode = (
            <section className="battle-panel battle-team">
                <section className="mis-pokemons">
                    <section className="pokemons--title"><h2>Cambiar de pokemon</h2></section>
                    <section className="pokemon-container combat">
                        {battle.me.team.map((pokemon) => pokemon.index !== battle.me.active.index && (
                            <Pokemon
                                key={pokemon._id}
                                data={pokemon}
                                isCombat={true}
                                onClick={() => { if (!pvp.busy && pokemon.hp > 0) { setPanel(null); pvp.swap(pokemon.index); } }}
                                defaultClassName={pokemon.hp === 0 || pvp.busy ? "disabled" : ""}
                                markMaxLevel={false}
                            />
                        ))}
                    </section>
                </section>
                <button className="move back" onClick={() => setPanel(null)}>Volver</button>
            </section>
        );
    }

    return (
        <section className="combat-section">
            <section className="pokeballs-section">
                <TrainerSprite sprite={battle.rival.appearance} size={40} alt={battle.rival.username} />
                <strong>{battle.rival.username}</strong>
                <small>{battle.mode === "real" ? "niveles y stats reales" : "nivel 50, stats igualadas"}</small>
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
                onAttack={() => (pvp.locked ? pvp.attack(0) : setPanel("moves"))}
                buttons={canSwap ? [{ name: "Cambiar", onClick: () => setPanel("team"), icon: ArrowLeftRight, tone: "team" }] : []}
                panel={panelNode}
                onSkip={skipWait}
                fx={pvp.fx}
                weather={pvp.weather}
                locked={pvp.locked}
                markMaxLevel={false}
            >
                <p className="battle-message" aria-live="polite">{pvp.message}</p>
            </Combat>
        </section>
    );
};

export default PvpCombat;

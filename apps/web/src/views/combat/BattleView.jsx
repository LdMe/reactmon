import { useContext, useState } from "react";
import { Backpack, ArrowLeftRight, ArrowLeft, Compass } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import useBattle from "../../hooks/useBattle";
import Combat from "../../components/combat/CombatComponent";
import MoveSelector from "../../components/combat/MoveSelector";
import BattleBag from "../../components/combat/BattleBag";
import MisPokemons from "../MisPokemons";
import EvolutionModal from "../../components/pokemon/EvolutionModal";
import ForgetMoveModal from "../../components/pokemon/ForgetMoveModal";

const END_GUARD_MS = 700;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Combate contra la máquina (salvaje, entrenador o gimnasio).
 * Todo lo decide el servidor; esta vista solo envía la acción elegida y anima el resultado.
 * onContinue: al acabar sin perder no se vuelve solo al mapa; se queda el resultado en pantalla con
 * "Mapa" y "Seguir explorando" (llama a onContinue) en el sitio de las acciones.
 */
const BattleView = ({ kind, gymId = null, onFinish, onContinue = null }) => {
    const { getMisPokemons } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    // Panel abierto en la zona de acciones: "moves" | "items" | "balls" | "team" | null
    const [panel, setPanel] = useState(null);
    // Combate terminado esperando a que el jugador elija (ver onContinue)
    const [ended, setEnded] = useState(false);
    // Los botones del final se activan tras un momento: un toque de más del último turno no cuenta
    const [endReady, setEndReady] = useState(false);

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
        if (onContinue) {
            setEnded(true);
            setTimeout(() => setEndReady(true), END_GUARD_MS);
            return;
        }
        onFinish("map");
    };

    const battle = useBattle(kind, { gymId, onEnd: handleEnd });

    if (battle.error) {
        return (
            <section className="loading-section">
                <p className="panel">{battle.error}</p>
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
    // Los legendarios de la historia son salvajes: se capturan y se puede huir
    const wildLike = kind === "wild" || kind === "legendary";
    const buttons = [
        { name: "Objetos", onClick: () => setPanel("items"), icon: Backpack, tone: "items" },
        ...(wildLike ? [{ name: "Capturar", onClick: () => setPanel("balls"), image: "/pokeball.svg", tone: "capture" }] : []),
        ...(state.team?.length > 1 ? [{ name: "Cambiar", onClick: () => setPanel("team"), icon: ArrowLeftRight, tone: "team" }] : []),
    ];
    const closeAnd = (fn) => (...args) => { setPanel(null); fn(...args); };
    // Mientras habla alguien (bocadillo sobre la arena) o se anima el turno no se puede hacer nada
    const waiting = battle.busy || Boolean(battle.speech);
    // La ball del rival se apaga en cuanto cae (antes de que se aplique el estado final del turno)
    const enemyDown = (pokemon) => pokemon.hp === 0
        || (battle.enemy && String(battle.enemy._id) === String(pokemon._id) && battle.enemy.hp === 0);

    // Mientras se anima el turno se ven las acciones (desactivadas), nunca un panel a medias
    let panelNode = null;
    if (ended) {
        panelNode = (
            <nav className="battle-end" aria-label="Después del combate">
                <button disabled={!endReady} onClick={() => onFinish("map")}><ArrowLeft size={20} aria-hidden="true" /> Mapa</button>
                <button className="btn-primary" disabled={!endReady} onClick={onContinue}><Compass size={20} aria-hidden="true" /> Seguir explorando</button>
            </nav>
        );
    } else if (!waiting && panel === "moves") {
        panelNode = (
            <MoveSelector
                moves={state.moves}
                choiceLock={state.choiceLock}
                disabled={waiting}
                onSelect={closeAnd(battle.attack)}
                onClose={() => setPanel(null)}
            />
        );
    } else if (!waiting && (panel === "items" || panel === "balls")) {
        panelNode = (
            <BattleBag
                mode={panel}
                bag={state.bag}
                team={state.team}
                disabled={waiting}
                onCapture={closeAnd(battle.capture)}
                onUseItem={closeAnd(battle.applyItem)}
                onClose={() => setPanel(null)}
            />
        );
    } else if (!waiting && panel === "team") {
        panelNode = (
            <section className="battle-panel battle-team">
                <MisPokemons
                    hint="Toca dos veces para sacarlo (gasta el turno)."
                    disabled={waiting}
                    onCombatSwap={closeAnd((pokemon) => battle.swap(pokemon._id))}
                />
                <button className="move back" onClick={() => setPanel(null)}>Volver</button>
            </section>
        );
    }

    return (
        <section className="combat-section">
            {!wildLike &&
                <section className="pokeballs-section">
                    {state.trainer?.name && <strong>{state.trainer.name}</strong>}
                    {state.gym?.rematch && <span className="chip">Revancha</span>}
                    {state.tower && <span className="chip">Racha {state.tower.streak} · récord {state.tower.record}</span>}
                    {state.villain && <span className="chip">Ocaso {state.villain.step}/{state.villain.steps}</span>}
                    {state.enemyTeam.map((pokemon) => (
                        <img key={pokemon._id} className={"pokeball-button " + (enemyDown(pokemon) ? "disabled" : "")} src="/pokeball.svg"
                            alt={enemyDown(pokemon) ? "pokemon debilitado" : "pokemon"} />
                    ))}
                </section>
            }
            <Combat
                playerPokemon={battle.player}
                enemyPokemon={battle.enemy}
                capture={battle.captureFx}
                levelUp={battle.levelUp}
                fx={battle.fx}
                weather={battle.weather}
                effects={battle.busy ? null : battle.effects}
                locked={battle.locked}
                isPlayerTurn={!waiting}
                canExit={wildLike}
                onRun={battle.run}
                onAttack={() => (battle.locked ? battle.attack(0) : setPanel("moves"))}
                buttons={buttons}
                panel={panelNode}
                speech={battle.speech}
                onSkip={battle.skip}
            >
                <p className="battle-message" aria-live="polite">{battle.message}</p>
            </Combat>
            {battle.evolution &&
                <EvolutionModal from={battle.evolution.from} to={battle.evolution.to} onDone={() => battle.evolution.done(true)} />}
            {battle.learning &&
                <ForgetMoveModal
                    pokemon={battle.learning.pokemon}
                    move={battle.learning.move}
                    label={battle.learning.label}
                    onDone={battle.learning.done}
                    onClose={() => battle.learning.done(null)}
                    closeLabel="Decidir más tarde"
                />}
        </section>
    );
};

export default BattleView;

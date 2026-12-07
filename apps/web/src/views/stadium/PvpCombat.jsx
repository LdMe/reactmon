import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import usePvpBattle from "../../hooks/usePvpBattle";
import { skipWait, cap } from "../../utils/battleEvents";
import Combat from "../../components/combat/CombatComponent";
import MoveSelector from "../../components/combat/MoveSelector";
import Pokemon from "../../components/pokemon/PokemonComponent";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import { useImmersive } from "../../context/shellContext";
import { useConfirm } from "../../components/feedback/Feedback";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Combate PvP: los dos jugadores eligen a la vez y el servidor resuelve el turno. */
const PvpCombat = ({ socket, initial, onFinish }) => {
    const confirm = useConfirm();
    // En combate no se ve la barra de pestañas (aunque se haya entrado desde una pantalla que la tiene)
    useImmersive();
    // Panel abierto en la zona de acciones: "moves" | "team" | null
    const [panel, setPanel] = useState(null);
    const pvp = usePvpBattle(socket, initial, {
        onEnd: async () => {
            await sleep(1500);
            onFinish();
        },
    });
    const { battle } = pvp;

    const handleSurrender = async () => {
        if (await confirm({ title: "¿Rendirte?", message: "Perderás este combate.", confirmLabel: "Rendirme", danger: true })) {
            setPanel(null);
            pvp.surrender();
        }
    };

    const canSwap = battle.me.team.length > 1;
    const choice = pvp.choice;
    /** Equipo para elegir quién sale: `onPick(index)`; sin `onBack` no se puede cerrar. */
    const teamPanel = (title, onPick, onBack = null) => (
        <section className="battle-panel battle-team">
            <section className="mis-pokemons">
                <section className="pokemons--title"><h2>{title}</h2></section>
                <section className="pokemon-container combat">
                    {battle.me.team.map((pokemon) => pokemon.index !== battle.me.active.index && (
                        <Pokemon
                            key={pokemon._id}
                            data={pokemon}
                            isCombat={true}
                            onClick={() => { if (!pvp.busy && pokemon.hp > 0) { setPanel(null); onPick(pokemon.index); } }}
                            defaultClassName={pokemon.hp === 0 || pvp.busy ? "disabled" : ""}
                            markMaxLevel={false}
                        />
                    ))}
                </section>
            </section>
            {onBack && <button className="move back" onClick={onBack}>Volver</button>}
        </section>
    );
    let panelNode = null;
    if (!pvp.busy && choice === "replace") {
        // Ha caído el tuyo: eliges cuál sale (sin gastar turno; no se puede cerrar)
        panelNode = teamPanel("¿Qué pokemon vas a sacar?", pvp.switchTo);
    } else if (!pvp.busy && choice === "free-switch" && panel !== "team") {
        panelNode = (
            <section className="battle-panel battle-choice">
                <p className="battle-choice__title">{battle.rival.username} ha sacado a {cap(battle.rival.active.name)}. ¿Quieres cambiar de pokemon?</p>
                <div className="battle-choice__buttons">
                    <button type="button" className="move" onClick={() => setPanel("team")}><ArrowLeftRight size={18} aria-hidden="true" /> Cambiar</button>
                    <button type="button" className="move btn-primary" onClick={pvp.keep}>Seguir con {cap(battle.me.active.name)}</button>
                </div>
            </section>
        );
    } else if (!pvp.busy && panel === "team" && choice === "free-switch") {
        panelNode = teamPanel("Cambiar (no gasta el turno)", pvp.switchTo, () => setPanel(null));
    } else if (!pvp.busy && panel === "moves") {
        panelNode = (
            <MoveSelector
                moves={battle.moves}
                disabled={pvp.busy}
                restrictions={battle.restrictions}
                onSelect={(index) => { setPanel(null); pvp.attack(index); }}
                onClose={() => setPanel(null)}
            />
        );
    } else if (!pvp.busy && panel === "team" && canSwap) {
        panelNode = teamPanel("Cambiar de pokemon", pvp.swap, () => setPanel(null));
    }

    return (
        <section className="combat-section">
            <section className="pokeballs-section">
                <TrainerSprite sprite={battle.rival.appearance} size={40} alt={battle.rival.username} className="pokeballs-section__trainer" />
                <div className="pokeballs-section__info">
                    <strong className="pokeballs-section__name" title={battle.rival.username}>{battle.rival.username}</strong>
                    <small>{battle.mode === "real" ? "niveles y stats reales" : "nivel 50, stats igualadas"}</small>
                    {pvp.rivalChoosing ? <small>elige su siguiente pokemon...</small> : pvp.rivalReady && <small>ya ha elegido</small>}
                </div>
                <div className="pokeballs-section__balls">
                    {battle.rival.team.map((pokemon) => (
                        <img key={pokemon._id} className={"pokeball-button " + (pokemon.hp === 0 ? "disabled" : "")} src="/pokeball.svg" alt="pokemon" />
                    ))}
                </div>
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

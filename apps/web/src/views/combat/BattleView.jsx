import { useContext, useState } from "react";
import { Backpack, ArrowLeftRight, Compass, Footprints, AlertTriangle, Camera, Map as MapIcon } from "lucide-react";
import { takePhoto } from "../../utils/api/battle";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import useBattle from "../../hooks/useBattle";
import Combat from "../../components/combat/CombatComponent";
import MoveSelector from "../../components/combat/MoveSelector";
import BattleBag from "../../components/combat/BattleBag";
import MisPokemons from "../MisPokemons";
import EvolutionModal from "../../components/pokemon/EvolutionModal";
import ForgetMoveModal from "../../components/pokemon/ForgetMoveModal";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import ArenaSprite from "../../components/combat/ArenaSprite";
import { describeEvent, cap } from "../../utils/battleEvents";
import "../game/Game.css";
import { useImmersive } from "../../context/shellContext";
import Loading from "../../components/feedback/Loading";
import EmptyState from "../../components/feedback/EmptyState";

/** Qué significa cada personalidad de entrenador (ver apps/api/src/battle/personalities.js). */
const PERSONALITY_HINTS = {
    Novato: "Elige sin mucho criterio y sus pokemon no tienen sus mejores movimientos",
    Agresivo: "Siempre a atacar, sin miedo a los riesgos",
    Cauto: "Se cura pronto y prefiere protegerse y prepararse",
    Astuto: "Le encanta dormir, envenenar, poner Púas y fastidiar",
    Estratega: "Suele elegir bien",
    Experto: "Elige casi siempre lo mejor",
};

const END_GUARD_MS = 700;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Lo que se repasa en el resumen del final (del último turno)
const SUMMARY_EVENTS = ["xp", "level-up", "evolve", "learn", "money", "mission", "pack", "reward-item", "reward-pokemon", "max-level", "max-level-kept", "hatch", "domain-won", "domain-stake-won"];
const endTitle = (status, enemy) => {
    const name = cap(enemy?.name) || "El pokemon";
    switch (status) {
        case "won": return `¡Has derrotado a ${name}!`;
        case "captured": return `¡Has capturado a ${name}!`;
        case "fled": return "Has huido sin problemas";
        default: return `${name} se ha escapado`;
    }
};

/**
 * Combate contra la máquina (salvaje, entrenador o gimnasio).
 * Todo lo decide el servidor; esta vista solo envía la acción elegida y anima el resultado.
 * onContinue: al acabar sin perder no se vuelve solo al mapa; se queda el resultado en pantalla con
 * "Mapa" y "Seguir explorando" (llama a onContinue) en el sitio de las acciones.
 */
const BattleView = ({ kind, gymId = null, stake = null, onFinish, onContinue = null }) => {
    const { getMisPokemons } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    // Panel abierto en la zona de acciones: "moves" | "items" | "balls" | "team" | null
    const [panel, setPanel] = useState(null);
    // Combate terminado esperando a que el jugador elija (ver onContinue): { status, events }
    const [ended, setEnded] = useState(null);
    // Los botones del final se activan tras un momento: un toque de más del último turno no cuenta
    const [endReady, setEndReady] = useState(false);
    // Foto al salvaje (una por combate, ver photos.js en la API): la hecha o el error, para el aviso
    const [photo, setPhoto] = useState(null);

    const handleEnd = async (battle, events) => {
        await sleep(800);
        await refreshUserData();
        if (battle.status === "lost") {
            // Primer combate con el rival: perder no tiene consecuencias (ya están curados), al mapa
            if (events.at(-1)?.harmless) {
                await getMisPokemons();
                onFinish("map");
                return;
            }
            if (events.at(-1)?.ironMan) {
                await getMisPokemons();
                onFinish("choose");
                return;
            }
            onFinish("heal");
            return;
        }
        if (onContinue) {
            setEnded({ status: battle.status, events });
            setTimeout(() => setEndReady(true), END_GUARD_MS);
            return;
        }
        onFinish("map");
    };

    const battle = useBattle(kind, { gymId, stake, onEnd: handleEnd });
    // En combate no se ve la barra de pestañas; al acabar (resumen) o si falla, sí
    useImmersive(!ended && !battle.error);

    if (battle.error) {
        return (
            <section className="page game-page">
                <EmptyState icon={AlertTriangle} title="No se ha podido empezar el combate" action={{ label: "Volver al mapa", icon: MapIcon, onClick: () => onFinish("map") }}>
                    {battle.error}
                </EmptyState>
            </section>
        );
    }
    if (!battle.battle || !battle.player || !battle.enemy) {
        return (
            <Loading label="Preparando el combate" />
        );
    }

    const state = battle.battle;
    // Los legendarios de la historia son salvajes: se capturan y se puede huir (también la del final del diario)
    const wildLike = kind === "wild" || kind === "legendary" || state.kind === "wild";
    const buttons = [
        { name: "Objetos", hint: "Curar o revivir", onClick: () => setPanel("items"), icon: Backpack, tone: "items" },
        ...(wildLike ? [{ name: "Capturar", hint: "Lanzar una ball", onClick: () => setPanel("balls"), image: "/pokeball.svg", tone: "capture" }] : []),
        ...(state.team?.length > 1 ? [{ name: "Cambiar", hint: "Sacar a otro", onClick: () => setPanel("team"), icon: ArrowLeftRight, tone: "team" }] : []),
    ];
    const closeAnd = (fn) => (...args) => { setPanel(null); fn(...args); };
    // Mientras habla alguien (bocadillo sobre la arena) o se anima el turno no se puede hacer nada
    const waiting = battle.busy || Boolean(battle.speech);
    // La ball del rival se apaga en cuanto cae (antes de que se aplique el estado final del turno)
    const enemyDown = (pokemon) => pokemon.hp === 0
        || (battle.enemy && String(battle.enemy._id) === String(pokemon._id) && battle.enemy.hp === 0);

    // Mientras se anima el turno se ven las acciones (desactivadas), nunca un panel a medias
    let panelNode = null;
    const pending = battle.pending;
    if (!waiting && pending === "replace") {
        // Ha caído tu pokemon: eliges cuál sale (no se puede cerrar)
        panelNode = (
            <section className="battle-panel battle-team">
                <MisPokemons title="¿Qué pokemon vas a sacar?" hint="El tuyo no puede seguir." disabled={waiting} onCombatSwap={(pokemon) => battle.switchTo(pokemon._id)} />
            </section>
        );
    } else if (!waiting && pending === "free-switch" && panel !== "team") {
        // Ha caído el del rival: puedes cambiar antes de que salga el siguiente (sin gastar turno)
        const trainer = state.trainer?.name || "El rival";
        panelNode = (
            <section className="battle-panel battle-choice">
                <p className="battle-choice__title">{trainer} va a sacar a {cap(battle.enemy?.name || "")}. ¿Quieres cambiar de pokemon?</p>
                <div className="battle-choice__buttons">
                    <button type="button" className="move" onClick={() => setPanel("team")}><ArrowLeftRight size={18} aria-hidden="true" /> Cambiar</button>
                    <button type="button" className="move btn-primary" onClick={battle.keep}>Seguir con {cap(battle.player?.name || "")}</button>
                </div>
            </section>
        );
    } else if (!waiting && panel === "moves") {
        panelNode = (
            <MoveSelector
                moves={state.moves}
                choiceLock={state.choiceLock}
                restrictions={state.restrictions}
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
                    hint={pending === "free-switch" ? "Cambiar ahora no gasta el turno." : "Cambiar gasta el turno."}
                    disabled={waiting}
                    onBack={() => setPanel(null)}
                    onCombatSwap={closeAnd((pokemon) => (pending === "free-switch" ? battle.switchTo(pokemon._id) : battle.swap(pokemon._id)))}
                />
            </section>
        );
    }

    // Combate acabado (salvaje explorando): en lugar de la arena, un resumen con qué hacer ahora.
    // Las ventanas de evolución o de movimiento ya se han cerrado antes de llegar aquí.
    if (ended) {
        const enemy = battle.enemy;
        const fled = ended.status === "fled";
        const summary = ended.events.filter((e) => SUMMARY_EVENTS.includes(e.type)).map(describeEvent).filter(Boolean);
        if (ended.status === "captured") {
            const where = ended.events.find((e) => e.type === "captured")?.where;
            if (where === "pc") summary.unshift("Como tu equipo está lleno, lo has enviado al PC.");
        }
        return (
            <section className="page game-page explore-page">
                <article className={"panel explore-card battle-summary " + ended.status}>
                    <span className="explore-card__icon">
                        {fled || !enemy
                            ? <Footprints size={40} aria-hidden="true" />
                            : <ArenaSprite pokemon={enemy} alt={cap(enemy.name)} boxClass="battle-summary__sprite" />}
                    </span>
                    <h1>{endTitle(ended.status, enemy)}</h1>
                    {summary.length > 0 &&
                        <ul className="battle-summary__list">
                            {summary.map((text, i) => <li key={i}>{text}</li>)}
                        </ul>}
                    <div className="explore-card__actions">
                        <button className="btn-primary" disabled={!endReady} onClick={onContinue}><Compass size={20} aria-hidden="true" /> Seguir explorando</button>
                        <button className="btn-ghost" disabled={!endReady} onClick={() => onFinish("map")}><MapIcon size={18} aria-hidden="true" /> Volver al mapa</button>
                    </div>
                </article>
            </section>
        );
    }

    return (
        <section className="combat-section">
            {!wildLike &&
                <section className="pokeballs-section">
                    {state.trainer?.sprite && <TrainerSprite sprite={state.trainer.sprite} size={44} alt={state.trainer.name} className="pokeballs-section__trainer" />}
                    {/* Nombre y chips: el nombre se recorta y los chips bajan de línea; las balls nunca se salen */}
                    <div className="pokeballs-section__info">
                        {state.trainer?.name && <strong className="pokeballs-section__name" title={state.trainer.name}>{state.trainer.name}</strong>}
                        <div className="pokeballs-section__chips">
                            {state.trainer?.personality &&
                                <span className="chip personality-chip" title={PERSONALITY_HINTS[state.trainer.personality] || undefined}>{state.trainer.personality}</span>}
                            {state.gym?.rematch && <span className="chip">Revancha</span>}
                            {state.tower && <span className="chip">Racha {state.tower.streak} · récord {state.tower.record}</span>}
                            {state.villain && <span className="chip">Ocaso {state.villain.step}/{state.villain.steps}</span>}
                            {state.story && <span className="chip">{state.story.place}</span>}
                            {state.domain && <span className="chip gold" title={`Reto por el dominio del ${state.domain.gym}`}>Dominio</span>}
                            {state.domain?.stake && <span className="chip" title="Quien gane se lleva el pokemon del otro">Apuesta: {cap(state.domain.stake.mine)} por {cap(state.domain.stake.theirs)}</span>}
                        </div>
                    </div>
                    <div className="pokeballs-section__balls">
                        {state.enemyTeam.map((pokemon) => (
                            <img key={pokemon._id} className={"pokeball-button " + (enemyDown(pokemon) ? "disabled" : "")} src="/pokeball.svg"
                                alt={enemyDown(pokemon) ? "pokemon debilitado" : "pokemon"} />
                        ))}
                    </div>
                </section>
            }
            <Combat
                playerPokemon={battle.player}
                playerGone={battle.playerGone}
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
                // El sprite en el bocadillo solo si el entrenador no está ya en la arena
                speechSprite={battle.speech && !battle.speech.story && !battle.trainerShow ? state.trainer?.sprite : null}
                trainerShow={battle.trainerShow}
                onSkip={battle.skip}
            >
                <p className="battle-message" aria-live="polite">{battle.message}</p>
                {wildLike && state.status === "active" && (
                    <button type="button" className="battle-photo" aria-label="Hacer una foto"
                        disabled={waiting || state.photo || Boolean(photo?.photo)}
                        title={state.photo || photo?.photo ? "Ya has hecho la foto de este combate" : "Hacer una foto para el álbum (no gasta el turno)"}
                        onClick={async (e) => {
                            e.stopPropagation();
                            const res = await takePhoto(state._id);
                            setPhoto(res?.error ? { error: res.error } : res);
                            setTimeout(() => setPhoto((p) => (p?.photo ? { ...p, hidden: true } : null)), 3500);
                        }}>
                        <Camera size={18} aria-hidden="true" />
                    </button>
                )}
                {photo && !photo.hidden && (
                    <p className="battle-photo-toast" role="status">
                        {photo.error || `¡Foto para el álbum! ${photo.photo.score} puntos · ${photo.photo.notes.join(", ")}`}
                    </p>
                )}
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

import { Swords, Footprints, Flag } from "lucide-react";
import Pokemon from '../pokemon/PokemonComponent';
import CaptureFx from './CaptureFx';
import BattleFx from './BattleFx';
import StatGains from '../pokemon/StatGains';
import TrainerSprite from '../trainer/TrainerSprite';
import { WEATHER_LABELS } from '../../utils/battleEvents';
import './Combat.css';

/**
 * Arena de combate (rival arriba a la derecha, jugador abajo a la izquierda) y barra de acciones.
 * buttons: acciones extra [{ name, onClick, icon, tone }] (capturar, objetos...).
 * runLabel: texto del botón de salir ("Huir" o "Rendirse" en PvP).
 * children: se muestra entre la arena y las acciones (el cuadro de mensajes).
 * panel: si hay uno abierto (movimientos, objetos, equipo...) ocupa el sitio de las acciones;
 *   la zona de abajo mide siempre lo mismo para que la pantalla no salte al cambiar.
 * capture: animación de captura en curso ({ phase: "throw" | "caught" | "escape", ball, shakes }).
 * fx: animación del evento actual (ver battleEvents.js); weather: clima; effects: { player, enemy } efectos activos.
 * locked: el pokemon está cargando o recargando: el botón de luchar sigue sin elegir movimiento.
 * markMaxLevel: marcar en rojo los niveles en el máximo del jugador (no tiene sentido en PvP, que es a nivel 50).
 */
const Combat = ({ playerPokemon, enemyPokemon, onAttack, onRun, canExit = true, isPlayerTurn = true, buttons = [], markMaxLevel = true, runLabel = "Huir", capture = null, fx = null, weather = null, effects = null, locked = false, levelUp = null, panel = null, speech = null, speechSprite = null, trainerShow = null, onSkip = null, playerGone = false, children }) => {
    const handleAttack = () => {
        if (!isPlayerTurn) {
            return;
        }
        onAttack();
    }
    const RunIcon = runLabel === "Huir" ? Footprints : Flag;
    const extraCount = buttons.length + (canExit ? 1 : 0);
    // Clases de cada lado según la animación: quien ataca embiste, quien recibe tiembla, quien esquiva se aparta
    const sideClass = (side, pokemon) => {
        const classes = [];
        if (fx?.from === side && (fx.kind === "hit" || fx.kind === "miss")) classes.push("fx-attacking");
        if (fx?.side === side && (fx.kind === "hit" || fx.kind === "hurt")) classes.push("fx-hurt");
        if (fx?.side === side && fx.kind === "miss") classes.push("fx-dodge");
        if (pokemon && pokemon.hp === 0) classes.push("down");
        return classes.join(" ");
    };
    const fxFor = (side) => (fx?.side === side ? <BattleFx key={fx.key} fx={fx} /> : null);
    const effectChips = (e) => {
        if (!e) return null;
        const list = [
            e.confusion && "Confuso", e.trap && "Atrapado", e.leechSeed && "Drenadoras", e.yawn && "Somnoliento",
            e.ingrain && "Raíces", e.perish != null && `Canto mortal ${e.perish}`, e.charging && "Cargando",
            e.recharge && "Recargando", e.disabled && "Anulado", e.toxic && "Grave", e.curse && "Maldito",
            e.cantEscape && "Sin escape", e.attract && "Enamorado", e.lockOn && "En el punto de mira", e.rampage && "Desbocado",
            e.taunt && "Mofa", e.encore && `Otra vez: ${e.encore}`, e.torment && "Atormentado", e.destinyBond && "Mismo destino",
            e.grudge && "Legado", e.stockpile > 0 && `Reserva ${e.stockpile}`, e.uproar && "Alboroto", e.rage && "Furia",
        ].filter(Boolean);
        return list.length ? <div className="effect-chips">{list.map((t) => <span key={t} className="chip">{t}</span>)}</div> : null;
    };
    return (
        <>
            <section className="battle-arena">
                {/* El fondo de la zona, entero dentro de la arena (y su cielo de noche) */}
                <span className="battle-arena__bg" aria-hidden="true" />
                <span className="night-sky battle-arena__sky" aria-hidden="true" />
                {fx?.kind === "hit" && fx.critical && <span key={fx.key} className="arena-flash" aria-hidden="true" />}
                {weather && <div className={"weather-layer " + weather} aria-hidden="true" />}
                {levelUp && <StatGains key={levelUp.key} className="in-battle" pokemon={levelUp.pokemon} level={levelUp.level} stats={levelUp.stats} />}
                {weather && <span className="chip weather-chip">{WEATHER_LABELS[weather]}</span>}
                {speech &&
                    <button type="button" key={speech.text} className={"battle-speech" + (speech.story ? " story" : "") + (speechSprite ? " with-sprite" : "")} onClick={onSkip} aria-live="polite">
                        {speechSprite && <TrainerSprite sprite={speechSprite} size={64} className="battle-speech__sprite" />}
                        <strong>{speech.speaker}</strong>
                        <span>{speech.text}</span>
                        <small>Toca para continuar</small>
                    </button>}
                <div className={"battle-side enemy " + sideClass("enemy", enemyPokemon) + (capture ? ` capture-${capture.phase}` : "") + (trainerShow ? " trainer-on-stage" : "")}>
                    {capture && <CaptureFx {...capture} />}
                    {fxFor("enemy")}
                    {/* El entrenador en la arena (al entrar y al hablar): su pokemon espera detrás */}
                    {trainerShow && <div className="trainer-appear" key={trainerShow}><TrainerSprite sprite={trainerShow} size={120} /></div>}
                    <Pokemon data={enemyPokemon} isEnemy={true} isCombat={true} showPokeball={true} markMaxLevel={markMaxLevel} />
                    {effectChips(effects?.enemy)}
                </div>
                <div className={"battle-side player " + sideClass("player", playerPokemon) + (playerGone ? " gone" : "")}>
                    {fxFor("player")}
                    <Pokemon data={playerPokemon} isFront={false} isCombat={true} markMaxLevel={markMaxLevel} />
                    {effectChips(effects?.player)}
                </div>
            </section>
            {/* Tocar el mensaje pasa al siguiente */}
            <div className="battle-message-wrap" onClick={onSkip || undefined}>{children}</div>
            <div className="battle-controls">
            {panel ||
            <nav className={"battle-actions" + (extraCount ? "" : " solo") + (isPlayerTurn ? "" : " waiting")} aria-label="Acciones de combate"
                style={{ "--cols": extraCount > 2 ? 2 : 1 }}>
                {/* Luchar, la acción principal: grande a la izquierda; el resto, fichas a la derecha */}
                <button className="battle-action game-tile fight" onClick={handleAttack} disabled={!isPlayerTurn} aria-label="attack">
                    <span className="battle-action__icon game-tile__icon"><Swords size={26} aria-hidden="true" /></span>
                    <span className="battle-action__text">
                        <strong>{locked ? "Continuar" : "Luchar"}</strong>
                        <small>{locked ? "Sigue con su movimiento" : "Elige un movimiento"}</small>
                    </span>
                </button>
                {extraCount > 0 &&
                    <div className="battle-actions__more">
                        {buttons.map((button) => {
                            const Icon = button.icon;
                            return (
                                <button key={button.name} className={"battle-action game-tile " + (button.tone || "")} disabled={!isPlayerTurn}
                                    onClick={() => isPlayerTurn && button.onClick(playerPokemon, enemyPokemon)} aria-label={button.name}>
                                    <span className="battle-action__icon game-tile__icon">{Icon ? <Icon size={20} aria-hidden="true" /> : <img src={button.image} alt="" />}</span>
                                    <span className="battle-action__text">
                                        <strong>{button.name}</strong>
                                        {button.hint && <small>{button.hint}</small>}
                                    </span>
                                </button>
                            );
                        })}
                        {canExit &&
                            <button className="battle-action game-tile run" onClick={() => isPlayerTurn && onRun?.()} disabled={!isPlayerTurn} aria-label={runLabel === "Huir" ? "run" : runLabel}>
                                <span className="battle-action__icon game-tile__icon"><RunIcon size={20} aria-hidden="true" /></span>
                                <span className="battle-action__text">
                                    <strong>{runLabel}</strong>
                                    <small>{runLabel === "Huir" ? "Escapar del combate" : "Darlo por perdido"}</small>
                                </span>
                            </button>}
                    </div>}
            </nav>
            }
            </div>
        </>
    )
}

export default Combat;

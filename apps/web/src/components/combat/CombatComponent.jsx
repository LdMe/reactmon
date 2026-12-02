import { Swords, Footprints, Flag } from "lucide-react";
import Pokemon from '../pokemon/PokemonComponent';
import CaptureFx from './CaptureFx';
import './Combat.css';

/**
 * Arena de combate (rival arriba a la derecha, jugador abajo a la izquierda) y barra de acciones.
 * buttons: acciones extra [{ name, onClick, icon, tone }] (capturar, objetos...).
 * runLabel: texto del botón de salir ("Huir" o "Rendirse" en PvP).
 * children: se muestra entre la arena y las acciones (el cuadro de mensajes).
 * capture: animación de captura en curso ({ phase: "throw" | "caught" | "escape", ball, shakes }).
 * markMaxLevel: marcar en rojo los niveles en el máximo del jugador (no tiene sentido en PvP, que es a nivel 50).
 */
const Combat = ({ playerPokemon, enemyPokemon, onAttack, onRun, canExit = true, isPlayerTurn = true, buttons = [], markMaxLevel = true, runLabel = "Huir", capture = null, children }) => {
    const handleAttack = () => {
        if (!isPlayerTurn) {
            return;
        }
        onAttack();
    }
    const RunIcon = runLabel === "Huir" ? Footprints : Flag;
    return (
        <>
            <section className="battle-arena">
                <div className={"battle-side enemy" + (capture ? ` capture-${capture.phase}` : "")}>
                    {capture && <CaptureFx {...capture} />}
                    <Pokemon data={enemyPokemon} isEnemy={true} isCombat={true} showPokeball={true} markMaxLevel={markMaxLevel} />
                </div>
                <div className="battle-side player">
                    <Pokemon data={playerPokemon} isFront={false} isCombat={true} markMaxLevel={markMaxLevel} />
                </div>
            </section>
            {children}
            <nav className={"battle-actions" + (isPlayerTurn ? "" : " waiting")} aria-label="Acciones de combate">
                <button className="battle-action fight" onClick={handleAttack} disabled={!isPlayerTurn} aria-label="attack">
                    <Swords size={22} aria-hidden="true" /> <span>Luchar</span>
                </button>
                {buttons.map((button) => {
                    const Icon = button.icon;
                    return (
                        <button key={button.name} className={"battle-action " + (button.tone || "")} disabled={!isPlayerTurn}
                            onClick={() => isPlayerTurn && button.onClick(playerPokemon, enemyPokemon)} aria-label={button.name}>
                            {Icon ? <Icon size={22} aria-hidden="true" /> : <img src={button.image} alt="" />}
                            <span>{button.name}</span>
                        </button>
                    );
                })}
                {canExit &&
                    <button className="battle-action run" onClick={() => isPlayerTurn && onRun?.()} disabled={!isPlayerTurn} aria-label={runLabel === "Huir" ? "run" : runLabel}>
                        <RunIcon size={22} aria-hidden="true" /> <span>{runLabel}</span>
                    </button>
                }
            </nav>
        </>
    )
}

export default Combat;

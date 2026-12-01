/**
 * Eventos de combate que devuelve el servidor (contra la máquina y PvP):
 * texto para el jugador y reproducción paso a paso.
 */

export const EVENT_DELAY = 900;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const describeEvent = (e) => {
    switch (e.type) {
        case "move": {
            let text = `${e.pokemon} usa ${e.move}.`;
            if (e.missed) return `${text} ¡Pero falla!`;
            if (e.noEffect) return `${text} No tiene ningún efecto.`;
            if (e.critical) text += " ¡Golpe crítico!";
            if (e.effectiveness === 0) text += " No afecta al rival...";
            else if (e.effectiveness > 1) text += " ¡Es muy eficaz!";
            else if (e.effectiveness < 1) text += " No es muy eficaz...";
            return text;
        }
        case "faint": return `${e.pokemon} se ha debilitado.`;
        case "level-up": return `${e.pokemon} sube al nivel ${e.level}.`;
        case "evolve": return `¡${e.from} ha evolucionado en ${e.to}!`;
        case "enemy-switch": return `El rival saca a ${e.pokemon}.`;
        case "next-trainer": return `${e.trainer} saca a ${e.pokemon}.`;
        case "swap":
            return e.side === "enemy"
                ? `${e.username || "El rival"} saca a ${e.pokemon}.`
                : `¡Adelante, ${e.pokemon}!`;
        case "captured": return `¡Has capturado a ${e.pokemon}!`;
        case "escaped": return `${e.pokemon} se ha escapado.`;
        case "fled": return "Has huido.";
        case "surrender": return e.side === "player" ? "Te has rendido." : `${e.username} se ha rendido.`;
        case "disconnected": return e.side === "player" ? "Te has desconectado." : `${e.username} se ha desconectado.`;
        case "won": return "¡Has ganado el combate!";
        case "lost":
            if (e.reason === "surrender") return "Has perdido por rendición.";
            if (e.reason === "disconnected") return "Has perdido por desconexión.";
            return "Tus pokemons se han debilitado.";
        default: return "";
    }
};

/**
 * Reproduce los eventos uno a uno: actualiza la vida y los cambios de pokemon de `view`
 * ({ player, enemy }) y muestra cada mensaje.
 * `findPokemon(side, name)` devuelve el pokemon que entra en un cambio (del estado final).
 */
export const replayEvents = async (events, { view, setView, setMessage, findPokemon }) => {
    let current = view;
    for (const event of events) {
        if (event.type === "move") {
            const target = event.side === "player" ? "enemy" : "player";
            current = { ...current, [target]: { ...current[target], hp: event.targetHp } };
            setView(current);
        }
        if (event.type === "swap") {
            const next = findPokemon(event.side, event.pokemon);
            if (next) {
                const side = event.side === "enemy" ? "enemy" : "player";
                current = { ...current, [side]: next };
                setView(current);
            }
        }
        const text = describeEvent(event);
        if (text) {
            setMessage(text);
            await sleep(EVENT_DELAY);
        }
    }
};

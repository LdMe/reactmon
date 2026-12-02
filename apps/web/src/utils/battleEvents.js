/**
 * Eventos de combate que devuelve el servidor (contra la máquina y PvP):
 * texto para el jugador y reproducción paso a paso.
 */

export const EVENT_DELAY = 900;

// Animación de captura (ver .capture-fx en Combat.css): vuelo + absorción, caída y un balanceo por `shakes`
export const CAPTURE_TIMING = { throw: 900, drop: 450, shake: 700 };
const captureDuration = (shakes) => CAPTURE_TIMING.throw + CAPTURE_TIMING.drop + shakes * CAPTURE_TIMING.shake + 250;
const CAUGHT_DELAY = 1600;

export const STATUS_NAMES = {
    burn: { label: "quemado", short: "QUE" },
    poison: { label: "envenenado", short: "ENV" },
    paralysis: { label: "paralizado", short: "PAR" },
    sleep: { label: "dormido", short: "DOR" },
    freeze: { label: "congelado", short: "CON" },
};
const STAT_NAMES = {
    attack: "ataque",
    defense: "defensa",
    spAttack: "ataque especial",
    spDefense: "defensa especial",
    speed: "velocidad",
    accuracy: "precisión",
    evasion: "evasión",
};
const CANT_MOVE = {
    sleep: "está dormido",
    freeze: "está congelado",
    paralysis: "está paralizado y no se puede mover",
};
const describeStat = ({ pokemon, stat, change }) => {
    const name = STAT_NAMES[stat] || stat;
    if (change === 0) return `La ${name} de ${pokemon} no puede cambiar más.`;
    const amount = Math.abs(change) > 1 ? " mucho" : "";
    return `La ${name} de ${pokemon} ${change > 0 ? "sube" : "baja"}${amount}.`;
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const describeEvent = (e) => {
    switch (e.type) {
        case "move": {
            let text = `${e.pokemon} usa ${e.moveLabel || e.move}.`;
            if (e.missed) return `${text} ¡Pero falla!`;
            if (e.noEffect) return `${text} No tiene ningún efecto.`;
            if (e.critical) text += " ¡Golpe crítico!";
            if (e.effectiveness === 0) text += " No afecta al rival...";
            else if (e.effectiveness > 1) text += " ¡Es muy eficaz!";
            else if (e.effectiveness < 1) text += " No es muy eficaz...";
            return text;
        }
        case "faint": return `${e.pokemon} se ha debilitado.`;
        case "status": return `¡${e.pokemon} está ${STATUS_NAMES[e.status]?.label || e.status}!`;
        case "stat": return describeStat(e);
        case "cant-move": return `${e.pokemon} ${CANT_MOVE[e.reason] || "no se puede mover"}.`;
        case "wake": return `${e.pokemon} se ha despertado.`;
        case "thaw": return `${e.pokemon} se ha descongelado.`;
        case "residual": return `${e.pokemon} sufre por estar ${STATUS_NAMES[e.status]?.label || e.status}.`;
        case "heal": return `${e.pokemon} recupera ${e.amount} PS.`;
        case "recoil": return `${e.pokemon} se hace daño con el retroceso.`;
        case "xp": return `${e.pokemon} gana ${e.amount} puntos de experiencia.`;
        case "level-up": return `${e.pokemon} sube al nivel ${e.level}.`;
        case "learn-move": return `${e.pokemon} quiere aprender ${e.moveLabel || e.move}. Decide en el mapa qué movimiento olvidar.`;
        case "evolve": return `¡${e.from} ha evolucionado en ${e.to}!`;
        case "enemy-switch": return `El rival saca a ${e.pokemon}.`;
        case "next-trainer": return `${e.trainer} saca a ${e.pokemon}.`;
        case "swap":
            return e.side === "enemy"
                ? `${e.username || "El rival"} saca a ${e.pokemon}.`
                : `¡Adelante, ${e.pokemon}!`;
        case "throw": return `¡Lanzas una ${e.ballName}!`;
        case "break-free": return `¡${e.pokemon} se ha escapado de la ball!`;
        case "captured": return `¡Has capturado a ${e.pokemon}!`;
        case "item":
            if (e.revived) return `Usas ${e.itemName}: ${e.pokemon} vuelve a estar en pie.`;
            if (e.cured) return `Usas ${e.itemName}: ${e.pokemon} ya no tiene ningún estado alterado.`;
            return `Usas ${e.itemName}: ${e.pokemon} recupera ${e.amount} PS.`;
        case "money": return e.gym ? `¡Premio del gimnasio: ${e.amount} monedas!` : `Ganas ${e.amount} monedas.`;
        case "badge": return `¡Has conseguido la medalla del gimnasio ${e.gym}!`;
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
    for (const [index, event] of events.entries()) {
        // La ball rota desaparece en cuanto pasa el siguiente evento
        if (current.capture?.phase === "escape") {
            current = { ...current, capture: null };
            setView(current);
        }
        // Captura: lanzar (con los balanceos que vendrán), capturado o escapado
        if (event.type === "throw") {
            const result = events[index + 1];
            const shakes = result?.shakes ?? 0;
            current = { ...current, capture: { phase: "throw", ball: event.ball, shakes } };
            setView(current);
            setMessage(describeEvent(event));
            await sleep(captureDuration(shakes));
            continue;
        }
        if (event.type === "captured" || event.type === "break-free") {
            const phase = event.type === "captured" ? "caught" : "escape";
            current = { ...current, capture: { ...current.capture, phase } };
            setView(current);
            setMessage(describeEvent(event));
            await sleep(phase === "caught" ? CAUGHT_DELAY : EVENT_DELAY);
            continue;
        }
        if (event.type === "move") {
            const target = event.side === "player" ? "enemy" : "player";
            current = { ...current, [target]: { ...current[target], hp: event.targetHp } };
            setView(current);
        }
        // Eventos que cambian la vida o el estado del propio pokemon afectado
        if (["residual", "heal", "recoil"].includes(event.type)) {
            current = { ...current, [event.side]: { ...current[event.side], hp: event.hp } };
            setView(current);
        }
        // Objeto usado sobre el pokemon que está luchando
        if (event.type === "item" && event.active) {
            const changes = event.cured || event.revived ? { status: null } : {};
            if (event.hp !== undefined) changes.hp = event.hp;
            current = { ...current, player: { ...current.player, ...changes } };
            setView(current);
        }
        if (event.type === "status") {
            current = { ...current, [event.side]: { ...current[event.side], status: event.status } };
            setView(current);
        }
        if (event.type === "wake" || event.type === "thaw") {
            current = { ...current, [event.side]: { ...current[event.side], status: null } };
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

import { typeLabel } from "./types";
/**
 * Eventos de combate que devuelve el servidor (contra la máquina y PvP):
 * texto para el jugador, animaciones y reproducción paso a paso.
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
    flinch: "retrocede y no se mueve",
    recharge: "necesita recuperarse",
    attract: "está enamorado y no ataca",
    truant: "está holgazaneando",
};
/** No puede usar el movimiento elegido (Anulación, Mofa, Tormento...). */
const RESTRICTED = {
    disabled: (e) => `${e.pokemon} no puede usar ${e.move}: está anulado.`,
    taunt: (e) => `${e.pokemon} no puede usar ${e.move} por la Mofa.`,
    torment: (e) => `${e.pokemon} no puede usar ${e.move} dos veces seguidas por el Tormento.`,
    encore: (e) => `${e.pokemon} solo puede repetir su último movimiento.`,
};
const WEATHER = {
    rain: { start: "¡Empieza a llover!", end: "Ha dejado de llover." },
    sun: { start: "¡El sol pega con fuerza!", end: "El sol vuelve a la normalidad." },
    sandstorm: { start: "¡Se levanta una tormenta de arena!", end: "La tormenta de arena amaina." },
    hail: { start: "¡Empieza a granizar!", end: "Ha dejado de granizar." },
};
export const WEATHER_LABELS = { rain: "Lluvia", sun: "Sol intenso", sandstorm: "Tormenta de arena", hail: "Granizo" };
const SCREENS = { reflect: "Reflejo", lightScreen: "Pantalla de luz", safeguard: "Velo sagrado", mist: "Neblina", uproar: "El alboroto" };
const whose = (side) => (side === "player" ? "tu equipo" : "el equipo rival");

const MASCULINE_STATS = ["attack", "spAttack"];
const describeStat = ({ pokemon, stat, change }) => {
    const name = `${MASCULINE_STATS.includes(stat) ? "El" : "La"} ${STAT_NAMES[stat] || stat}`;
    if (change === 0) return `${name} de ${pokemon} no puede cambiar más.`;
    const amount = Math.abs(change) > 1 ? " mucho" : "";
    return `${name} de ${pokemon} ${change > 0 ? "sube" : "baja"}${amount}.`;
};

const describeVolatile = (e) => {
    const p = e.pokemon;
    switch (e.effect) {
        case "confusion": return e.end ? `${p} ya no está confuso.` : `¡${p} está confuso!`;
        case "trap": return e.end ? `${p} se ha liberado.` : `¡${p} ha quedado atrapado por ${e.move}!`;
        case "leech-seed": return `¡${p} ha sido infectado por las Drenadoras!`;
        case "yawn": return `${p} tiene sueño...`;
        case "nightmare": return `¡${p} tiene pesadillas!`;
        case "ingrain": return `${p} ha echado raíces.`;
        case "perish": return e.count === 3 ? `¡${p} caerá debilitado en 3 turnos!` : e.count > 0 ? `Cuenta atrás de ${p}: ${e.count}.` : "";
        case "disable": return e.end ? `${e.move} de ${p} ya no está anulado.` : `¡${e.move} de ${p} ha sido anulado!`;
        case "identified": return `¡${p} ha sido identificado!`;
        case "focus-energy": return `¡${p} se está concentrando!`;
        case "curse": return `¡${cap(e.by) || "El rival"} ha lanzado una maldición sobre ${p}!`;
        case "cant-escape": return `¡${p} ya no puede escapar!`;
        case "lock-on": return `¡${p} tiene a ${cap(e.target)} en el punto de mira!`;
        case "attract": return e.active ? `${p} está enamorado.` : `¡${p} se ha enamorado!`;
        case "taunt": return e.end ? `${p} ya no está pendiente de la Mofa.` : `¡${p} ha caído en la Mofa!`;
        case "encore": return e.end ? `${p} ya no tiene que repetir su movimiento.` : `¡${p} tiene que repetir ${e.move}!`;
        case "torment": return `¡${p} está atormentado!`;
        case "destiny-bond": return `¡${p} quiere llevarse a su rival consigo!`;
        case "grudge": return `¡${p} guarda rencor a su rival!`;
        default: return "";
    }
};

const XP_SEGMENT_DELAY = 700;
const LEVEL_UP_DELAY = 2200; // lo que se ve la tabla de estadísticas al subir de nivel // lo que tarda en llenarse cada tramo de la barra (ver .xp-bar en Pokemon.scss)
/** ¿El evento es del pokemon que se ve en el campo? */
const isActive = (pokemon, event) => Boolean(pokemon) && (event.id ? String(pokemon._id) === event.id : pokemon.name === event.pokemon);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Espera que se puede saltar: tocar el mensaje o el bocadillo llama a skipWait() y se pasa
 * al siguiente evento sin esperar. skipWait devuelve si había algo esperando.
 */
let skipCurrent = null;
export const skipWait = () => {
    if (!skipCurrent) return false;
    skipCurrent();
    return true;
};
const pause = (ms) => new Promise((resolve) => {
    const done = () => {
        clearTimeout(timer);
        if (skipCurrent === done) skipCurrent = null;
        resolve();
    };
    const timer = setTimeout(done, ms);
    skipCurrent = done;
});
/** Lo que se tarda en leer una frase de un personaje (entre 2,5 y 9 segundos). */
export const readingTime = (text) => Math.min(9000, Math.max(2500, 1200 + String(text || "").length * 45));

/** "charmander" -> "Charmander" (los nombres de PokeAPI van en minúsculas y con guiones). */
export const cap = (name) => (typeof name === "string" && name
    ? name.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
    : name);
const NAME_FIELDS = ["pokemon", "target", "from", "to"];

export const describeEvent = (raw) => {
    const e = { ...raw };
    for (const key of NAME_FIELDS) if (e[key]) e[key] = cap(e[key]);
    switch (e.type) {
        case "move": {
            let text = `${e.pokemon} usa ${e.moveLabel || e.move}.`;
            if (e.missed) return `${text} ¡Pero falla!`;
            if (e.failed) return `${text} ¡Pero ha fallado!`;
            if (e.future) return text;
            if (e.noEffect) return `${text} No tiene ningún efecto.`;
            if (e.ohko) return `${text} ¡Fulminado!`;
            if (e.magnitude) text += ` ¡Magnitud ${e.magnitude}!`;
            if (e.critical) text += " ¡Golpe crítico!";
            if (e.effectiveness === 0) text += " No afecta al rival...";
            else if (e.effectiveness > 1) text += " ¡Es muy eficaz!";
            else if (e.effectiveness < 1) text += " No es muy eficaz...";
            if (e.hits > 1) text += ` ¡${e.hits} golpes!`;
            return text;
        }
        case "faint": return `${e.pokemon} se ha debilitado.`;
        case "learn": return `¡${cap(e.pokemon)} ha aprendido ${e.move}!` + (e.forgot ? ` (ha olvidado ${e.forgot})` : "");
        case "calls": return `${e.pokemon} usa ${e.move}... ¡y sale ${e.called}!`;
        case "mimic": return `¡${e.pokemon} ha copiado ${e.copied}!`;
        case "conversion": return `¡${e.pokemon} ahora es de tipo ${typeLabel(e.newType)}!`;
        case "bide": return e.phase === "start" ? `¡${e.pokemon} está aguantando!` : e.phase === "store" ? `${e.pokemon} sigue aguantando...` : `¡${e.pokemon} devuelve el daño!`;
        case "status": return e.badly ? `¡${e.pokemon} está gravemente envenenado!` : `¡${e.pokemon} está ${STATUS_NAMES[e.status]?.label || e.status}!`;
        case "asleep": return `${e.pokemon} está dormido...`;
        case "braced": return `¡${e.pokemon} se prepara para aguantar!`;
        case "heal-bell": return `¡${e.move} cura los problemas de estado de ${whose(e.side)}!`;
        case "status-cured": return e.bond ? `¡${e.pokemon} se sacude el problema de estado para que no te preocupes!` : `${e.pokemon} ya no tiene problemas de estado.`;
        case "crash": return `¡${e.pokemon} ha fallado y se ha estrellado!`;
        case "crash-damage": return "";
        case "foresee": return `¡${e.pokemon} ha previsto un ataque!`;
        case "future-hit": return `¡${e.pokemon} recibe el ataque de ${e.move}!`;
        case "fatigue": return `${e.pokemon} está agotado.`;
        case "curse-cost": return `${e.pokemon} sacrifica parte de su vida.`;
        case "curse-damage": return `${e.pokemon} sufre por la maldición.`;
        case "rapid-spin": return `¡${e.pokemon} se ha liberado con su Giro rápido!`;
        case "spite": return `¡${e.move} de ${e.pokemon} pierde ${e.amount} PP!`;
        case "destiny-bond": return `¡${e.pokemon} se ha debilitado por el Mismo destino de ${cap(e.by)}!`;
        case "grudge": return `¡${e.move} de ${e.pokemon} se queda sin PP por el Legado!`;
        case "stockpile": return `¡${e.pokemon} ha reservado energía! (${e.count})`;
        case "wish": return `¡${e.pokemon} ha pedido un deseo!`;
        case "wish-granted": return `¡Se cumple el deseo de ${e.pokemon}!`;
        case "psych-up": return `¡${e.pokemon} ha copiado los cambios de estadísticas de ${e.target}!`;
        case "baton-pass": return `¡${e.pokemon} pasa el relevo!`;
        case "spikes": return `¡Hay púas esparcidas alrededor de ${whose(e.side)}!`;
        case "spikes-damage": return `¡Las púas hieren a ${e.pokemon}!`;
        case "item-stolen": return `¡${e.pokemon} le ha robado ${e.itemName || "su objeto"} a ${e.from}!`;
        case "knocked-off": return `¡${e.pokemon} ha perdido ${e.itemName || "su objeto"}!`;
        case "trick": return `¡${e.pokemon} intercambia objetos con ${e.target}!${e.gotName ? ` Ahora lleva ${e.gotName}.` : ""}`;
        case "recycle": return `¡${e.pokemon} ha recuperado ${e.itemName || "su objeto"}!`;
        case "pay-day": return "¡Hay monedas por el suelo!";
        case "rage": return `¡La furia de ${e.pokemon} aumenta!`;
        case "uproar": return e.end ? `${e.pokemon} se ha calmado.` : `¡${e.pokemon} ha montado un alboroto!`;
        case "focus": return `¡${e.pokemon} se está concentrando!`;
        case "focus-lost": return `¡${e.pokemon} ha perdido la concentración y no se mueve!`;
        case "pursuit": return `¡${e.pokemon} persigue a ${e.target}, que se retira!`;
        case "stat": return describeStat(e);
        case "cant-move":
            if (RESTRICTED[e.reason]) return RESTRICTED[e.reason](e);
            return `${e.pokemon} ${CANT_MOVE[e.reason] || "no se puede mover"}.`;
        case "wake": return `${e.pokemon} se ha despertado.`;
        case "thaw": return `${e.pokemon} se ha descongelado.`;
        case "residual": return `${e.pokemon} sufre por estar ${e.badly ? "gravemente envenenado" : STATUS_NAMES[e.status]?.label || e.status}.`;
        case "heal":
            if (e.reason === "leech-seed") return "";
            if (e.reason === "ingrain") return `${e.pokemon} absorbe nutrientes con sus raíces.`;
            if (e.reason === "leftovers") return `${e.pokemon} recupera un poco de vida con sus Restos.`;
            if (e.reason === "ability") return `${e.pokemon} recupera ${e.amount} PS.`;
            if (e.reason === "wish") return "";
            return `${e.pokemon} recupera ${e.amount} PS.`;
        case "recoil": return e.item ? `${e.pokemon} pierde algo de vida por la ${e.itemName || "Vidasfera"}.` : `${e.pokemon} se hace daño con el retroceso.`;
        case "item-used":
            if (e.cured) return `¡${e.pokemon} se come su ${e.itemName || "baya"} y se cura!`;
            return `¡${e.pokemon} se come su ${e.itemName || "baya"} y recupera ${e.amount} PS!`;
        case "item-activated": return `¡La ${e.itemName || "Garra Rápida"} de ${e.pokemon} le deja moverse primero!`;
        case "endure": return e.by === "bond" ? `¡${e.pokemon} aguanta el golpe! No quería decepcionarte.` : e.by === "move" ? `¡${e.pokemon} aguanta el golpe!` : e.by === "item" ? `¡${e.pokemon} aguanta el golpe gracias a su ${e.itemName || "Banda Focus"}!` : `¡${e.pokemon} aguanta el golpe gracias a ${e.abilityLabel || "su habilidad"}!`;
        case "ability":
            if (e.traced) return `[${e.abilityLabel || e.ability} de ${e.pokemon}] ¡Copia ${e.tracedLabel || e.traced}!`;
            return `[${e.abilityLabel || e.ability} de ${e.pokemon}]`;
        case "rough-skin": return `${e.pokemon} se hiere con la Piel Tosca.`;
        case "ooze-damage": return `¡${e.pokemon} ha absorbido lodo líquido!`;
        case "pickup": return `¡${cap(e.pokemon)} ha encontrado ${e.itemName || e.item}! Va a la mochila.`;
        case "substitute":
            if (e.phase === "make") return `¡${e.pokemon} ha creado un sustituto!`;
            if (e.phase === "broken") return `¡El sustituto de ${e.pokemon} se ha roto!`;
            return `El sustituto recibe el golpe en lugar de ${e.pokemon}.`;
        case "transform": return `¡${e.pokemon} se ha transformado en ${cap(e.into)}!`;
        case "equip": return `${cap(e.pokemon)} lleva ahora ${e.itemName}.${e.previous ? ` ${e.previous} vuelve a la mochila.` : ""}`;
        case "volatile": return describeVolatile(e);
        case "confusion-hurt": return "¡Está tan confuso que se hiere a sí mismo!";
        case "trap-damage": return `${e.pokemon} sufre el daño de ${e.move}.`;
        case "leech": return `Las Drenadoras quitan PS a ${e.pokemon}.`;
        case "nightmare-damage": return `${e.pokemon} sufre una pesadilla.`;
        case "weather-damage": return e.weather === "hail" ? `El granizo golpea a ${e.pokemon}.` : `La tormenta de arena golpea a ${e.pokemon}.`;
        case "charge": return `¡${e.pokemon} ${e.text}!`;
        case "protect": return `¡${e.pokemon} se protege!`;
        case "protected": return `${e.pokemon} usa ${e.moveLabel}. ¡${e.target} se ha protegido!`;
        case "weather": return (e.end ? WEATHER[e.weather]?.end : WEATHER[e.weather]?.start) || "";
        case "screen": return e.end ? `${SCREENS[e.screen]} de ${whose(e.side)} se ha agotado.` : `¡${SCREENS[e.screen]} protege a ${whose(e.side)}!`;
        case "blocked": return e.reason === "ability" ? `¡${e.abilityLabel || "Su habilidad"} protege a ${e.pokemon}!` : `¡${SCREENS[e.reason] || "Algo"} protege a ${e.pokemon}!`;
        case "haze": return "¡Se han anulado todos los cambios de estadísticas!";
        case "rest": return `¡${e.pokemon} se ha dormido y ha recuperado toda su salud!`;
        case "splash": return "¡Pero no ha pasado nada!";
        case "belly-drum": return `¡${e.pokemon} pierde la mitad de sus PS y maximiza su ataque!`;
        case "pain-split": return "¡Comparten el dolor!";
        case "flee": return `${e.pokemon} usa ${e.move}.`;
        case "xp": return e.share ? `${e.pokemon} gana ${e.amount} puntos de experiencia gracias a Repartir Exp.` : `${e.pokemon} gana ${e.amount} puntos de experiencia.`;
        case "level-up": return `${e.pokemon} sube al nivel ${e.level}.`;
        case "learn-move": return `${e.pokemon} quiere aprender ${e.moveLabel || e.move}, pero ya sabe cuatro movimientos.`;
        case "evolve": return `¡${e.from} ha evolucionado en ${e.to}!`;
        case "enemy-switch": return `El rival saca a ${e.pokemon}.`;
        case "choose-next":
            if (e.side === "enemy") return `${e.username || "El rival"} está eligiendo su siguiente pokemon...`;
            return e.baton ? "¿A quién le pasas el relevo?" : "¿Qué pokemon vas a sacar?";
        case "trainer-intro": return `¡${e.trainer} quiere luchar!`;
        case "next-trainer": return e.streak ? `¡Racha de ${e.streak}! ${e.trainer} saca a ${e.pokemon}.` : `${e.trainer} saca a ${e.pokemon}.`;
        case "hatch": return `¡Un huevo ha eclosionado: es ${e.pokemon}${e.shiny ? " ¡y es shiny!" : "!"}${e.grade ? ` (calidad ${e.grade})` : ""}`;
        case "vitamin": return `${e.pokemon} toma ${e.itemName}: su multiplicador pasa de ×${e.from.toFixed(2).replace(".", ",")} a ×${e.to.toFixed(2).replace(".", ",")}.`;
        case "champion": return e.times > 1 ? `¡Vuelves a ser campeón de la Liga! (${e.times} veces)` : "¡Eres el nuevo campeón de la Liga Pokémon!";
        case "tower-end": return `Fin de la racha en la Torre: ${e.streak} entrenadores (récord: ${e.record}).`;
        case "swap":
            return e.side === "enemy"
                ? `${e.username || "El rival"} saca a ${e.pokemon}.`
                : `¡Adelante, ${e.pokemon}!`;
        case "throw": return `¡Lanzas una ${e.ballName}!`;
        case "break-free": return `¡${e.pokemon} se ha escapado de la ball!`;
        case "captured": return e.where === "pc" ? `¡Has capturado a ${e.pokemon}! Como tu equipo está lleno, lo envías al PC.` : `¡Has capturado a ${e.pokemon}!`;
        case "item":
            if (e.revived) return `Usas ${e.itemName}: ${e.pokemon} vuelve a estar en pie.`;
            if (e.pp) return `Usas ${e.itemName}: ${e.pokemon} recupera ${e.pp} PP.`;
            if (e.cured && e.amount) return `Usas ${e.itemName}: ${e.pokemon} recupera ${e.amount} PS y ya no tiene ningún estado alterado.`;
            if (e.cured) return `Usas ${e.itemName}: ${e.pokemon} ya no tiene ningún estado alterado.`;
            return `Usas ${e.itemName}: ${e.pokemon} recupera ${e.amount} PS.`;
        case "money": return e.payDay ? `¡Recoges ${e.amount} monedas de Día de pago!` : e.domain ? `¡Premio por ganar el reto: ${e.amount} monedas!` : e.gym ? `¡Premio del gimnasio: ${e.amount} monedas!` : e.rival ? `¡Premio por ganar a tu rival: ${e.amount} monedas!` : e.villain ? `¡Recompensa por echar al Equipo Ocaso: ${e.amount} monedas!` : `Ganas ${e.amount} monedas.`;
        case "villain-progress": return e.done < e.total ? `Quedan ${e.total - e.done} miembro${e.total - e.done === 1 ? "" : "s"} del Equipo Ocaso en la zona.` : "";
        case "story": return e.text;
        case "domain-won": return `¡Has echado a ${e.defender} del ${e.gym}!${e.reserved ? ` Tienes ${e.minutes} min para dejar a tus defensores.` : ""}${e.money ? "" : " Hoy ya habías cobrado contra este jugador."}`;
        case "domain-defended": return `${e.defender} sigue defendiendo el ${e.gym}. Podrás volver a retarle dentro de ${e.minutes} min.`;
        case "domain-stake-won": return `¡${cap(e.pokemon)} es tuyo: has ganado la apuesta!${e.where === "pc" ? " Lo tienes en el PC." : ""}`;
        case "domain-stake-lost": return `Has perdido la apuesta: ${cap(e.pokemon)} se va con ${e.defender}.`;
        case "badge": return `¡Has conseguido la medalla del gimnasio ${e.gym}!`;
        case "max-level": return `¡Tu nivel máximo sube de ${e.from} a ${e.to}!`;
        case "max-level-kept": return `Este gimnasio no sube tu nivel máximo: sigue en ${e.level}. ¡Pero la medalla es tuya!`;
        case "reward-item": return `¡Premio: ${e.quantity > 1 ? `${e.quantity} × ` : ""}${e.name}!`;
        case "reward-pokemon": return `¡Te regalan un ${cap(e.name)} de nivel ${e.level}!${e.where === "pc" ? " Lo tienes en el PC." : ""}`;
        case "leader-says": return `${e.leader}: «${e.text}»`;
        case "mission": return `¡Misión completada: ${e.title}!`;
        case "pack": return `¡Consigues un ${e.name}! Ábrelo en la mochila.`;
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

/** Eventos en los que cambia la vida del pokemon de `side` (llevan `hp`). */
const HP_EVENTS = ["residual", "heal", "recoil", "confusion-hurt", "trap-damage", "leech", "nightmare-damage", "weather-damage", "rest", "belly-drum", "item-used", "substitute",
    "crash-damage", "future-hit", "curse-cost", "curse-damage", "spikes-damage", "rough-skin", "ooze-damage"];
const DAMAGE_EVENTS = ["residual", "recoil", "confusion-hurt", "trap-damage", "leech", "nightmare-damage", "weather-damage", "crash-damage", "future-hit", "curse-cost", "curse-damage", "spikes-damage", "rough-skin", "ooze-damage"];

/**
 * Animación de un evento (ver BattleFx.jsx): { kind, side, type?, ... } o null.
 * `side` es el pokemon sobre el que se dibuja.
 */
const fxFor = (e) => {
    const target = e.side === "player" ? "enemy" : "player";
    switch (e.type) {
        case "move":
            if (e.missed) return { kind: "miss", side: target, from: e.side };
            if (e.damage > 0 || e.ohko) {
                return { kind: "hit", side: target, from: e.side, type: e.moveType || "normal",
                    critical: e.critical, strong: e.effectiveness > 1, weak: e.effectiveness < 1, hits: e.hits || 1 };
            }
            return e.noEffect ? null : { kind: "cast", side: e.side, type: e.moveType || "normal" };
        case "charge": return { kind: "charge", side: e.side, type: e.moveType || "normal" };
        case "stat": return e.change ? { kind: e.change > 0 ? "stat-up" : "stat-down", side: e.side } : null;
        case "status": return { kind: "status", side: e.side, status: e.status };
        case "heal": case "rest": return { kind: "heal", side: e.side };
        case "faint": return { kind: "faint", side: e.side };
        case "protect": return { kind: "protect", side: e.side };
        case "protected": return { kind: "protect", side: target };
        case "volatile": return e.end ? null : { kind: "status", side: e.side, status: e.effect };
        case "leech": return { kind: "drain", side: e.side };
        default:
            if (DAMAGE_EVENTS.includes(e.type)) return { kind: "hurt", side: e.side };
            return null;
    }
};

/**
 * Reproduce los eventos uno a uno: actualiza la vida, el estado, el clima y los cambios de pokemon
 * de `view` ({ player, enemy, weather }) y muestra cada mensaje con su animación (`view.fx`).
 * `findPokemon(side, event)` devuelve el pokemon que entra en un cambio (del estado final), por su id o su
 * posición si el evento la trae (dos de la misma especie no se confunden) o, si no, por su nombre.
 * onEvolve(event, player) y onLearnMove(event): la reproducción se para hasta que el jugador cierra la
 * ventana de evolución o decide qué movimiento olvidar. onEvolve devuelve el pokemon ya evolucionado:
 * si es el que está luchando, se ve con su nuevo aspecto desde ese momento.
 */
export const replayEvents = async (events, { view, setView, setMessage, findPokemon, setSpeech = null, onEvolve = null, onLearnMove = null }) => {
    let current = view;
    const update = (changes) => {
        current = { ...current, ...changes };
        setView(current);
    };
    const setSide = (side, changes) => update({ [side]: { ...current[side], ...changes } });
    let fxKey = 0;
    for (const [index, event] of events.entries()) {
        // La ball rota desaparece en cuanto pasa el siguiente evento
        if (current.capture?.phase === "escape") update({ capture: null });
        // Captura: lanzar (con los balanceos que vendrán), capturado o escapado
        if (event.type === "throw") {
            const result = events[index + 1];
            const shakes = result?.shakes ?? 0;
            update({ capture: { phase: "throw", ball: event.ball, shakes }, fx: null });
            setMessage(describeEvent(event));
            await sleep(captureDuration(shakes));
            continue;
        }
        if (event.type === "captured" || event.type === "break-free") {
            const phase = event.type === "captured" ? "caught" : "escape";
            update({ capture: { ...current.capture, phase } });
            setMessage(describeEvent(event));
            await pause(phase === "caught" ? CAUGHT_DELAY : EVENT_DELAY);
            continue;
        }

        // Llega el siguiente entrenador (gimnasio, Liga, Torre): entra en la arena y dice su frase
        if (event.type === "trainer-intro") {
            update({ fx: null, trainerShow: event.sprite || null });
            setMessage(describeEvent(event));
            if (event.text && setSpeech) {
                setSpeech({ speaker: event.trainer, text: event.text });
                await pause(readingTime(event.text));
                setSpeech(null);
            } else {
                await pause(EVENT_DELAY);
            }
            update({ trainerShow: null });
            continue;
        }

        // Lo que dice un líder, entrenador o rival (o lo que pasa en la historia): en un bocadillo,
        // el tiempo de leerlo (o hasta tocarlo). Si trae sprite, el entrenador vuelve a la arena mientras habla
        if ((event.type === "leader-says" || event.type === "story") && setSpeech) {
            // Su última frase (el combate acaba y no viene otro entrenador): se queda en la arena hasta salir
            const rest = events.slice(index + 1);
            const lastWords = rest.some((e) => e.type === "won" || e.type === "lost") && !rest.some((e) => e.type === "trainer-intro");
            update({ fx: null, ...(event.sprite ? { trainerShow: event.sprite } : {}) });
            setSpeech(event.type === "story"
                ? { speaker: event.title, text: event.text, story: true }
                : { speaker: event.leader, text: event.text });
            await pause(readingTime(event.text));
            setSpeech(null);
            if (event.sprite && !lastWords) update({ trainerShow: null });
            continue;
        }

        // Experiencia del pokemon que está en el campo: la barra se llena tramo a tramo (uno por nivel)
        if (event.type === "xp" && event.bar?.length && isActive(current.player, event)) {
            setMessage(describeEvent(event));
            update({ fx: null });
            const started = Date.now();
            for (const segment of event.bar) {
                setSide("player", { level: segment.level, xpNext: segment.next, xp: segment.from });
                await sleep(60);
                setSide("player", { xp: segment.to });
                await sleep(XP_SEGMENT_DELAY);
            }
            await sleep(Math.max(0, EVENT_DELAY - (Date.now() - started)));
            continue;
        }

        // Subida de nivel: la tabla con lo que sube cada estadística (y el nivel nuevo en la tarjeta)
        if (event.type === "level-up" && event.stats?.length) {
            if (isActive(current.player, event)) setSide("player", { level: event.level });
            update({ fx: null, levelUp: { pokemon: event.pokemon, level: event.level, stats: event.stats, key: `${index}` } });
            setMessage(describeEvent(event));
            await pause(LEVEL_UP_DELAY);
            update({ levelUp: null });
            continue;
        }

        // Evolución: ventana con la animación; al cerrarla, el pokemon en el campo ya es la evolución
        if (event.type === "evolve" && onEvolve) {
            update({ fx: null });
            setMessage(describeEvent(event));
            const evolved = await onEvolve(event, current.player);
            if (evolved && isActive(current.player, event)) {
                // Nivel y experiencia los siguen marcando los eventos que vienen detrás
                const { level, xp, xpNext } = current.player;
                setSide("player", { ...evolved, level, xp, xpNext });
            }
            continue;
        }
        // Movimiento nuevo con cuatro aprendidos: se decide ahora qué olvidar
        if (event.type === "learn-move" && onLearnMove) {
            update({ fx: null });
            setMessage(describeEvent(event));
            const result = await onLearnMove(event);
            if (result?.text) {
                setMessage(result.text);
                await pause(EVENT_DELAY);
            }
            continue;
        }

        const fx = fxFor(event);
        update({ fx: fx ? { ...fx, key: `${Date.now()}-${fxKey++}` } : null });

        if (event.type === "move" || event.type === "protected") {
            const target = event.side === "player" ? "enemy" : "player";
            if (event.targetHp !== undefined) setSide(target, { hp: event.targetHp });
        }
        if (HP_EVENTS.includes(event.type) && event.side && event.hp !== undefined) setSide(event.side, { hp: event.hp, ...(event.type === "rest" ? { status: "sleep" } : {}) });
        // Baya Ziuela: se cura el estado al momento
        if (event.type === "item-used" && event.cured) setSide(event.side, { status: null });
        // Objetos equipados que se gastan o cambian de manos: el icono cambia en ese momento
        if (event.type === "item-used" && event.side) setSide(event.side, { heldItem: null });
        if (event.type === "endure" && event.by === "item" && event.side) setSide(event.side, { heldItem: null });
        if (event.type === "knocked-off" && event.side) setSide(event.side, { heldItem: null });
        if (event.type === "item-stolen" && event.side) {
            setSide(event.side, { heldItem: event.item });
            setSide(event.side === "player" ? "enemy" : "player", { heldItem: null });
        }
        if (event.type === "trick" && event.side) {
            setSide(event.side, { heldItem: event.got ?? null });
            setSide(event.side === "player" ? "enemy" : "player", { heldItem: event.gave ?? null });
        }
        if (event.type === "recycle" && event.side) setSide(event.side, { heldItem: event.item });
        if (event.type === "pain-split") {
            setSide("player", { hp: event.playerHp });
            setSide("enemy", { hp: event.enemyHp });
        }
        // Objeto usado sobre el pokemon que está luchando
        if (event.type === "item" && event.active) {
            const changes = event.cured || event.revived ? { status: null } : {};
            if (event.hp !== undefined) changes.hp = event.hp;
            setSide("player", changes);
        }
        // Debilitado: la vida baja a 0 aunque ningún evento anterior lo haya marcado (Autodestrucción,
        // Explosión, Canto mortal...). Sin esto, se cambiaba por el siguiente sin verse caer.
        if (event.type === "faint" && event.side && current[event.side]) setSide(event.side, { hp: 0 });
        if (event.type === "status") setSide(event.side, { status: event.status });
        if (event.type === "heal-bell" || event.type === "status-cured") setSide(event.side, { status: null });
        if (event.type === "wake" || event.type === "thaw") setSide(event.side, { status: null });
        if (event.type === "weather") update({ weather: event.end ? null : event.weather });
        // Huido: tu pokemon se retira de la arena mientras se lee el mensaje
        if (event.type === "fled") update({ gone: true });
        if (event.type === "swap") {
            // El que entra, con la vida que tiene al entrar (el estado final ya incluye los golpes del turno)
            const next = findPokemon(event.side, event);
            if (next) {
                const entering = event.hp !== undefined ? { hp: event.hp, status: event.status ?? null } : {};
                setSide(event.side === "enemy" ? "enemy" : "player", { ...next, ...entering });
            }
        }
        const text = describeEvent(event);
        if (text) {
            setMessage(text);
            await pause(EVENT_DELAY);
        } else if (fx) {
            await pause(500);
        }
    }
    update({ fx: null });
};

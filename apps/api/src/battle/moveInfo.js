/**
 * Ficha de un movimiento para los jugadores: datos, descripción de PokeAPI en castellano y
 * lo que hace de verdad en este juego (según el motor de combate, engine.js).
 */
import Move from '../models/templates/move.js';
import HttpError from '../utils/httpError.js';
import { fetchData } from '../controllers/pokemon/utils.js';
import { getMoveData } from '../controllers/pokemon/moveController.js';
import { toEngineMove } from './snapshot.js';
import {
    CHARGE_MOVES, RECHARGE_MOVES, SELF_KO_MOVES, PROTECT_MOVES, FLEE_MOVES, WEATHER_MOVES, SCREEN_MOVES, hasVariablePower,
} from './engine.js';

const STATUS = { burn: 'quemar', poison: 'envenenar', paralysis: 'paralizar', sleep: 'dormir', freeze: 'congelar' };
const STATUS_DOES = { burn: 'Quema', poison: 'Envenena', paralysis: 'Paraliza', sleep: 'Duerme', freeze: 'Congela' };
const STAT = {
    attack: 'el ataque', defense: 'la defensa', spAttack: 'el ataque especial', spDefense: 'la defensa especial',
    speed: 'la velocidad', accuracy: 'la precisión', evasion: 'la evasión',
};
const WEATHER = { rain: 'Hace llover 5 turnos: potencia los de agua y debilita los de fuego.', sun: 'Hace sol 5 turnos: potencia los de fuego y debilita los de agua.', sandstorm: 'Tormenta de arena 5 turnos: daña a todos menos a roca, tierra y acero.', hail: 'Granizo 5 turnos: daña a todos menos a los de hielo.' };
const SCREEN = { reflect: 'Reduce a la mitad el daño físico que recibe tu equipo durante 5 turnos.', lightScreen: 'Reduce a la mitad el daño especial que recibe tu equipo durante 5 turnos.', safeguard: 'Protege a tu equipo de los estados alterados durante 5 turnos.', mist: 'Impide que el rival baje las estadísticas de tu equipo durante 5 turnos.' };
const FIXED = {
    'sonic-boom': 'Siempre quita 20 PS.', 'dragon-rage': 'Siempre quita 40 PS.', 'seismic-toss': 'Quita tantos PS como el nivel de quien lo usa.',
    'night-shade': 'Quita tantos PS como el nivel de quien lo usa.', psywave: 'Quita una cantidad al azar según el nivel.',
    'super-fang': 'Quita la mitad de los PS que le quedan al rival.', endeavor: 'Deja al rival con los mismos PS que quien lo usa.',
};
const SPECIAL = {
    rest: 'Recupera todos los PS y cura los estados, pero se duerme 2 turnos.',
    haze: 'Anula los cambios de estadísticas de los dos pokemon.',
    'focus-energy': 'Aumenta mucho la probabilidad de golpe crítico.',
    'belly-drum': 'Pierde la mitad de sus PS para subir el ataque al máximo.',
    'pain-split': 'Reparte los PS a partes iguales entre los dos pokemon.',
    splash: 'No hace nada.',
    'perish-song': 'Los dos pokemon se debilitan en 3 turnos si no se cambian.',
    ingrain: 'Echa raíces: recupera PS cada turno, pero no puede huir.',
    counter: 'Devuelve el doble del daño físico recibido este turno.',
    'mirror-coat': 'Devuelve el doble del daño especial recibido este turno.',
};
const VOLATILE = {
    confusion: 'confundir al rival (puede herirse a sí mismo durante unos turnos)',
    trap: 'atrapar al rival unos turnos: no puede huir y pierde PS cada turno',
    'leech-seed': 'plantar Drenadoras: cada turno roba PS al rival (no afecta a los planta)',
    yawn: 'dar sueño al rival: se dormirá al final del turno siguiente',
    nightmare: 'provocar pesadillas a un rival dormido: pierde PS cada turno',
    disable: 'anular el último movimiento del rival durante unos turnos',
    'no-type-immunity': 'identificar al rival: los ataques normal y lucha le dan aunque sea fantasma',
};
/** Movimientos que el motor todavía no simula. */
/** Cómo se calcula la potencia de los movimientos sin potencia fija (ver variablePower en engine.js). */
const VARIABLE = {
    'low-kick': 'Más potencia cuanto más pesa el rival (de 20 a 120).', 'grass-knot': 'Más potencia cuanto más pesa el rival (de 20 a 120).',
    'heavy-slam': 'Más potencia cuanto más pese quien lo usa respecto al rival (de 40 a 120).', 'heat-crash': 'Más potencia cuanto más pese quien lo usa respecto al rival (de 40 a 120).',
    flail: 'Más potencia cuanta menos vida le quede a quien lo usa (de 20 a 200).', reversal: 'Más potencia cuanta menos vida le quede a quien lo usa (de 20 a 200).',
    eruption: 'Más potencia cuanta más vida le quede a quien lo usa (hasta 150).', 'water-spout': 'Más potencia cuanta más vida le quede a quien lo usa (hasta 150).',
    'wring-out': 'Más potencia cuanta más vida le quede al rival (hasta 120).', 'crush-grip': 'Más potencia cuanta más vida le quede al rival (hasta 120).',
    return: 'Potencia 70.', frustration: 'Potencia 70.',
    magnitude: 'Potencia al azar según la magnitud (de 10 a 150).', present: 'Potencia al azar: 40, 80 o 120.',
    'gyro-ball': 'Más potencia cuanto más lento sea quien lo usa respecto al rival (hasta 150).',
    'electro-ball': 'Más potencia cuanto más rápido sea quien lo usa respecto al rival (de 40 a 150).',
    'stored-power': 'Potencia 20 más 20 por cada nivel que haya subido sus estadísticas.', 'power-trip': 'Potencia 20 más 20 por cada nivel que haya subido sus estadísticas.',
    punishment: 'Más potencia cuanto más haya subido el rival sus estadísticas (hasta 200).',
    'trump-card': 'Más potencia cuantos menos PP le queden (hasta 200).',
};

const NOT_IMPLEMENTED = ['sketch'];
const OWN_EFFECT = {
    metronome: 'Usa un movimiento cualquiera al azar.',
    'mirror-move': 'Usa el último movimiento que haya usado el rival.',
    mimic: 'Copia el último movimiento del rival y lo puede usar en lugar de Mimético hasta que cambie de pokemon.',
    conversion: 'Cambia su tipo al de uno de sus movimientos.',
    bide: 'Aguanta dos turnos y después devuelve el doble del daño recibido.',
    'metal-burst': 'Devuelve 1,5 veces el daño recibido en el turno.',
    substitute: 'Gasta un cuarto de su vida en un muñeco que recibe los golpes por él hasta romperse. Los movimientos de estado no le afectan mientras dure.',
    transform: 'Se convierte en el rival: copia sus estadísticas (menos los PS), tipos, habilidad, cambios de estadísticas y movimientos (con 5 PP cada uno).',
};

const levels = (n) => (Math.abs(n) === 1 ? '1 nivel' : `${Math.abs(n)} niveles`);
const chanceText = (chance, always) => (always || !chance || chance >= 100 ? '' : ` (${chance} %)`);

/** Lo que hace el movimiento en el juego, en frases cortas. */
export const describeEffects = (m) => {
    const lines = [];
    const status = m.damageClass === 'status';
    if (NOT_IMPLEMENTED.includes(m.name)) return ['Todavía no tiene efecto en este juego.'];
    if (m.priority > 0) lines.push(`Ataca antes que los demás (prioridad +${m.priority}).`);
    if (m.priority < 0) lines.push(`Ataca después que los demás (prioridad ${m.priority}).`);
    if (FIXED[m.name]) lines.push(FIXED[m.name]);
    if (OWN_EFFECT[m.name]) lines.push(OWN_EFFECT[m.name]);
    if (hasVariablePower(m)) lines.push(VARIABLE[m.name] || 'Potencia 60.');
    if (m.category === 'ohko') lines.push('Si acierta, debilita al rival de un golpe (falla contra los de más nivel).');
    if (m.minHits && m.maxHits) lines.push(m.minHits === m.maxHits ? `Golpea ${m.minHits} veces.` : `Golpea de ${m.minHits} a ${m.maxHits} veces.`);
    if (CHARGE_MOVES[m.name]) {
        const c = CHARGE_MOVES[m.name];
        lines.push(c.invulnerable ? 'Tarda dos turnos: en el primero se esconde y casi nada le alcanza.' : 'Tarda dos turnos: en el primero carga.');
        if (c.sunSkip) lines.push('Con sol no necesita cargar.');
        if (c.defenseUp) lines.push('Al cargar sube su defensa.');
    }
    if (RECHARGE_MOVES.includes(m.name)) lines.push('Después tiene que descansar un turno.');
    if (SELF_KO_MOVES.includes(m.name)) lines.push('Quien lo usa se debilita.');
    if (PROTECT_MOVES.includes(m.name)) lines.push('Se protege de los ataques este turno (falla más si se repite).');
    if (FLEE_MOVES.includes(m.name)) lines.push('Termina el combate contra salvajes (no sirve contra entrenadores).');
    if (WEATHER_MOVES[m.name]) lines.push(WEATHER[WEATHER_MOVES[m.name]]);
    if (SCREEN_MOVES[m.name]) lines.push(SCREEN[SCREEN_MOVES[m.name]]);
    if (SPECIAL[m.name]) lines.push(SPECIAL[m.name]);
    if (m.critRate > 0) lines.push('Más probabilidad de golpe crítico.');
    if (m.flinchChance > 0) lines.push(`Puede hacer retroceder al rival (${m.flinchChance} %): pierde el turno si aún no ha atacado.`);
    if (m.ailment && STATUS[m.ailment]) {
        lines.push(status ? `${STATUS_DOES[m.ailment]} al rival.` : `Puede ${STATUS[m.ailment]} al rival${chanceText(m.ailmentChance)}.`);
    } else if (m.ailment && VOLATILE[m.ailment]) {
        const text = VOLATILE[m.ailment];
        lines.push(status || m.ailment === 'trap' ? `Sirve para ${text}.` : `Puede ${text}${chanceText(m.ailmentChance)}.`);
    }
    if (m.statChanges?.length) {
        // Agrupadas por cambio: "Sube el ataque y la defensa de quien lo usa 1 nivel"
        const who = m.statTarget === 'user' ? 'de quien lo usa' : 'del rival';
        const byChange = new Map();
        for (const { stat, change } of m.statChanges) byChange.set(change, [...(byChange.get(change) || []), STAT[stat] || stat]);
        for (const [change, stats] of byChange) {
            const list = stats.length > 1 ? `${stats.slice(0, -1).join(', ')} y ${stats.at(-1)}` : stats[0];
            const chance = status ? '' : chanceText(m.statChance);
            lines.push(`${change > 0 ? 'Sube' : 'Baja'} ${list} ${who} ${levels(change)}${chance}.`);
        }
    }
    if (m.drain > 0) lines.push(`Recupera el ${m.drain} % del daño que hace.`);
    if (m.drain < 0) lines.push(`Quien lo usa recibe el ${-m.drain} % del daño que hace.`);
    if (m.healing > 0) lines.push(`Recupera el ${m.healing} % de sus PS máximos.`);
    if (lines.length === 0) lines.push(status ? 'No tiene efecto en este juego.' : 'Solo hace daño.');
    return lines;
};

/**
 * Textos de los juegos nuevos para los movimientos que quitaron ("Este movimiento no se puede usar,
 * por lo que sería mejor olvidarlo..."): en este juego sí se usan, así que no sirven como descripción.
 */
const REMOVED_MOVE_TEXT = /no se puede usar|no puede usarse|no se puede utilizar|mejor olvidarlo/i;

/** Descripción de PokeAPI en castellano: la más reciente que describa el movimiento. Se guarda la primera vez. */
export const pickDescription = (entries = []) => {
    const texts = entries.filter((e) => e.language?.name === 'es')
        .map((e) => (e.flavor_text || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
    return [...texts].reverse().find((t) => !REMOVED_MOVE_TEXT.test(t)) || '';
};

const spanishDescription = async (doc) => {
    // Guardada y buena: se usa (las guardadas con el texto de "no se puede usar" se vuelven a pedir)
    if (typeof doc.description_es === 'string' && !REMOVED_MOVE_TEXT.test(doc.description_es)) return doc.description_es;
    const [error, data] = await fetchData(`https://pokeapi.co/api/v2/move/${doc.name}`);
    if (error || !data) return '';
    const text = pickDescription(data.flavor_text_entries);
    await Move.updateOne({ _id: doc._id }, { $set: { description_es: text, ...(doc.meta === undefined ? { meta: data.meta || null } : {}) } });
    return text;
};

export const moveInfo = async (name) => {
    const key = String(name || '');
    // Los que aún no están guardados (p. ej. el de una MT que nadie ha aprendido) se descargan una vez
    let doc = await Move.findOne({ name: key });
    if (!doc && /^[a-z0-9-]{1,40}$/.test(key)) {
        const fetched = await getMoveData({ name: key });
        if (fetched) doc = await Move.findById(fetched._id);
    }
    if (!doc) throw new HttpError(404, 'Ese movimiento no existe');
    const m = toEngineMove(doc);
    return {
        name: m.name,
        label: m.label,
        type: m.type,
        damageClass: m.damageClass,
        power: m.power || null,
        variablePower: hasVariablePower(m),
        accuracy: m.accuracy,
        pp: m.pp,
        priority: m.priority,
        description: await spanishDescription(doc),
        effects: describeEffects(m),
    };
};

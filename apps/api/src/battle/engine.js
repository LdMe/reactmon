/**
 * Motor de combate: funciones puras, sin base de datos.
 *
 * Un "combatiente" es una foto plana de un Pokémon (ver snapshot.js):
 * {
 *   id, name, level, hp, maxHp,
 *   types: ['grass', 'poison'],
 *   stats: { attack, defense, spAttack, spDefense, speed },
 *   status: null | 'burn' | 'poison' | 'paralysis' | 'sleep' | 'freeze',
 *   sleepTurns,                         // turnos de sueño que quedan
 *   stages: { attack: 0, ..., accuracy: 0, evasion: 0 },   // de -6 a +6, solo durante el combate
 *   volatile: { ... },                  // estado temporal del combate (ver más abajo)
 *   moves: [{ name, power, accuracy, priority, pp, ppLeft, type, damageClass, target,
 *             relations: { double, half, none },
 *             ailment, ailmentChance, statChanges: [{ stat, change }], statChance,
 *             statTarget: 'user' | 'target', drain, healing,
 *             category, minHits, maxHits, minTurns, maxTurns, flinchChance, critRate }]
 * }
 *
 * volatile (se pierde al cambiar de pokemon):
 *   confusion: turnos · trap: { turns, move } · leechSeed · yawn: turnos · ingrain · nightmare
 *   perish: cuenta atrás · disabled: { move, turns } · identified · focusEnergy · lastMove
 *   charging: movimiento que se está cargando (Rayo solar, Vuelo...) · invulnerable: 'fly' | 'dig' | ...
 *   recharge (Hiperrayo) · protect: este turno · protectStreak · flinch: este turno
 *   lastDamage: { amount, damageClass } recibido este turno (Contraataque)
 *   taunt / encore: { move, turns } / torment (Mofa, Otra vez, Tormento) · destinyBond · grudge · rage
 *   stockpile: 1-3 (Reserva) · uproar: { move, turns } (Alboroto) · usedItem (Reciclaje)
 *
 * field (clima y efectos de cada lado):
 *   { weather: { type: 'rain' | 'sun' | 'sandstorm' | 'hail', turns } | null,
 *     player: { reflect, lightScreen, safeguard, mist }, enemy: { ... } }   // turnos que quedan
 *   cada lado, además: spikes (capas de Púas, 1-3), future (Premonición), wish (Deseo)
 *
 * `rng` es una función que devuelve [0, 1). Se inyecta para que los tests sean deterministas.
 *
 * Eventos (side = 'player' | 'enemy'):
 *   move        side = quien ataca; targetHp, damage, effectiveness, critical, missed, noEffect, hits, ohko
 *   faint       side = quien cae
 *   status      side = quien lo sufre; status
 *   stat        side = a quien afecta; stat, change (0 = ya no puede cambiar más)
 *   cant-move   side = quien no puede moverse; reason: 'sleep' | 'freeze' | 'paralysis' | 'flinch' | 'recharge' | 'disabled'
 *   wake/thaw   side = quien se despierta/descongela
 *   residual    side = quien sufre el daño; status, damage, hp
 *   heal        side = quien se cura; amount, hp, reason?
 *   recoil      side = quien se hace daño; damage, hp
 *   volatile    side = a quien afecta; effect ('confusion', 'trap', 'leech-seed', 'yawn', 'ingrain', 'nightmare',
 *               'perish', 'disable', 'identified', 'focus-energy'), end?, move?, count?
 *   confusion-hurt / trap-damage / leech / nightmare-damage / weather-damage   side, damage, hp
 *   charge      side, move, moveLabel (primer turno de Rayo solar, Vuelo...)
 *   protect     side (se protege) · protected: side = quien ataca y choca con la protección
 *   weather     weather, end? · screen: side, screen, end? · blocked: side, reason ('safeguard' | 'mist')
 *   haze · rest (side) · splash (side) · belly-drum (side, hp) · pain-split (playerHp, enemyHp)
 *   flee        side = quien hace huir (Teletransporte, Rugido...): en salvajes termina el combate
 */

import { bondEndures, bondCures } from '../config/bond.js';
import {
    statModifier, accuracyModifier, ignoresBurn, damageModifier, abilityBlocks, enduresHit, ohkoImmune, noRecoil,
    blocksFlinch, blocksConfusion, effectChanceMultiplier, blocksStatus, blocksStatDrop, berryHeal,
    curesStatusAtOnce, entryEffect, leftoversHeal, speedBoostAtEnd, lifeOrbRecoil, quickClaw, isChoiceItem,
    critImmune, blocksAttract, shieldDust, stickyHold, suctionCups, soundproof, damp, liquidOoze, stenchFlinch, sleepStep,
    extraPpCost, synchronizes, wonderGuard, colorChange, truant, shedSkin, rainDishHeal, weatherImmuneByAbility,
    forecastType, roughSkinDamage, naturalCure, contactEffect, WEATHERLESS,
} from './traits.js';

export const CRIT_CHANCE = 1 / 24;
export const CRIT_MULTIPLIER = 1.5;
export const STAB_MULTIPLIER = 1.5;
export const STATUSES = ['burn', 'poison', 'paralysis', 'sleep', 'freeze'];
export const STAGE_STATS = ['attack', 'defense', 'spAttack', 'spDefense', 'speed', 'accuracy', 'evasion'];
/** Probabilidad de crítico por fase (+1 con Foco energía o movimientos de crítico alto). */
const CRIT_BY_STAGE = [1 / 24, 1 / 8, 1 / 2, 1];

/** Tipos inmunes a cada estado. */
const STATUS_IMMUNITY = {
    burn: ['fire'],
    poison: ['poison', 'steel'],
    paralysis: ['electric'],
    freeze: ['ice'],
    sleep: [],
};

/** Movimientos que se cargan un turno; `invulnerable`: no se le puede dar mientras tanto. */
export const CHARGE_MOVES = {
    'solar-beam': { text: 'absorbe luz solar', sunSkip: true },
    'razor-wind': { text: 'genera un torbellino' },
    'skull-bash': { text: 'agacha la cabeza', defenseUp: true },
    'sky-attack': { text: 'se envuelve en una luz intensa' },
    fly: { text: 'vuela muy alto', invulnerable: 'fly' },
    bounce: { text: 'salta muy alto', invulnerable: 'fly' },
    dig: { text: 'se oculta bajo tierra', invulnerable: 'dig' },
    dive: { text: 'se sumerge', invulnerable: 'dive' },
};
/** Movimientos que alcanzan a quien está volando, bajo tierra o bajo el agua. */
const HITS_INVULNERABLE = {
    fly: ['gust', 'twister', 'thunder', 'sky-uppercut', 'hurricane', 'smack-down'],
    dig: ['earthquake', 'magnitude', 'fissure'],
    dive: ['surf', 'whirlpool'],
};
export const RECHARGE_MOVES = ['hyper-beam', 'giga-impact', 'blast-burn', 'hydro-cannon', 'frenzy-plant', 'rock-wrecker'];
export const SELF_KO_MOVES = ['self-destruct', 'explosion'];
export const PROTECT_MOVES = ['protect', 'detect'];
/** Movimientos de sonido: atraviesan el Sustituto. */
const SOUND_MOVES = ['growl', 'roar', 'sing', 'supersonic', 'screech', 'snore', 'uproar', 'metal-sound', 'grass-whistle', 'hyper-voice', 'perish-song', 'heal-bell'];
export const FLEE_MOVES = ['teleport', 'roar', 'whirlwind'];
export const WEATHER_MOVES = { 'rain-dance': 'rain', 'sunny-day': 'sun', sandstorm: 'sandstorm', hail: 'hail' };
export const SCREEN_MOVES = { reflect: 'reflect', 'light-screen': 'lightScreen', safeguard: 'safeguard', mist: 'mist' };
/** Tipos a los que no daña el clima. */
const WEATHER_IMMUNE = { sandstorm: ['rock', 'ground', 'steel'], hail: ['ice'] };
/** Golpean 2-3 turnos seguidos sin poder elegir otro y después confunden (Saña, Enfado, Danza pétalo). */
const RAMPAGE_MOVES = ['thrash', 'outrage', 'petal-dance'];
/** Ruedan hasta 5 turnos seguidos doblando la potencia en cada golpe (Rodar, Bola hielo). */
const ROLLING_MOVES = ['rollout', 'ice-ball'];
/** Si fallan, el atacante se hace daño (la mitad de su vida máxima). */
const CRASH_MOVES = ['jump-kick', 'high-jump-kick'];
/** Golpean dos turnos después (Premonición, Deseo oculto), a quien esté luchando entonces. */
const FUTURE_MOVES = ['future-sight', 'doom-desire'];
/** Envenenan gravemente: el daño crece cada turno (1/16, 2/16...) hasta que cambia de pokemon. */
const BADLY_POISON_MOVES = ['toxic', 'poison-fang'];
/** Descongelan al atacante para poder usarlos. */
const THAW_MOVES = ['flame-wheel', 'sacred-fire'];
/** Se pueden usar dormido (y solo dormido). */
const SLEEP_MOVES = ['snore', 'sleep-talk'];
/** Impiden huir y cambiar mientras siga el que los usó (Mal de ojo, Bloqueo, Telaraña). */
const NO_ESCAPE_MOVES = ['mean-look', 'block', 'spider-web'];
/** El siguiente movimiento acierta seguro (Fijar blanco, Telépata). */
const LOCK_ON_MOVES = ['lock-on', 'mind-reader'];
/** Curan la mitad; con sol, dos tercios; con otro clima, un cuarto. */
const WEATHER_HEAL_MOVES = ['morning-sun', 'synthesis', 'moonlight'];
/** Tipo de Meteorobola con cada clima y sus relaciones de tipos (no vienen en el movimiento). */
const WEATHER_BALL_TYPES = { rain: 'water', sun: 'fire', sandstorm: 'rock', hail: 'ice' };
const TYPE_RELATIONS = {
    water: { double: ['fire', 'ground', 'rock'], half: ['water', 'grass', 'dragon'], none: [] },
    fire: { double: ['grass', 'ice', 'bug', 'steel'], half: ['fire', 'water', 'rock', 'dragon'], none: [] },
    rock: { double: ['fire', 'ice', 'flying', 'bug'], half: ['fighting', 'ground', 'steel'], none: [] },
    ice: { double: ['grass', 'ground', 'flying', 'dragon'], half: ['fire', 'water', 'ice', 'steel'], none: [] },
};
const NO_RELATIONS = { double: [], half: [], none: [] };
/** Otra vez no puede repetir estos. */
const NO_ENCORE = ['encore', 'mirror-move', 'transform', 'mimic', 'struggle', 'sleep-talk', 'metronome'];
/** Púas: daño al salir según las capas (1/8, 1/6, 1/4). */
const SPIKES_DAMAGE = [0, 1 / 8, 1 / 6, 1 / 4];
/** Relevo pasa las etapas y estos efectos al que entra. */
const BATON_VOLATILES = ['confusion', 'focusEnergy', 'leechSeed', 'curse', 'cantEscape', 'ingrain', 'perish', 'substitute', 'lockOn'];
const VOLATILE_AILMENTS = ['confusion', 'trap', 'leech-seed', 'yawn', 'ingrain', 'nightmare', 'perish-song', 'disable', 'no-type-immunity'];

/** Movimiento de emergencia cuando no quedan PP en ningún movimiento. */
export const STRUGGLE = Object.freeze({
    name: 'struggle',
    label: 'Forcejeo',
    power: 50,
    accuracy: null,
    priority: 0,
    pp: Infinity,
    ppLeft: Infinity,
    type: 'typeless',
    damageClass: 'physical',
    relations: { double: [], half: [], none: [] },
    drain: -25,
});

/**
 * Movimientos de daño sin potencia fija en PokeAPI (power null): la potencia se calcula en cada uso.
 * Peso (Patada baja, Hierba lazo), vida (Azote, Erupción), velocidad (Giro bola), etapas (Poder reserva),
 * azar (Magnitud, Presente)... Ver variablePower.
 */
const VARIABLE_POWER_MOVES = new Set([
    'low-kick', 'grass-knot', 'heavy-slam', 'heat-crash', 'flail', 'reversal', 'eruption', 'water-spout',
    'dragon-energy', 'wring-out', 'crush-grip', 'return', 'frustration', 'magnitude', 'present', 'gyro-ball',
    'electro-ball', 'stored-power', 'power-trip', 'punishment', 'trump-card', 'hidden-power', 'beat-up',
    'natural-gift', 'fling', 'spit-up',
]);
/** Movimientos de daño con un cálculo propio en specialMove (no por potencia). */
const OWN_DAMAGE_MOVES = ['counter', 'mirror-coat', 'metal-burst', 'bide'];
const isDamagingClass = (move) => move.damageClass === 'physical' || move.damageClass === 'special';
export const hasVariablePower = (move) => !(move.power > 0) && isDamagingClass(move)
    && (VARIABLE_POWER_MOVES.has(move.name) || !OWN_DAMAGE_MOVES.includes(move.name) && !fixedDamageMove(move) && move.category !== 'ohko');
const isStatusMove = (move) => move.damageClass === 'status' || !(move.power > 0 || fixedDamageMove(move) || move.category === 'ohko' || hasVariablePower(move));

/** Potencia por tramos: el primer tramo cuyo límite no se supera. */
const byTier = (value, tiers, last) => (tiers.find(([limit]) => value < limit) || [null, last])[1];
const MAGNITUDES = [[0.05, 4, 10], [0.15, 5, 30], [0.35, 6, 50], [0.65, 7, 70], [0.85, 8, 90], [0.95, 9, 110], [1, 10, 150]];
const positiveStages = (c) => Object.values(c.stages || {}).reduce((sum, v) => sum + Math.max(0, v || 0), 0);

/**
 * Potencia de un movimiento sin potencia fija. Devuelve { power, magnitude? }.
 * El peso viene de PokeAPI en hectogramos. Sin peso conocido se usa 60.
 * No hay amistad en el juego: Retribución y Frustración valen como con amistad media (70).
 */
export const variablePower = (attacker, defender, move, rng) => {
    const speed = (c) => Math.max(1, effectiveStat(c, 'speed'));
    switch (move.name) {
        case 'low-kick':
        case 'grass-knot': {
            if (!defender.weight) return { power: 60 };
            return { power: byTier(defender.weight / 10, [[10, 20], [25, 40], [50, 60], [100, 80], [200, 100]], 120) };
        }
        case 'heavy-slam':
        case 'heat-crash': {
            if (!attacker.weight || !defender.weight) return { power: 60 };
            const ratio = attacker.weight / defender.weight;
            return { power: ratio >= 5 ? 120 : ratio >= 4 ? 100 : ratio >= 3 ? 80 : ratio >= 2 ? 60 : 40 };
        }
        case 'flail':
        case 'reversal': {
            const p = Math.floor(48 * attacker.hp / attacker.maxHp);
            return { power: p <= 1 ? 200 : p <= 4 ? 150 : p <= 9 ? 100 : p <= 16 ? 80 : p <= 32 ? 40 : 20 };
        }
        case 'eruption':
        case 'water-spout':
        case 'dragon-energy':
            return { power: Math.max(1, Math.floor(150 * attacker.hp / attacker.maxHp)) };
        case 'wring-out':
        case 'crush-grip':
            return { power: Math.max(1, Math.floor(120 * defender.hp / defender.maxHp)) };
        case 'return':
        case 'frustration':
            return { power: 70 };
        case 'magnitude': {
            const roll = rng();
            const [, magnitude, power] = MAGNITUDES.find(([limit]) => roll < limit) || MAGNITUDES.at(-1);
            return { power, magnitude };
        }
        case 'present': {
            const roll = rng();
            return { power: roll < 0.4 ? 40 : roll < 0.7 ? 80 : roll < 0.8 ? 120 : 40 };
        }
        case 'gyro-ball':
            return { power: Math.min(150, Math.floor(25 * speed(defender) / speed(attacker)) + 1) };
        case 'electro-ball': {
            const ratio = speed(attacker) / speed(defender);
            return { power: ratio >= 4 ? 150 : ratio >= 3 ? 120 : ratio >= 2 ? 80 : ratio >= 1 ? 60 : 40 };
        }
        case 'stored-power':
        case 'power-trip':
            return { power: 20 + 20 * positiveStages(attacker) };
        case 'punishment':
            return { power: Math.min(200, 60 + 20 * positiveStages(defender)) };
        case 'spit-up':
            // Escupir: 100 por cada Reserva
            return { power: 100 * Math.max(1, attacker.volatile?.stockpile || 0) };
        case 'trump-card': {
            // PP que quedan después de usarlo (los PP ya se han gastado al llegar aquí)
            const left = attacker.moves?.find((m) => m.name === move.name)?.ppLeft ?? 4;
            return { power: left <= 0 ? 200 : left === 1 ? 80 : left === 2 ? 60 : left === 3 ? 50 : 40 };
        }
        default:
            return { power: 60 };
    }
};

export const emptyStages = () => Object.fromEntries(STAGE_STATS.map((s) => [s, 0]));
export const emptyField = () => ({ weather: null, player: {}, enemy: {} });

/** Relevo: lo que hereda el que entra (etapas y algunos efectos). */
export const batonPassOf = (combatant) => ({
    stages: { ...combatant.stages },
    volatile: Object.fromEntries(BATON_VOLATILES.filter((k) => combatant.volatile?.[k] != null && combatant.volatile[k] !== false)
        .map((k) => [k, combatant.volatile[k]])),
});

/** Multiplicador de una etapa de estadística (-6..+6). */
export const stageMultiplier = (stage = 0) => (stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage));
/** Precisión y evasión usan otra escala. */
const accuracyMultiplier = (stage = 0) => (stage >= 0 ? (3 + stage) / 3 : 3 / (3 - stage));

/** Estadística con etapas y estados aplicados. */
export const effectiveStat = (combatant, stat, field = null) => {
    let value = combatant.stats[stat] * stageMultiplier(combatant.stages?.[stat]) * statModifier(combatant, stat, field);
    if (stat === 'speed' && combatant.status === 'paralysis') value *= 0.5;
    return value;
};

/** Multiplicador por tipos del movimiento contra los tipos del defensor (0, 0.25, 0.5, 1, 2, 4). */
export const effectiveness = (move, defenderTypes, { identified = false } = {}) => {
    let multiplier = 1;
    for (const type of defenderTypes) {
        // Profecía / Rastreo: Normal y Lucha dan a los fantasma
        if (identified && type === 'ghost' && ['normal', 'fighting'].includes(move.type)) continue;
        if (move.relations.none.includes(type)) multiplier *= 0;
        else if (move.relations.double.includes(type)) multiplier *= 2;
        else if (move.relations.half.includes(type)) multiplier *= 0.5;
    }
    return multiplier;
};

/** Daño fijo (Bomba sónica, Furia dragón, Tiro vital...) o null. */
function fixedDamageMove(move) {
    return ['sonic-boom', 'dragon-rage', 'seismic-toss', 'night-shade', 'psywave', 'super-fang', 'endeavor'].includes(move.name);
}
const fixedDamage = (attacker, defender, move, rng) => {
    switch (move.name) {
        case 'sonic-boom': return 20;
        case 'dragon-rage': return 40;
        case 'seismic-toss':
        case 'night-shade': return attacker.level;
        case 'psywave': return Math.max(1, Math.floor(attacker.level * (0.5 + rng())));
        case 'super-fang': return Math.max(1, Math.floor(defender.hp / 2));
        case 'endeavor': return Math.max(0, defender.hp - attacker.hp);
        default: return 0;
    }
};

/** ¿Acierta? Precisión del movimiento con las etapas de precisión del atacante y evasión del defensor. */
const hits = (attacker, defender, move, rng, field) => {
    // Fijar blanco / Telépata: acierta seguro (aunque vuele o esté bajo tierra)
    if (attacker.volatile?.lockOn) return true;
    const hiding = defender.volatile?.invulnerable;
    if (hiding && !HITS_INVULNERABLE[hiding]?.includes(move.name)) return false;
    if (move.accuracy == null) return true;
    let accuracy = move.accuracy;
    if (move.name === 'thunder' && field?.weather?.type === 'rain') return true;
    if (move.name === 'thunder' && field?.weather?.type === 'sun') accuracy = 50;
    const evasion = defender.volatile?.identified ? Math.min(0, defender.stages?.evasion || 0) : (defender.stages?.evasion || 0);
    const stage = Math.max(-6, Math.min(6, (attacker.stages?.accuracy || 0) - evasion));
    return rng() * 100 < accuracy * accuracyMultiplier(stage) * accuracyModifier(attacker, move, defender, field);
};

const weatherMultiplier = (move, field) => {
    const weather = field?.weather?.type;
    if (weather === 'rain') return move.type === 'water' ? 1.5 : move.type === 'fire' ? 0.5 : 1;
    if (weather === 'sun') return move.type === 'fire' ? 1.5 : move.type === 'water' ? 0.5 : 1;
    if (move.name === 'solar-beam' && weather && weather !== 'sun') return 0.5;
    return 1;
};

/**
 * Daño de un movimiento. Fórmula de la versión anterior del juego
 * ((2·nivel/5 + 2) · potencia · A/D / 50 + 2) con:
 * ataque/defensa físicos o especiales (con etapas), quemadura, STAB, crítico,
 * factor aleatorio 0,85–1, precisión, clima y Reflejo / Pantalla de luz del defensor.
 * `field` y `defenderSide` son opcionales.
 */
export const calcDamage = (attacker, defender, move, rng, field = null, defenderSide = null) => {
    const result = { damage: 0, effectiveness: 1, critical: false, stab: false, missed: false, noEffect: false };

    if (!hits(attacker, defender, move, rng, field)) {
        result.missed = true;
        return result;
    }
    if (isStatusMove(move)) {
        return result;
    }

    result.effectiveness = effectiveness(move, defender.types, { identified: defender.volatile?.identified });
    if (fixedDamageMove(move)) {
        result.damage = result.effectiveness > 0 ? fixedDamage(attacker, defender, move, rng) : 0;
        return result;
    }

    const special = move.damageClass === 'special';
    let attack = effectiveStat(attacker, special ? 'spAttack' : 'attack');
    const defense = effectiveStat(defender, special ? 'spDefense' : 'defense');
    if (!special && attacker.status === 'burn' && !ignoresBurn(attacker)) attack *= 0.5;

    result.stab = attacker.types.includes(move.type);
    const critStage = Math.min(3, (move.critRate || 0) + (attacker.volatile?.focusEnergy ? 2 : 0));
    // Caparazón, Armadura Batalla: sin críticos
    result.critical = rng() < CRIT_BY_STAGE[critStage] && !critImmune(defender);
    const random = 0.85 + rng() * 0.15;
    const screens = defenderSide && field?.[defenderSide];
    const screen = !result.critical && screens && (special ? screens.lightScreen : screens.reflect) ? 0.5 : 1;

    let power = move.power;
    if (hasVariablePower(move)) {
        const variable = variablePower(attacker, defender, move, rng);
        power = variable.power;
        if (variable.magnitude) result.magnitude = variable.magnitude;
    }
    const base = ((2 * attacker.level / 5 + 2) * power * attack / Math.max(1, defense)) / 50 + 2;
    let damage = base
        * (result.stab ? STAB_MULTIPLIER : 1)
        * (result.critical ? CRIT_MULTIPLIER : 1)
        * random
        * result.effectiveness
        * weatherMultiplier(move, field)
        * screen
        * damageModifier(attacker, defender, move, result.effectiveness);
    damage = Math.round(damage);
    if (result.effectiveness > 0) damage = Math.max(1, damage);
    result.damage = damage;
    return result;
};

/** ¿Actúa primero `a`? Prioridad del movimiento, después velocidad efectiva; empate a suertes. */
export const goesFirst = (a, moveA, b, moveB, rng, field = null) => {
    const prioA = moveA?.priority || 0;
    const prioB = moveB?.priority || 0;
    if (prioA !== prioB) return prioA > prioB;
    const speedA = effectiveStat(a, 'speed', field);
    const speedB = effectiveStat(b, 'speed', field);
    if (speedA !== speedB) return speedA > speedB;
    return rng() < 0.5;
};

/**
 * Por qué no puede elegir este movimiento ahora (o null): Anulación, Otra vez (solo el repetido),
 * Mofa (ninguno de estado) o Tormento (no el mismo dos veces seguidas).
 */
export const moveRestriction = (combatant, move) => {
    const v = combatant.volatile || {};
    if (!move || move.name === 'struggle') return null;
    if (v.disabled?.move === move.name) return 'disabled';
    if (v.encore && move.name !== v.encore.move) return 'encore';
    if (v.taunt && isStatusMove(move)) return 'taunt';
    if (v.torment && v.lastMove === move.name) return 'torment';
    return null;
};
/** { movimiento: motivo } de los que no puede elegir (para la interfaz). */
export const moveRestrictions = (combatant) => Object.fromEntries((combatant?.moves || [])
    .map((m) => [m.name, moveRestriction(combatant, m)]).filter(([, reason]) => reason));
const RESTRICTION_TEXT = {
    disabled: 'Ese movimiento está anulado',
    encore: 'Solo puede repetir el último movimiento (Otra vez)',
    taunt: 'Con la Mofa no puede usar movimientos de estado',
    torment: 'Con el Tormento no puede usar el mismo movimiento dos veces seguidas',
};

const usableMoves = (combatant) => combatant.moves.filter((m) => m.ppLeft > 0 && !moveRestriction(combatant, m));

// ---------------------------------------------------------------------------
// Inteligencia del rival
// ---------------------------------------------------------------------------

/**
 * Personalidades de los entrenadores: cómo eligen sus movimientos.
 * - `skill`: probabilidad de elegir entre los mejores (si no, uno cualquiera de los que sirven).
 * - `top`: cuánto se puede alejar del mejor y seguir contando como "de los mejores" (1 = solo el mejor).
 * - `bias`: preferencia por cada papel de movimiento (ver moveRole): >1 le gusta más, <1 menos.
 * - `risky`: no le importan los riesgos (Hiperrayo sin rematar, Explosión con vida...).
 * El servidor decide qué personalidad y habilidad tiene cada entrenador (ver battle/personalities.js).
 */
export const PERSONALITIES = {
    novato: { label: 'Novato', skill: 0.45, top: 0.6, bias: {} },
    agresivo: { label: 'Agresivo', skill: 0.7, top: 0.85, risky: true,
        bias: { damage: 1.3, afflict: 0.4, setup: 0.6, heal: 0.5, defense: 0.3, field: 0.3, disrupt: 0.3 } },
    cauto: { label: 'Cauto', skill: 0.7, top: 0.85,
        bias: { damage: 0.9, heal: 1.6, defense: 1.8, setup: 1.3, field: 1.2 } },
    astuto: { label: 'Astuto', skill: 0.7, top: 0.85,
        bias: { damage: 0.85, afflict: 1.6, disrupt: 1.8, field: 1.6, setup: 1.1 } },
    estratega: { label: 'Estratega', skill: 0.82, top: 0.9, bias: {} },
    experto: { label: 'Experto', skill: 0.92, top: 0.9, bias: {} },
};

/** Papel de un movimiento (para las preferencias de cada personalidad). */
const DISRUPT_MOVES = ['taunt', 'encore', 'torment', 'spite', 'haze', 'psych-up', 'trick', 'disable'];
const DEFENSE_MOVES = ['protect', 'detect', 'endure', 'substitute', ...Object.keys(SCREEN_MOVES)];
const SETUP_MOVES = ['belly-drum', 'focus-energy', 'stockpile', 'baton-pass', 'lock-on', 'mind-reader'];
const HEAL_MOVES = ['rest', 'wish', 'swallow', 'pain-split', 'heal-bell', 'aromatherapy', 'refresh'];
export const moveRole = (move, user = null) => {
    if (!isStatusMove(move)) return 'damage';
    if (move.healing > 0 || HEAL_MOVES.includes(move.name)) return 'heal';
    if (DEFENSE_MOVES.includes(move.name)) return 'defense';
    if (DISRUPT_MOVES.includes(move.name) || move.ailment === 'disable') return 'disrupt';
    if (move.name === 'spikes' || WEATHER_MOVES[move.name]) return 'field';
    if (move.name === 'curse') return user?.types?.includes('ghost') ? 'afflict' : 'setup';
    if (SETUP_MOVES.includes(move.name) || (move.statTarget === 'user' && move.statChanges?.some((c) => c.change > 0))) return 'setup';
    if (move.ailment || move.statChanges?.some((c) => c.change < 0)) return 'afflict';
    return 'other';
};

const stageSum = (c, sign = 1) => Object.values(c.stages || {}).reduce((sum, v) => sum + Math.max(0, sign * (v || 0)), 0);
const hpRatio = (c) => c.hp / Math.max(1, c.maxHp);
const faster = (a, b, field) => effectiveStat(a, 'speed', field) > effectiveStat(b, 'speed', field);
const physicalAttacker = (c) => (c.stats?.attack || 0) >= (c.stats?.spAttack || 0);
/** Estimación del daño (sin fallos ni críticos, factor aleatorio medio) para elegir movimiento. */
const ESTIMATE_RNG = () => 0.6;
const expectedHits = (move) => (move.name === 'triple-kick' ? 6 : !move.maxHits || move.maxHits <= 1 ? 1 : move.minHits === move.maxHits ? move.maxHits : 3);

/** ¿Le puede provocar este estado ahora? (sin estado, sin inmunidad, sin Velo sagrado ni Alboroto) */
const canAfflict = (target, status, field, targetSide) => !target.status
    && !STATUS_IMMUNITY[status].some((t) => target.types.includes(t))
    && !blocksStatus(target, status) && !field?.[targetSide]?.safeguard
    && !(status === 'sleep' && (field?.uproar || target.volatile?.uproar));

/** Puntos de un movimiento que hace daño: % de la vida que le quita (más si le debilita). */
const damageScore = (user, target, move, ctx) => {
    const { field, side } = ctx;
    const v = user.volatile || {};
    const targetSide = other(side);
    // Los que fallan o no tienen sentido ahora
    if (move.name === 'dream-eater' && target.status !== 'sleep') return 0;
    if (move.name === 'snore' && user.status !== 'sleep') return 0;
    if (move.name === 'fake-out' && (v.activeTurns || 0) > 0) return 0;
    if (move.name === 'spit-up' && !v.stockpile) return 0;
    if (FUTURE_MOVES.includes(move.name) && field?.[targetSide]?.future) return 0;
    if (move.category === 'ohko') {
        const immune = effectiveness(move, target.types) === 0 || ohkoImmune(target) || user.level < target.level;
        return immune ? 0 : v.lockOn ? 90 : 25;
    }
    if (OWN_DAMAGE_MOVES.includes(move.name)) return 10;
    const powered = poweredMove(user, target, move, field);
    // Su habilidad lo anula (Levitación, Absorbe Agua, Superguarda, Insonorizar...)
    if (abilityBlocks(target, powered) || (soundproof(target) && SOUND_MOVES.includes(move.name))
        || (wonderGuard(target) && powered.type !== 'typeless' && effectiveness(powered, target.types) <= 1)) return 0;
    if (SELF_KO_MOVES.includes(move.name) && (damp(target) || damp(user))) return 0;
    const { damage, missed } = calcDamage(user, target, { ...powered, accuracy: null }, ESTIMATE_RNG, field, targetSide);
    if (missed) return 0; // vuela, está bajo tierra...
    const total = damage * expectedHits(move);
    const accuracy = (v.lockOn || move.accuracy == null ? 100 : move.accuracy) / 100;
    const ko = total >= target.hp && move.name !== 'false-swipe';
    let score = Math.min(1, total / Math.max(1, target.hp)) * 100 * accuracy;
    if (ko) score += 40 + (move.priority > 0 ? 15 : 0);
    if (move.drain > 0) score += (1 - hpRatio(user)) * 20;
    if (move.drain < 0 && !ko) score *= 0.85;
    const careful = !PERSONALITIES[ctx.personality]?.risky;
    if (careful && RECHARGE_MOVES.includes(move.name) && !ko) score *= 0.6;
    if (CHARGE_MOVES[move.name] && !(CHARGE_MOVES[move.name].sunSkip && field?.weather?.type === 'sun')) score *= 0.6;
    if (careful && SELF_KO_MOVES.includes(move.name)) score *= hpRatio(user) > 0.33 ? 0.3 : 1;
    if (FUTURE_MOVES.includes(move.name)) score = Math.min(score, 100) * 0.8;
    if (move.name === 'focus-punch') score *= faster(target, user, field) || target.status === 'sleep' ? 0.4 : 0.8;
    if (move.name === 'fake-out') score += 30;
    if (['thief', 'covet', 'knock-off'].includes(move.name) && target.heldItem && !(move.name !== 'knock-off' && user.heldItem)) score += 8;
    if (move.name === 'rapid-spin' && (v.trap || v.leechSeed || field?.[side]?.spikes)) score += 20;
    if (move.name === 'snore' || (move.name === 'sleep-talk' && user.status === 'sleep')) score += 30;
    // Efecto secundario seguro que le viene bien (Gruñido no, eso va aparte): quemar, paralizar...
    if (move.ailment && STATUSES.includes(move.ailment) && move.ailmentChance >= 30 && canAfflict(target, move.ailment, field, targetSide)) score += 6;
    return score;
};

/** Puntos de un movimiento de estado: cuánto le conviene ahora. 0 = no sirve de nada. */
const statusScore = (user, target, move, ctx) => {
    const { field, side, canSwitch = false, targetTeamLeft = 0 } = ctx;
    const v = user.volatile || {};
    const tv = target.volatile || {};
    const targetSide = other(side);
    const accuracy = (move.accuracy == null || v.lockOn ? 100 : move.accuracy) / 100;
    const behindSub = tv.substitute > 0 && !SOUND_MOVES.includes(move.name);
    const lastOf = (c) => c.moves?.find((m) => m.name === c.volatile?.lastMove);
    const asleep = user.status === 'sleep' && user.sleepTurns > 0;
    switch (move.name) {
        case 'sleep-talk': return asleep ? 60 : 0;
        case 'taunt': return !tv.taunt && target.moves?.some(isStatusMove) ? 22 * accuracy : 0;
        case 'encore': { const last = lastOf(target); return !tv.encore && last && isStatusMove(last) && last.ppLeft > 0 ? 32 : 0; }
        case 'torment': return tv.torment ? 0 : 8;
        case 'spite': return lastOf(target)?.ppLeft > 0 ? 6 : 0;
        case 'destiny-bond': return hpRatio(user) < 0.3 && faster(user, target, field) ? 45 : 0;
        case 'grudge': return hpRatio(user) < 0.25 ? 15 : 0;
        case 'stockpile': return (v.stockpile || 0) < 3 && hpRatio(user) > 0.5 ? 12 : 0;
        case 'swallow': return v.stockpile && hpRatio(user) < 0.5 ? 20 + 15 * v.stockpile : 0;
        case 'wish': return !field?.[side]?.wish && hpRatio(user) < 0.7 ? 28 : 0;
        case 'psych-up': return stageSum(target) >= 2 && stageSum(target) > stageSum(user) ? 30 : 0;
        case 'baton-pass': return canSwitch && stageSum(user) >= 2 ? 40 : 0;
        case 'spikes': {
            const layers = field?.[targetSide]?.spikes || 0;
            return layers < 3 && targetTeamLeft > 0 ? (layers === 0 ? 25 : 12) : 0;
        }
        case 'trick': return isChoiceItem(user.heldItem) && !isChoiceItem(target.heldItem) ? 15 : 0;
        case 'recycle': return !user.heldItem && v.usedItem ? 20 : 0;
        case 'heal-bell':
        case 'aromatherapy': return user.status ? 30 : 0;
        case 'refresh': return ['burn', 'poison', 'paralysis'].includes(user.status) ? 30 : 0;
        case 'curse':
            if (user.types.includes('ghost')) return hpRatio(user) > 0.55 && !tv.curse ? 28 : 0;
            return (user.stages?.attack || 0) < 2 ? 18 : 4;
        case 'endure': return 0;
        case 'protect':
        case 'detect': return v.protectStreak ? 0 : (target.status === 'poison' || tv.leechSeed || tv.curse || field?.[side]?.future) ? 15 : 4;
        case 'substitute': return !v.substitute && hpRatio(user) > 0.5 ? 20 : 0;
        case 'belly-drum': return hpRatio(user) > 0.7 && (user.stages?.attack || 0) < 6 ? 35 : 0;
        case 'focus-energy': return v.focusEnergy ? 0 : 8;
        case 'haze': return stageSum(target) >= 2 ? 30 : stageSum(user, -1) >= 2 ? 20 : 0;
        case 'lock-on':
        case 'mind-reader': return !v.lockOn && user.moves.some((m) => m.category === 'ohko' && m.ppLeft > 0) ? 30 : 0;
        case 'mean-look':
        case 'block':
        case 'spider-web': return tv.cantEscape ? 0 : 5;
        case 'transform': return v.transform ? 0 : 12;
        case 'conversion': return 5;
        case 'splash': return 0;
        case 'pain-split': return hpRatio(target) - hpRatio(user) > 0.25 ? 30 : 0;
        case 'mirror-move': return target.volatile?.lastMove ? 10 : 0;
        case 'metronome':
        case 'mimic': return 10;
        case 'rest': return !field?.uproar && (hpRatio(user) < 0.35 || (user.status && hpRatio(user) < 0.6)) ? 45 : 0;
        case 'perish-song': return 3;
        default: break;
    }
    if (WEATHER_MOVES[move.name]) {
        const weather = WEATHER_MOVES[move.name];
        if (field?.weather?.type === weather) return 0;
        const helps = { rain: 'water', sun: 'fire' }[weather];
        return 12 + (helps && user.moves.some((m) => m.type === helps && m.power > 0) ? 12 : 0);
    }
    if (SCREEN_MOVES[move.name]) {
        const key = SCREEN_MOVES[move.name];
        if (field?.[side]?.[key]) return 0;
        if (key === 'reflect') return physicalAttacker(target) ? 22 : 8;
        if (key === 'lightScreen') return physicalAttacker(target) ? 8 : 22;
        return key === 'safeguard' ? 10 : 6;
    }
    if (FLEE_MOVES.includes(move.name)) return ctx.allowFlee ? 4 : 0;

    let score = 0;
    let known = false;
    // Estado alterado o efecto temporal sobre el rival
    if (move.ailment) {
        known = true;
        const ailment = move.ailment;
        if (behindSub) return 0;
        if (STATUSES.includes(ailment)) {
            if (canAfflict(target, ailment, field, targetSide)) {
                if (ailment === 'sleep') score += 45;
                else if (ailment === 'paralysis') score += faster(target, user, field) ? 35 : 25;
                else if (ailment === 'burn') score += physicalAttacker(target) ? 32 : 15;
                else if (ailment === 'poison') score += BADLY_POISON_MOVES.includes(move.name) ? 35 : 20;
                else score += 25;
            }
        } else if (ailment === 'confusion') score += tv.confusion || blocksConfusion(target) ? 0 : 18;
        else if (ailment === 'leech-seed') score += tv.leechSeed || target.types.includes('grass') ? 0 : 25;
        else if (ailment === 'yawn') score += tv.yawn || target.status || field?.uproar ? 0 : 30;
        else if (ailment === 'infatuation') score += !tv.attract && user.gender && target.gender && user.gender !== target.gender ? 22 : 0;
        else if (ailment === 'disable') score += target.volatile?.lastMove && !tv.disabled ? 15 : 0;
        else if (ailment === 'nightmare') score += target.status === 'sleep' && !tv.nightmare ? 30 : 0;
        else if (ailment === 'no-type-immunity') score += !tv.identified && target.types.includes('ghost') && user.moves.some((m) => ['normal', 'fighting'].includes(m.type) && m.power > 0) ? 20 : 0;
        else if (ailment === 'ingrain') score += v.ingrain ? 0 : 15;
        else if (ailment === 'trap') score += tv.trap ? 0 : 10;
        else known = false;
        score *= accuracy;
    }
    // Cambios de estadísticas: subir las suyas mientras estén bajas; bajar las del rival
    if (move.statChanges?.length) {
        known = true;
        const toUser = move.statTarget === 'user';
        let stats = 0;
        for (const { stat, change } of move.statChanges) {
            const stage = (toUser ? user : target).stages?.[stat] || 0;
            if (toUser && change > 0) stats += stage < 2 ? 12 * Math.min(2, change) : stage < 4 ? 5 : 0;
            else if (!toUser && change < 0) stats += behindSub || field?.[targetSide]?.mist || blocksStatDrop(target, stat) ? 0 : stage > -2 ? 8 * Math.min(2, -change) : 2;
        }
        // Con poca vida, mejor atacar que prepararse
        if (toUser && hpRatio(user) < 0.5) stats *= 0.4;
        score += stats * (toUser ? 1 : accuracy);
    }
    // Curarse: cuanta menos vida, más
    if (move.healing > 0) {
        known = true;
        const missing = 1 - hpRatio(user);
        score += missing > 0.5 ? 50 : missing > 0.3 ? 25 : 0;
    }
    return known ? score : 5;
};

/**
 * Puntos de cada movimiento para el rival (más = mejor ahora). `ctx`: { field, side, canSwitch, targetTeamLeft, allowFlee }.
 * Dormido, solo cuentan Ronquido y Sonámbulo.
 */
export const scoreMove = (user, target, move, ctx = {}) => {
    const full = { side: 'enemy', ...ctx };
    const asleep = user.status === 'sleep' && user.sleepTurns > 0;
    if (asleep && !SLEEP_MOVES.includes(move.name)) return 1;
    const score = isStatusMove(move) ? statusScore(user, target, move, full) : damageScore(user, target, move, full);
    // Lo que le gusta (o no) a su personalidad
    const bias = PERSONALITIES[full.personality]?.bias?.[moveRole(move, user)] ?? 1;
    return score * bias;
};

/**
 * Movimiento del rival.
 * Salvajes: al azar entre los que tienen sentido ahora (no Comesueños si no duerme, etc.).
 * Entrenadores (`smart`): según su personalidad (por defecto, experto): con probabilidad `skill`, uno de los
 * de más puntos (al azar entre los que se acercan al mejor); si no, otro de los que sirven.
 * Puntos: % de vida que quita (más si debilita) o lo que aporta un movimiento de estado (ver scoreMove).
 * `ctx`: { field, side, canSwitch, targetTeamLeft, allowFlee, personality, skill }.
 */
export const chooseEnemyMove = (enemy, target, rng, { smart = false, ...ctx } = {}) => {
    const moves = usableMoves(enemy);
    if (moves.length === 0) return STRUGGLE;
    const personality = PERSONALITIES[ctx.personality] || PERSONALITIES.experto;
    const scored = moves.map((m) => ({ move: m, score: scoreMove(enemy, target, m, ctx) }));
    const useful = scored.filter((s) => s.score > 0);
    const pool = useful.length ? useful : scored;
    if (!smart) return pool[Math.floor(rng() * pool.length)].move;
    if (rng() >= (ctx.skill ?? personality.skill)) return pool[Math.floor(rng() * pool.length)].move;
    const best = Math.max(...pool.map((s) => s.score));
    const top = pool.filter((s) => s.score >= best * personality.top);
    return top[Math.floor(rng() * top.length)].move;
};

/** ¿Tiene el movimiento elegido por adelantado (cargando o recargando)? */
export const isLocked = (combatant) => Boolean(combatant.volatile?.charging || combatant.volatile?.recharge
    || combatant.volatile?.rampage || combatant.volatile?.rolling || combatant.volatile?.uproar);
/** Movimiento al que está atado (cargando, Saña, Rodar, Alboroto...) o null. */
const lockedMoveName = (combatant) => combatant.volatile?.charging || combatant.volatile?.rampage?.move
    || combatant.volatile?.rolling?.move || combatant.volatile?.uproar?.move || null;

/** Movimiento del jugador por índice; si no quedan PP en ninguno, Forcejeo. */
export const pickPlayerMove = (player, moveIndex) => {
    // Cargando o recargando: el motor decide (ver resolveTurn)
    if (isLocked(player)) return player.moves.find((m) => m.name === lockedMoveName(player)) || STRUGGLE;
    if (usableMoves(player).length === 0) return STRUGGLE;
    const move = player.moves[moveIndex];
    if (!move) throw new Error('Movimiento no válido');
    if (move.ppLeft <= 0) throw new Error('No quedan PP para ese movimiento');
    const restriction = moveRestriction(player, move);
    if (restriction) throw new Error(RESTRICTION_TEXT[restriction]);
    return move;
};

const clone = (c) => ({
    ...c,
    status: c.status || null,
    sleepTurns: c.sleepTurns || 0,
    stats: { ...c.stats },
    stages: { ...emptyStages(), ...c.stages },
    volatile: { ...(c.volatile || {}), ...(c.volatile?.bide ? { bide: { ...c.volatile.bide } } : {}) },
    moves: c.moves.map((m) => ({ ...m })),
});

const cloneSide = (side = {}) => ({ ...side, ...(side.future ? { future: { ...side.future } } : {}), ...(side.wish ? { wish: { ...side.wish } } : {}) });
const cloneField = (f) => ({
    weather: f?.weather ? { ...f.weather } : null,
    player: cloneSide(f?.player),
    enemy: cloneSide(f?.enemy),
});

const other = (side) => (side === 'player' ? 'enemy' : 'player');

/** Intenta provocar un estado. Devuelve true si se aplica. */
export const applyStatus = (target, status, side, rng, events, field = null) => {
    if (!STATUSES.includes(status) || target.hp === 0 || target.status) return false;
    if (STATUS_IMMUNITY[status].some((t) => target.types.includes(t))) return false;
    if (blocksStatus(target, status)) {
        events.push({ type: 'blocked', side, pokemon: target.name, reason: 'ability', ability: target.ability });
        return false;
    }
    if (field?.[side]?.safeguard) {
        events.push({ type: 'blocked', side, pokemon: target.name, reason: 'safeguard' });
        return false;
    }
    // Alboroto: nadie se duerme mientras dura
    if (status === 'sleep' && field?.uproar) {
        events.push({ type: 'blocked', side, pokemon: target.name, reason: 'uproar' });
        return false;
    }
    target.status = status;
    if (status === 'sleep') target.sleepTurns = 1 + Math.floor(rng() * 3);
    events.push({ type: 'status', side, pokemon: target.name, status });
    if (curesStatusAtOnce(target)) {
        target.status = null;
        target.sleepTurns = 0;
        useUpItem(target, side, events, { cured: status });
    }
    return true;
};

/** Gasta el objeto equipado (bayas, Banda focus...) y lo cuenta. */
const useUpItem = (who, side, events, extra = {}) => {
    events.push({ type: 'item-used', side, pokemon: who.name, item: who.heldItem, ...extra });
    if (who.volatile) who.volatile.usedItem = who.heldItem; // Reciclaje
    who.heldItem = null;
};

/** Baya de curación: se la come si le queda la mitad de la vida o menos. */
const checkBerry = (who, side, events) => {
    const amount = berryHeal(who);
    if (!amount) return;
    const item = who.heldItem;
    who.heldItem = null;
    if (who.volatile) who.volatile.usedItem = item; // Reciclaje
    const healed = Math.min(who.maxHp - who.hp, amount);
    who.hp += healed;
    events.push({ type: 'item-used', side, pokemon: who.name, item, amount: healed, hp: who.hp });
};

/**
 * Sale a luchar (o aún no había hecho efecto): Intimidación, Llovizna, Sequía, Chorro Arena.
 * Se apunta en `volatile.entered` para que pase una sola vez por pokemon.
 */
const enterBattle = (c, side, opponent, events, field) => {
    if (c.volatile.entered || c.hp === 0) return;
    c.volatile.entered = true;
    // Púas: daño al salir (no a los voladores ni con Levitación)
    const layers = field[side]?.spikes || 0;
    if (layers > 0 && !c.types.includes('flying') && c.ability !== 'levitate') {
        hurt(c, c.maxHp * SPIKES_DAMAGE[Math.min(3, layers)], side, events, 'spikes-damage');
        if (c.hp === 0) return;
    }
    let effect = entryEffect(c);
    if (!effect) return;
    // Calco: copia la habilidad del rival (y la usa al momento si es de las que actúan al salir)
    if (effect.trace) {
        if (!opponent.ability || opponent.ability === 'trace' || opponent.hp === 0) return;
        events.push({ type: 'ability', side, pokemon: c.name, ability: c.ability, traced: opponent.ability });
        c.ability = opponent.ability;
        c.volatile.traced = opponent.ability;
        effect = entryEffect(c);
        if (!effect) return;
    }
    events.push({ type: 'ability', side, pokemon: c.name, ability: c.ability });
    if (effect.intimidate && opponent.hp > 0) {
        if (blocksStatDrop(opponent, 'attack')) events.push({ type: 'blocked', side: other(side), pokemon: opponent.name, reason: 'ability', ability: opponent.ability });
        else applyStat(opponent, 'attack', -1, other(side), events);
    }
    if (effect.weather && field.weather?.type !== effect.weather) {
        field.weather = { type: effect.weather, turns: 5 };
        events.push({ type: 'weather', weather: effect.weather });
    }
};

/**
 * Deja de luchar (cambio de pokemon en PvP, donde el combatiente se guarda tal cual):
 * deshace Transformación y Conversión y borra los efectos temporales.
 */
export const leaveBattle = (c) => {
    const v = c.volatile || {};
    // Cura Natural: se cura al retirarse
    if (naturalCure(c) && c.hp > 0) {
        c.status = null;
        c.sleepTurns = 0;
    }
    if (v.transform?.original) Object.assign(c, v.transform.original);
    if (v.baseTypes) c.types = [...v.baseTypes];
    c.volatile = {};
    return c;
};

const applyStat = (who, stat, change, side, events) => {
    const before = who.stages[stat] || 0;
    const after = Math.max(-6, Math.min(6, before + change));
    who.stages[stat] = after;
    events.push({ type: 'stat', side, pokemon: who.name, stat, change: after - before });
    return after !== before;
};

const heal = (who, amount, side, events, reason) => {
    const healed = Math.min(who.maxHp - who.hp, Math.max(1, Math.floor(amount)));
    if (healed <= 0) return false;
    who.hp += healed;
    events.push({ type: 'heal', side, pokemon: who.name, amount: healed, hp: who.hp, ...(reason ? { reason } : {}) });
    return true;
};

const hurt = (who, damage, side, events, type, extra = {}) => {
    const amount = Math.min(who.hp, Math.max(1, Math.floor(damage)));
    who.hp -= amount;
    events.push({ type, side, pokemon: who.name, damage: amount, hp: who.hp, ...extra });
    if (who.hp === 0) events.push({ type: 'faint', side, pokemon: who.name });
    return amount;
};

/**
 * Efectos temporales (confusión, atrapar, Drenadoras...). Devuelve true si se aplica.
 * `move` es el movimiento que lo provoca.
 */
const applyVolatile = (target, ailment, side, move, rng, events) => {
    const v = target.volatile;
    if (ailment === 'confusion' && blocksConfusion(target)) {
        events.push({ type: 'blocked', side, pokemon: target.name, reason: 'ability', ability: target.ability });
        return false;
    }
    const turns = () => {
        const min = move.minTurns || 2;
        const max = move.maxTurns || min + 3;
        return min + Math.floor(rng() * (max - min + 1));
    };
    const push = (effect, extra = {}) => events.push({ type: 'volatile', side, pokemon: target.name, effect, ...extra });
    switch (ailment) {
        case 'confusion':
            if (v.confusion) return false;
            // 2-5: se descuenta al intentar moverse, antes de mirar si se hiere. Así dura de 1 a 4 turnos de verdad
            // (con 1 se le pasaba en el primer intento, incluso en el mismo turno en que le confundían)
            v.confusion = 2 + Math.floor(rng() * 4);
            push('confusion');
            return true;
        case 'trap':
            if (v.trap) return false;
            v.trap = { turns: move.minTurns ? turns() : 4 + Math.floor(rng() * 2), move: move.label || move.name };
            push('trap', { move: move.label || move.name });
            return true;
        case 'leech-seed':
            if (v.leechSeed || target.types.includes('grass')) return false;
            v.leechSeed = true;
            push('leech-seed');
            return true;
        case 'yawn':
            if (v.yawn || target.status) return false;
            v.yawn = 2;
            push('yawn');
            return true;
        case 'nightmare':
            if (v.nightmare || target.status !== 'sleep') return false;
            v.nightmare = true;
            push('nightmare');
            return true;
        case 'disable':
            if (!v.lastMove || v.disabled) return false;
            v.disabled = { move: v.lastMove, turns: 4 };
            push('disable', { move: v.lastMoveLabel || v.lastMove });
            return true;
        case 'no-type-immunity':
            if (v.identified) return false;
            v.identified = true;
            push('identified');
            return true;
        default:
            return false;
    }
};

/** ¿Puede moverse este turno? (recarga, retroceso, sueño, congelación, parálisis, confusión) */
const canAct = (attacker, side, rng, events, move, defender = null, field = null) => {
    const v = attacker.volatile;
    if (v.recharge) {
        v.recharge = false;
        events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'recharge' });
        return false;
    }
    if (v.flinch) {
        events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'flinch' });
        return false;
    }
    // Ausente: un turno sí y otro no
    if (v.truantLoaf) {
        v.truantLoaf = false;
        events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'truant' });
        return false;
    }
    if (attacker.status === 'sleep') {
        if (attacker.sleepTurns > 0 && !field?.uproar) {
            // Madrugar: se despierta el doble de rápido
            attacker.sleepTurns = Math.max(0, attacker.sleepTurns - sleepStep(attacker));
            // Ronquido y Sonámbulo se usan dormido
            if (!SLEEP_MOVES.includes(move?.name)) {
                events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'sleep' });
                return false;
            }
            events.push({ type: 'asleep', side, pokemon: attacker.name });
        } else {
            attacker.status = null;
            v.nightmare = false;
            events.push({ type: 'wake', side, pokemon: attacker.name });
        }
    }
    if (attacker.status === 'freeze') {
        // Rueda fuego y Fuego sagrado descongelan al que los usa
        if (rng() < 0.2 || THAW_MOVES.includes(move?.name)) {
            attacker.status = null;
            events.push({ type: 'thaw', side, pokemon: attacker.name });
        } else {
            events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'freeze' });
            return false;
        }
    }
    if (attacker.status === 'paralysis' && rng() < 0.25) {
        events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'paralysis' });
        return false;
    }
    // Enamorado (Atracción): solo de quien le enamoró; la mitad de las veces no ataca
    if (v.attract) {
        if (!defender || v.attract !== defender.id) {
            delete v.attract;
        } else {
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'attract', active: true });
            if (rng() < 0.5) {
                events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'attract' });
                return false;
            }
        }
    }
    // Anulación, Mofa, Tormento (no si el movimiento le tiene atado: Saña, carga...)
    const restriction = lockedMoveName(attacker) === move?.name ? null : moveRestriction(attacker, move);
    if (restriction) {
        events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: restriction, move: move.label || move.name });
        return false;
    }
    if (v.confusion) {
        v.confusion -= 1;
        if (v.confusion <= 0) {
            delete v.confusion;
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'confusion', end: true });
        } else {
            // Se avisa en cada intento, como en los juegos (si no, parece que no hace nada)
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'confusion', tick: true });
        }
        if (v.confusion && rng() < 1 / 3) {
            // Se golpea a sí mismo: 40 de potencia, físico y sin tipo
            const self = { name: 'confusion-hit', power: 40, accuracy: null, damageClass: 'physical', type: 'typeless', relations: { double: [], half: [], none: [] } };
            const { damage } = calcDamage({ ...attacker, volatile: {} }, { ...attacker, volatile: {}, types: [] }, self, () => 0.99);
            hurt(attacker, damage, side, events, 'confusion-hurt');
            return false;
        }
    }
    return true;
};

/** Quita el estado alterado (y lo que depende de él). */
const cureStatus = (who) => {
    who.status = null;
    who.sleepTurns = 0;
    delete who.volatile.toxic;
    delete who.volatile.nightmare;
};

/** Atracción: solo entre pokemon de distinto sexo (los que no tienen sexo, nunca). */
const infatuate = (attacker, defender, side, events) => {
    const v = defender.volatile;
    if (!attacker.gender || !defender.gender || attacker.gender === defender.gender || v.attract) return false;
    if (blocksAttract(defender)) {
        events.push({ type: 'blocked', side, pokemon: defender.name, reason: 'ability', ability: defender.ability });
        return false;
    }
    v.attract = attacker.id;
    events.push({ type: 'volatile', side, pokemon: defender.name, effect: 'attract' });
    return true;
};

/** El movimiento falla sin hacer nada (Comesueños sin dormir, Sorpresa tarde, Ronquido despierto...). */
const failMove = (attacker, defender, move, side, events) => {
    events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
        moveType: move.type, damageClass: move.damageClass, damage: 0, targetHp: defender.hp, noEffect: true, failed: true });
};

/**
 * Potencia según la situación: Imagen (con estado), Estímulo (rival paralizado), Desquite (si le han
 * golpeado antes este turno), Meteorobola (con clima, y cambia de tipo), Rodar / Bola hielo y Corte furia
 * (crecen con cada golpe seguido; Rodar dobla tras Rizo defensa).
 */
const poweredMove = (attacker, defender, move, field) => {
    const v = attacker.volatile;
    let power = move.power;
    let extra = null;
    switch (move.name) {
        case 'facade':
            if (['burn', 'poison', 'paralysis'].includes(attacker.status)) power *= 2;
            break;
        case 'smelling-salts':
            if (defender.status === 'paralysis') power *= 2;
            break;
        case 'revenge':
            if (v.lastDamage) power *= 2;
            break;
        case 'weather-ball': {
            const type = WEATHER_BALL_TYPES[field?.weather?.type];
            if (type) {
                power *= 2;
                extra = { type, relations: TYPE_RELATIONS[type] };
            }
            break;
        }
        case 'rollout':
        case 'ice-ball':
            power *= 2 ** Math.min(4, v.rolling?.count || 0) * (v.defenseCurl ? 2 : 1);
            break;
        case 'fury-cutter':
            power = Math.min(160, power * 2 ** Math.min(4, v.furyCutter || 0));
            break;
        default:
            break;
    }
    return power === move.power && !extra ? move : { ...move, power, ...(extra || {}) };
};

/** Premonición / Deseo oculto: el daño se calcula ahora (sin tipo) y llega dos turnos después. */
const foresee = (attacker, defender, move, side, rng, events, field) => {
    const targetSide = other(side);
    if (field[targetSide].future) return failMove(attacker, defender, move, side, events);
    const { damage } = calcDamage(attacker, { ...defender, volatile: {} },
        { ...move, type: 'typeless', relations: NO_RELATIONS, accuracy: null }, rng, field, targetSide);
    field[targetSide].future = { turns: 3, damage, move: move.label || move.name, pokemon: attacker.name };
    events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
        moveType: move.type, damageClass: move.damageClass, damage: 0, targetHp: defender.hp, future: true });
    events.push({ type: 'foresee', side, pokemon: attacker.name, move: move.label || move.name });
};

/** Saña, Enfado, Danza pétalo: 2-3 turnos seguidos; al acabar, se confunde. */
const rampageStep = (attacker, move, side, rng, events) => {
    const v = attacker.volatile;
    if (!v.rampage) {
        v.rampage = { move: move.name, turns: 1 + Math.floor(rng() * 2) };
        return;
    }
    v.rampage.turns -= 1;
    if (v.rampage.turns > 0) return;
    delete v.rampage;
    events.push({ type: 'fatigue', side, pokemon: attacker.name });
    applyVolatile(attacker, 'confusion', side, move, rng, events);
};

/** Alboroto: 2-5 turnos seguidos; mientras dura, nadie duerme (los dormidos se despiertan). */
const uproarStep = (attacker, defender, side, rng, events, field) => {
    const v = attacker.volatile;
    if (!v.uproar) {
        v.uproar = { move: 'uproar', turns: 1 + Math.floor(rng() * 4) };
        field.uproar = true;
        events.push({ type: 'uproar', side, pokemon: attacker.name });
        for (const [who, whoSide] of [[attacker, side], [defender, other(side)]]) {
            if (who.status === 'sleep' && who.hp > 0) {
                who.status = null;
                who.sleepTurns = 0;
                events.push({ type: 'wake', side: whoSide, pokemon: who.name });
            }
        }
        return;
    }
    v.uproar = { ...v.uproar, turns: v.uproar.turns - 1 };
    if (v.uproar.turns > 0) return;
    delete v.uproar;
    field.uproar = Boolean(defender.volatile?.uproar);
    events.push({ type: 'uproar', side, pokemon: attacker.name, end: true });
};

/**
 * Ha debilitado al rival: Mismo destino (cae también el atacante) y Legado
 * (el movimiento que lo ha debilitado se queda sin PP).
 */
const afterKo = (attacker, defender, move, side, events) => {
    const dv = defender.volatile;
    if (dv.grudge && !move.name.startsWith('struggle')) {
        const own = attacker.moves.find((m) => m.name === move.name);
        if (own && Number.isFinite(own.ppLeft)) {
            own.ppLeft = 0;
            events.push({ type: 'grudge', side, pokemon: attacker.name, move: move.label || move.name });
        }
    }
    if (dv.destinyBond && attacker.hp > 0) {
        attacker.hp = 0;
        events.push({ type: 'destiny-bond', side, pokemon: attacker.name, by: defender.name });
    }
};

/** Movimientos con un efecto propio que no describe la categoría de PokeAPI. */
const specialMove = (attacker, defender, move, side, rng, events, field, ctx) => {
    const v = attacker.volatile;
    switch (move.name) {
        case 'rest':
            if (attacker.hp === attacker.maxHp || field.uproar) return false;
            attacker.hp = attacker.maxHp;
            attacker.status = 'sleep';
            attacker.sleepTurns = 2;
            events.push({ type: 'rest', side, pokemon: attacker.name, hp: attacker.hp });
            return true;
        case 'haze':
            attacker.stages = emptyStages();
            defender.stages = emptyStages();
            events.push({ type: 'haze' });
            return true;
        case 'focus-energy':
            if (v.focusEnergy) return false;
            v.focusEnergy = true;
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'focus-energy' });
            return true;
        case 'belly-drum':
            if (attacker.hp <= attacker.maxHp / 2 || attacker.stages.attack >= 6) return false;
            attacker.hp -= Math.floor(attacker.maxHp / 2);
            attacker.stages.attack = 6;
            events.push({ type: 'belly-drum', side, pokemon: attacker.name, hp: attacker.hp });
            return true;
        case 'pain-split': {
            const average = Math.floor((attacker.hp + defender.hp) / 2);
            attacker.hp = Math.min(attacker.maxHp, average);
            defender.hp = Math.min(defender.maxHp, average);
            events.push({ type: 'pain-split', side, [side + 'Hp']: attacker.hp, [other(side) + 'Hp']: defender.hp });
            return true;
        }
        case 'splash':
            events.push({ type: 'splash', side, pokemon: attacker.name });
            return true;
        case 'perish-song':
            for (const [who, whoSide] of [[attacker, side], [defender, other(side)]]) {
                if (who.volatile.perish == null && who.hp > 0) {
                    who.volatile.perish = 3;
                    events.push({ type: 'volatile', side: whoSide, pokemon: who.name, effect: 'perish', count: 3 });
                }
            }
            return true;
        case 'ingrain':
            if (v.ingrain) return false;
            v.ingrain = true;
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'ingrain' });
            return true;
        case 'substitute': {
            // Sustituto: gasta un cuarto de la vida; los golpes le dan al muñeco hasta romperlo
            const cost = Math.floor(attacker.maxHp / 4);
            if (v.substitute || attacker.hp <= cost) return false;
            attacker.hp -= cost;
            v.substitute = cost;
            events.push({ type: 'substitute', side, pokemon: attacker.name, phase: 'make', hp: attacker.hp });
            return true;
        }
        case 'transform': {
            // Transformación: copia estadísticas (menos PS), tipos, habilidad, etapas y movimientos (5 PP cada uno)
            if (v.transform || defender.volatile?.transform) return false;
            const original = { stats: { ...attacker.stats }, types: [...attacker.types], moves: attacker.moves.map((m) => ({ ...m })), ability: attacker.ability };
            const copy = { stats: { ...defender.stats }, types: [...defender.types], ability: defender.ability,
                moves: defender.moves.filter((m) => m.name !== 'transform').map((m) => ({ ...m, pp: 5, ppLeft: 5 })) };
            v.transform = { ...copy, original };
            Object.assign(attacker, { stats: copy.stats, types: copy.types, ability: copy.ability, moves: copy.moves, stages: { ...defender.stages } });
            events.push({ type: 'transform', side, pokemon: attacker.name, into: defender.name });
            return true;
        }
        case 'conversion': {
            // Pasa a ser del tipo de su primer movimiento que no sea de su tipo actual
            const type = attacker.moves.map((m) => m.type).find((t) => t && t !== 'typeless' && !attacker.types.includes(t));
            if (!type) return false;
            if (!v.baseTypes) v.baseTypes = [...attacker.types];
            attacker.types = [type];
            v.typeOverride = [type];
            events.push({ type: 'conversion', side, pokemon: attacker.name, newType: type });
            return true;
        }
        case 'bide': {
            // Venganza: aguanta dos turnos y después devuelve el doble del daño recibido
            if (!v.bide) {
                v.bide = { turns: 2, damage: 0 };
                events.push({ type: 'bide', side, pokemon: attacker.name, phase: 'start' });
                return true;
            }
            v.bide.turns -= 1;
            if (v.bide.turns > 0) {
                events.push({ type: 'bide', side, pokemon: attacker.name, phase: 'store' });
                return true;
            }
            const stored = v.bide.damage;
            delete v.bide;
            if (stored <= 0) return false;
            const damage = Math.min(defender.hp, stored * 2);
            defender.hp -= damage;
            ctx.moveEvent.damage = damage;
            ctx.moveEvent.targetHp = defender.hp;
            events.push({ type: 'bide', side, pokemon: attacker.name, phase: 'release' });
            if (defender.hp === 0) events.push({ type: 'faint', side: other(side), pokemon: defender.name });
            return true;
        }
        case 'counter':
        case 'mirror-coat':
        case 'metal-burst': {
            // Contraataque y Manto espejo devuelven el doble del daño físico o especial recibido este turno;
            // Repr. metal, 1,5 veces el de cualquier tipo
            const wanted = { counter: 'physical', 'mirror-coat': 'special' }[move.name];
            if (!v.lastDamage || (wanted && v.lastDamage.damageClass !== wanted)) return false;
            const damage = Math.min(defender.hp, Math.floor(v.lastDamage.amount * (wanted ? 2 : 1.5)));
            defender.hp -= damage;
            ctx.moveEvent.damage = damage;
            ctx.moveEvent.targetHp = defender.hp;
            if (defender.hp === 0) events.push({ type: 'faint', side: other(side), pokemon: defender.name });
            return true;
        }
        case 'curse': {
            // Maldición: los fantasma pagan la mitad de su vida y el rival pierde 1/4 cada turno;
            // los demás bajan su velocidad y suben ataque y defensa
            ctx.skipGeneric = true;
            if (attacker.types.includes('ghost')) {
                if (defender.volatile.curse) return false;
                hurt(attacker, attacker.maxHp / 2, side, events, 'curse-cost');
                defender.volatile.curse = true;
                events.push({ type: 'volatile', side: other(side), pokemon: defender.name, effect: 'curse', by: attacker.name });
                return true;
            }
            let changed = applyStat(attacker, 'speed', -1, side, events);
            changed = applyStat(attacker, 'attack', 1, side, events) || changed;
            return applyStat(attacker, 'defense', 1, side, events) || changed;
        }
        case 'heal-bell':
        case 'aromatherapy':
            // Cura a todo el equipo (el resto del equipo, en el servidor: evento 'heal-bell')
            cureStatus(attacker);
            events.push({ type: 'heal-bell', side, pokemon: attacker.name, move: move.label || move.name });
            return true;
        case 'refresh':
            if (!['burn', 'poison', 'paralysis'].includes(attacker.status)) return false;
            cureStatus(attacker);
            events.push({ type: 'status-cured', side, pokemon: attacker.name });
            return true;
        case 'mean-look':
        case 'block':
        case 'spider-web':
            if (defender.volatile.cantEscape === attacker.id) return false;
            defender.volatile.cantEscape = attacker.id;
            events.push({ type: 'volatile', side: other(side), pokemon: defender.name, effect: 'cant-escape' });
            return true;
        case 'lock-on':
        case 'mind-reader':
            // Dura hasta el siguiente movimiento (este turno y el siguiente)
            v.lockOn = 2;
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'lock-on', target: defender.name });
            return true;
        case 'rapid-spin': {
            // Tras golpear: se libera de atrapar y de las Drenadoras, y quita las Púas de su lado
            const freed = [v.trap && 'trap', v.leechSeed && 'leech-seed', field[side]?.spikes && 'spikes'].filter(Boolean);
            delete v.trap;
            delete v.leechSeed;
            delete field[side].spikes;
            if (freed.length) events.push({ type: 'rapid-spin', side, pokemon: attacker.name, freed });
            return null;
        }
        case 'smelling-salts':
            // Estímulo: cura la parálisis del rival (después del golpe doble)
            if (defender.status === 'paralysis' && defender.hp > 0) {
                defender.status = null;
                events.push({ type: 'status-cured', side: other(side), pokemon: defender.name });
            }
            return null;
        case 'taunt':
            // Mofa: el rival no puede usar movimientos de estado (este turno y los dos siguientes)
            if (defender.volatile.taunt) return false;
            defender.volatile.taunt = 3;
            events.push({ type: 'volatile', side: other(side), pokemon: defender.name, effect: 'taunt' });
            return true;
        case 'encore': {
            // Otra vez: el rival repite su último movimiento 2-5 turnos
            const dv = defender.volatile;
            const last = defender.moves.find((m) => m.name === dv.lastMove);
            if (dv.encore || !last || last.ppLeft <= 0 || NO_ENCORE.includes(last.name)) return false;
            dv.encore = { move: last.name, label: last.label || last.name, turns: 3 + Math.floor(rng() * 4) };
            events.push({ type: 'volatile', side: other(side), pokemon: defender.name, effect: 'encore', move: last.label || last.name });
            return true;
        }
        case 'torment':
            if (defender.volatile.torment) return false;
            defender.volatile.torment = true;
            events.push({ type: 'volatile', side: other(side), pokemon: defender.name, effect: 'torment' });
            return true;
        case 'spite': {
            // Rencor: quita 2-5 PP al último movimiento del rival
            const last = defender.moves.find((m) => m.name === defender.volatile.lastMove);
            if (!last || !(last.ppLeft > 0) || !Number.isFinite(last.ppLeft)) return false;
            const amount = Math.min(last.ppLeft, 2 + Math.floor(rng() * 4));
            last.ppLeft -= amount;
            events.push({ type: 'spite', side: other(side), pokemon: defender.name, move: last.label || last.name, amount });
            return true;
        }
        case 'destiny-bond':
            v.destinyBond = true;
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'destiny-bond' });
            return true;
        case 'grudge':
            v.grudge = true;
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'grudge' });
            return true;
        case 'stockpile':
            if ((v.stockpile || 0) >= 3) return false;
            v.stockpile = (v.stockpile || 0) + 1;
            events.push({ type: 'stockpile', side, pokemon: attacker.name, count: v.stockpile });
            return true;
        case 'spit-up':
            // La potencia ya contaba las Reservas: se gastan
            delete v.stockpile;
            return null;
        case 'swallow': {
            // Tragar: cura 1/4, 1/2 o toda la vida según las Reservas
            ctx.skipGeneric = true;
            if (!v.stockpile) return false;
            const fraction = [0, 1 / 4, 1 / 2, 1][v.stockpile];
            delete v.stockpile;
            return heal(attacker, attacker.maxHp * fraction, side, events);
        }
        case 'wish':
            // Deseo: al final del turno siguiente, quien esté luchando en ese lado recupera la mitad de la vida de quien lo pidió
            if (field[side].wish) return false;
            field[side].wish = { turns: 2, amount: Math.floor(attacker.maxHp / 2), pokemon: attacker.name };
            events.push({ type: 'wish', side, pokemon: attacker.name });
            return true;
        case 'psych-up':
            // Más psique: copia las etapas del rival
            attacker.stages = { ...emptyStages(), ...defender.stages };
            events.push({ type: 'psych-up', side, pokemon: attacker.name, target: defender.name });
            return true;
        case 'baton-pass':
            // Relevo: sale otro del equipo con sus etapas y algunos efectos (el cambio lo hace el servidor)
            if (!ctx.canSwitch?.[side]) return false;
            ctx.batonPass = true;
            events.push({ type: 'baton-pass', side, pokemon: attacker.name });
            return true;
        case 'spikes': {
            const target = other(side);
            if ((field[target].spikes || 0) >= 3) return false;
            field[target].spikes = (field[target].spikes || 0) + 1;
            events.push({ type: 'spikes', side: target, layers: field[target].spikes });
            return true;
        }
        case 'thief':
        case 'covet':
            // Ladrón / Antojo: tras golpear, se queda el objeto del rival si no lleva ninguno (Viscosidad lo impide)
            if (!attacker.heldItem && defender.heldItem && ctx.moveEvent?.damage > 0 && !stickyHold(defender)) {
                attacker.heldItem = defender.heldItem;
                defender.heldItem = null;
                events.push({ type: 'item-stolen', side, pokemon: attacker.name, from: defender.name, item: attacker.heldItem });
            }
            return null;
        case 'knock-off':
            // Desarme: el rival pierde su objeto durante el combate
            if (defender.heldItem && ctx.moveEvent?.damage > 0 && !stickyHold(defender)) {
                events.push({ type: 'knocked-off', side: other(side), pokemon: defender.name, item: defender.heldItem });
                defender.heldItem = null;
            }
            return null;
        case 'trick': {
            // Truco: intercambia los objetos
            if ((!attacker.heldItem && !defender.heldItem) || stickyHold(defender)) return false;
            const mine = attacker.heldItem;
            attacker.heldItem = defender.heldItem;
            defender.heldItem = mine;
            events.push({ type: 'trick', side, pokemon: attacker.name, target: defender.name, got: attacker.heldItem, gave: defender.heldItem });
            return true;
        }
        case 'recycle':
            // Reciclaje: recupera el último objeto que gastó
            if (attacker.heldItem || !v.usedItem) return false;
            attacker.heldItem = v.usedItem;
            delete v.usedItem;
            events.push({ type: 'recycle', side, pokemon: attacker.name, item: attacker.heldItem });
            return true;
        case 'pay-day':
            // Día de pago: monedas al terminar el combate (el servidor las suma si gana el jugador)
            events.push({ type: 'pay-day', side, pokemon: attacker.name, amount: attacker.level * 5 });
            return null;
        default:
            break;
    }
    if (move.name === 'endure') {
        // Aguante: este turno no puede caer (le deja con 1 PS). Seguido, cada vez más difícil (como Protección)
        const chance = 1 / 2 ** (v.protectStreak || 0);
        if (!ctx.first || rng() >= chance) {
            v.protectStreak = 0;
            return false;
        }
        v.enduring = true;
        v.protectStreak = (v.protectStreak || 0) + 1;
        events.push({ type: 'braced', side, pokemon: attacker.name });
        return true;
    }
    if (PROTECT_MOVES.includes(move.name)) {
        // Cada uso seguido tiene la mitad de probabilidad
        const chance = 1 / 2 ** (v.protectStreak || 0);
        if (!ctx.first || rng() >= chance) {
            v.protectStreak = 0;
            return false;
        }
        v.protect = true;
        v.protectStreak = (v.protectStreak || 0) + 1;
        events.push({ type: 'protect', side, pokemon: attacker.name });
        return true;
    }
    if (WEATHER_MOVES[move.name]) {
        const weather = WEATHER_MOVES[move.name];
        if (field.weather?.type === weather) return false;
        field.weather = { type: weather, turns: 5 };
        events.push({ type: 'weather', weather });
        return true;
    }
    if (SCREEN_MOVES[move.name]) {
        const key = SCREEN_MOVES[move.name];
        if (field[side][key]) return false;
        field[side][key] = 5;
        events.push({ type: 'screen', side, screen: key });
        return true;
    }
    if (FLEE_MOVES.includes(move.name)) {
        // Solo contra salvajes (contra entrenadores y en PvP no hace nada); Ventosas aguanta Rugido y Remolino
        if (!ctx.allowFlee || (move.name !== 'teleport' && suctionCups(defender))) return false;
        events.push({ type: 'flee', side, pokemon: attacker.name, move: move.label || move.name, target: move.name === 'teleport' ? side : other(side) });
        ctx.fled = true;
        return true;
    }
    return null; // no es especial
};

const hitCount = (move, rng) => {
    if (move.name === 'triple-kick') return 3;
    if (!move.maxHits || move.maxHits <= 1) return 1;
    if (move.minHits === move.maxHits) return move.maxHits;
    // 2-5 golpes: 2 y 3 más probables
    const roll = rng();
    const count = roll < 0.35 ? 2 : roll < 0.7 ? 3 : roll < 0.85 ? 4 : 5;
    return Math.max(move.minHits || 2, Math.min(move.maxHits, count));
};

/** Movimientos que usan otro movimiento (ver useMove). */
const CALLING_MOVES = ['mirror-move', 'metronome', 'mimic', 'sleep-talk'];
// Metrónomo no puede sacar estos (se llamarían a sí mismos o no tienen sentido aquí)
const METRONOME_BANNED = ['metronome', 'mirror-move', 'mimic', 'sleep-talk', 'struggle', 'sketch', 'transform', 'substitute', 'bide', 'counter', 'mirror-coat', 'metal-burst', 'protect', 'detect', 'endure',
    'focus-punch', 'thief', 'covet', 'trick', 'destiny-bond'];

/** El movimiento que usa un movimiento "llamador", o null si falla. */
const calledMove = (attacker, defender, move, rng, ctx) => {
    if (move.name === 'mirror-move') {
        const last = defender.volatile.lastMove;
        if (!last || CALLING_MOVES.includes(last)) return null;
        return defender.moves?.find((m) => m.name === last) || null;
    }
    if (move.name === 'sleep-talk') {
        // Sonámbulo: uno de sus otros movimientos al azar, solo dormido
        if (attacker.status !== 'sleep') return null;
        const banned = ['sleep-talk', 'bide', 'focus-punch', 'uproar', ...CALLING_MOVES, ...Object.keys(CHARGE_MOVES)];
        const pool = attacker.moves.filter((m) => !banned.includes(m.name));
        return pool.length ? pool[Math.floor(rng() * pool.length)] : null;
    }
    if (move.name === 'metronome') {
        const pool = (ctx.metronomePool || []).filter((m) => !METRONOME_BANNED.includes(m.name));
        return pool.length ? pool[Math.floor(rng() * pool.length)] : null;
    }
    // Mimético: si ya copió un movimiento en este combate, usa ese
    return attacker.volatile.mimic || null;
};

/** Mimético: copia el último movimiento del rival para el resto del combate (sustituye a Mimético). */
const mimic = (attacker, defender, move, side, events) => {
    const last = defender.moves?.find((m) => m.name === defender.volatile.lastMove);
    const ok = last && !CALLING_MOVES.includes(last.name) && last.name !== 'struggle';
    if (ok) attacker.volatile.mimic = { ...last, ppLeft: 5, pp: 5 };
    attacker.volatile.lastMove = move.name;
    events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
        moveType: move.type, damageClass: 'status', damage: 0, targetHp: defender.hp, noEffect: !ok });
    if (ok) events.push({ type: 'mimic', side, pokemon: attacker.name, copied: last.label || last.name });
};

const useMove = (attacker, defender, move, side, rng, events, field, ctx) => {
    const v = attacker.volatile;
    const charge = CHARGE_MOVES[move.name];
    const continuing = v.charging === move.name;
    // Saña, Rodar...: los PP se gastan solo en el primer turno
    const repeating = v.rampage?.move === move.name || v.rolling?.move === move.name || v.uproar?.move === move.name;
    // Mismo destino y Legado duran hasta que vuelve a moverse; Furia, mientras siga usándola
    if (!ctx.called) {
        delete v.destinyBond;
        delete v.grudge;
    }
    if (move.name !== 'rage') delete v.rage;

    // PP: al cargar se gastan en el primer turno (los movimientos llamados por otro no gastan)
    if (!continuing && !repeating && !ctx.called) {
        const own = attacker.moves.find((m) => m.name === move.name);
        // Presión: contra él se gasta un PP más
        const againstFoe = !['user', 'users-field', 'entire-field', 'user-and-allies'].includes(move.target);
        if (own) own.ppLeft = Math.max(0, own.ppLeft - 1 - (againstFoe ? extraPpCost(defender) : 0));
    }
    // Movimientos que usan otro: Mov. espejo (el último del rival), Metrónomo (uno al azar)
    // y Mimético cuando ya ha copiado uno. El movimiento llamado no gasta PP.
    if (CALLING_MOVES.includes(move.name) && !ctx.called) {
        const called = calledMove(attacker, defender, move, rng, ctx);
        if (!called) {
            if (move.name === 'mimic') return mimic(attacker, defender, move, side, events);
            events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
                moveType: move.type, damageClass: 'status', damage: 0, targetHp: defender.hp, noEffect: true });
            return;
        }
        events.push({ type: 'calls', side, pokemon: attacker.name, move: move.label || move.name, called: called.label || called.name });
        return useMove(attacker, defender, called, side, rng, events, field, { ...ctx, called: true });
    }
    if (!ctx.called) {
        v.lastMove = move.name;
        v.lastMoveLabel = move.label || move.name;
    }
    if (!PROTECT_MOVES.includes(move.name) && move.name !== 'endure') v.protectStreak = 0;
    // Corte furia: la racha se rompe al usar otro movimiento
    if (move.name !== 'fury-cutter') delete v.furyCutter;
    if (move.name === 'defense-curl') v.defenseCurl = true;
    if (move.name === 'rage') v.rage = true;

    // Primer turno de un movimiento de carga (Rayo solar con sol no carga)
    if (charge && !continuing && !(charge.sunSkip && field.weather?.type === 'sun')) {
        v.charging = move.name;
        if (charge.invulnerable) v.invulnerable = charge.invulnerable;
        events.push({ type: 'charge', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name, moveType: move.type, text: charge.text });
        if (charge.defenseUp) applyStat(attacker, 'defense', 1, side, events);
        return;
    }
    if (continuing) {
        delete v.charging;
        delete v.invulnerable;
    }
    // Premonición / Deseo oculto: se prepara ahora y golpea dos turnos después
    if (FUTURE_MOVES.includes(move.name)) return foresee(attacker, defender, move, side, rng, events, field);

    // Protección del rival (no para los movimientos que se usan sobre uno mismo)
    const targetsOther = !['user', 'users-field', 'entire-field', 'user-and-allies'].includes(move.target);
    if (defender.volatile.protect && targetsOther) {
        events.push({ type: 'protected', side, pokemon: attacker.name, target: defender.name, move: move.name, moveLabel: move.label || move.name });
        return;
    }

    // Habilidades que anulan el movimiento (Levitación, Absorbe Agua...)
    // Insonorizar (sonido) y Superguarda (lo que no sea muy eficaz) también anulan
    const blockedBy = !targetsOther ? null
        : abilityBlocks(defender, move)
        || (soundproof(defender) && SOUND_MOVES.includes(move.name) ? 'immune' : null)
        || (wonderGuard(defender) && !isStatusMove(move) && move.type !== 'typeless' && move.name !== 'struggle'
            && effectiveness(poweredMove(attacker, defender, move, field), defender.types, { identified: defender.volatile?.identified }) <= 1 ? 'immune' : null);
    if (blockedBy) {
        events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
            moveType: move.type, damageClass: move.damageClass, damage: 0, targetHp: defender.hp, noEffect: true });
        events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
        if (blockedBy === 'absorb') heal(defender, defender.maxHp / 4, other(side), events, 'ability');
        if (blockedBy === 'flash-fire') defender.volatile.flashFire = true;
        if (blockedBy === 'lightning-rod') applyStat(defender, 'spAttack', 1, other(side), events);
        return;
    }
    // Objetos "elegidos": el primer movimiento que usa queda fijado hasta que cambie de pokemon
    if (isChoiceItem(attacker.heldItem) && !ctx.called && !v.choiceLock && move.name !== 'struggle') v.choiceLock = move.name;

    // Sustituto: los movimientos de estado contra él no hacen nada
    const behindSub = targetsOther && defender.volatile.substitute > 0 && !SOUND_MOVES.includes(move.name);
    if (behindSub && isStatusMove(move)) {
        events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
            moveType: move.type, damageClass: move.damageClass, damage: 0, targetHp: defender.hp, noEffect: true });
        return;
    }

    // Fallan según la situación
    if ((move.name === 'dream-eater' && defender.status !== 'sleep')
        || (move.name === 'snore' && attacker.status !== 'sleep')
        || (move.name === 'fake-out' && (v.activeTurns || 0) > 0)
        || (move.name === 'spit-up' && !v.stockpile)) {
        return failMove(attacker, defender, move, side, events);
    }
    // Humedad: nadie explota
    if (SELF_KO_MOVES.includes(move.name) && (damp(defender) || damp(attacker))) {
        const holder = damp(defender) ? [defender, other(side)] : [attacker, side];
        failMove(attacker, defender, move, side, events);
        events.push({ type: 'ability', side: holder[1], pokemon: holder[0].name, ability: holder[0].ability });
        return;
    }
    // Puño certero: si le han golpeado antes de moverse, pierde la concentración
    if (move.name === 'focus-punch' && v.lastDamage) {
        events.push({ type: 'focus-lost', side, pokemon: attacker.name });
        return;
    }

    // Golpe directo (Fisura, Guillotina...): falla contra rivales de más nivel (con Fijar blanco, acierta)
    if (move.category === 'ohko') {
        const immune = effectiveness(move, defender.types) === 0 || ohkoImmune(defender);
        const chance = 30 + attacker.level - defender.level;
        const success = !immune && attacker.level >= defender.level && (v.lockOn || rng() * 100 < chance)
            && (v.lockOn || !defender.volatile.invulnerable || HITS_INVULNERABLE[defender.volatile.invulnerable]?.includes(move.name));
        // Aguante le deja con 1 PS
        const endured = success && defender.volatile.enduring;
        const damage = success ? defender.hp - (endured ? 1 : 0) : 0;
        defender.hp -= damage;
        events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
            moveType: move.type, damageClass: move.damageClass, damage, effectiveness: immune ? 0 : 1, critical: false, missed: !success && !immune, noEffect: immune, ohko: success && !endured, targetHp: defender.hp });
        if (endured) events.push({ type: 'endure', side: other(side), pokemon: defender.name, by: 'move' });
        if (defender.hp === 0) {
            events.push({ type: 'faint', side: other(side), pokemon: defender.name });
            afterKo(attacker, defender, move, side, events);
            if (attacker.hp === 0) events.push({ type: 'faint', side, pokemon: attacker.name });
        }
        return;
    }

    const status = isStatusMove(move);
    const count = status ? 1 : hitCount(move, rng);
    const wasFull = defender.hp === defender.maxHp;
    let endured = null;
    let subBroken = false;
    // Cada golpe: al Sustituto si lo hay; si no, al pokemon (Banda focus / Robustez le dejan con 1 PS)
    const applyHit = (damage) => {
        if (behindSub && defender.volatile.substitute > 0) {
            defender.volatile.substitute -= damage;
            if (defender.volatile.substitute <= 0) {
                delete defender.volatile.substitute;
                subBroken = true;
            }
            return;
        }
        // Falsotortazo nunca debilita (le deja con 1 PS)
        defender.hp = Math.max(move.name === 'false-swipe' ? Math.min(1, defender.hp) : 0, defender.hp - damage);
        if (defender.hp === 0 && damage > 0 && !endured) {
            // Vínculo: a veces aguanta por no decepcionar a su entrenador (ver config/bond.js)
            const by = defender.volatile.enduring ? 'move' : enduresHit(defender, wasFull) || bondEndures(defender, rng);
            if (by) {
                defender.hp = 1;
                endured = by;
            }
        }
    };
    const powered = poweredMove(attacker, defender, move, field);
    let hit = calcDamage(attacker, defender, powered, rng, field, other(side));
    let total = hit.damage;
    applyHit(hit.damage);
    let landed = hit.missed ? 0 : 1;
    for (let i = 1; i < count && !hit.missed && defender.hp > 0; i++) {
        // Triple patada: cada golpe, más fuerte (10, 20, 30)
        const nextMove = move.name === 'triple-kick' ? { ...powered, power: powered.power * (i + 1), accuracy: null } : { ...powered, accuracy: null };
        const next = calcDamage(attacker, defender, nextMove, rng, field, other(side));
        applyHit(next.damage);
        total += next.damage;
        landed += 1;
        hit = { ...next, critical: hit.critical || next.critical };
    }
    const moveEvent = { type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
        moveType: powered.type, damageClass: move.damageClass, ...hit, damage: total, targetHp: defender.hp,
        ...(count > 1 && !hit.missed ? { hits: landed } : {}), ...(behindSub && total > 0 ? { substitute: true } : {}) };
    events.push(moveEvent);
    if (behindSub && total > 0) events.push({ type: 'substitute', side: other(side), pokemon: defender.name, phase: subBroken ? 'broken' : 'hit' });
    if (endured) {
        events.push({ type: 'endure', side: other(side), pokemon: defender.name, by: endured, item: endured === 'item' ? defender.heldItem : null, ability: endured === 'ability' ? defender.ability : null });
        if (endured === 'item') defender.heldItem = null;
    }
    if (total > 0) defender.volatile.lastDamage = { amount: total, damageClass: move.damageClass };
    if (total > 0 && defender.volatile.bide) defender.volatile.bide.damage += total;
    // Cambio Color: pasa a ser del tipo del ataque
    const hitType = powered.type;
    if (total > 0 && defender.hp > 0 && !behindSub && colorChange(defender) && hitType && hitType !== 'typeless'
        && !(defender.types.length === 1 && defender.types[0] === hitType)) {
        if (!defender.volatile.baseTypes) defender.volatile.baseTypes = [...defender.types];
        defender.types = [hitType];
        defender.volatile.typeOverride = [hitType];
        events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
        events.push({ type: 'conversion', side: other(side), pokemon: defender.name, newType: hitType });
    }
    // Furia: cada golpe que recibe le sube el ataque
    if (total > 0 && defender.volatile.rage && defender.hp > 0 && !behindSub) {
        events.push({ type: 'rage', side: other(side), pokemon: defender.name });
        applyStat(defender, 'attack', 1, other(side), events);
    }

    // Rodar / Bola hielo y Corte furia: la racha sigue si acierta y se rompe si falla
    if (ROLLING_MOVES.includes(move.name)) {
        const count = (v.rolling?.count || 0) + 1;
        if (hit.missed || count >= 5) delete v.rolling;
        else v.rolling = { move: move.name, count };
    }
    if (move.name === 'fury-cutter') {
        if (hit.missed) delete v.furyCutter;
        else v.furyCutter = (v.furyCutter || 0) + 1;
    }
    // Patada salto: si falla (o no le afecta), se estrella
    if (CRASH_MOVES.includes(move.name) && (hit.missed || hit.effectiveness === 0)) {
        events.push({ type: 'crash', side, pokemon: attacker.name });
        hurt(attacker, attacker.maxHp / 2, side, events, 'crash-damage');
        return;
    }

    if (hit.missed) {
        // Saltar o volar y fallar no pasa nada; los de carga se pierden
        return;
    }

    // Explosión / Autodestrucción: el atacante cae siempre
    if (SELF_KO_MOVES.includes(move.name)) {
        attacker.hp = 0;
    }
    if (RECHARGE_MOVES.includes(move.name) && defender.hp > 0) v.recharge = true;

    let effect = false;
    ctx.moveEvent = moveEvent;
    const special = specialMove(attacker, defender, move, side, rng, events, field, ctx);
    if (special !== null) effect = special;
    // Movimientos resueltos del todo en specialMove (Maldición): sin efectos genéricos
    if (ctx.skipGeneric) {
        if (status && !effect) moveEvent.noEffect = true;
        return;
    }

    // Drenaje (positivo) o daño de retroceso (negativo), en % del daño hecho
    if (!status && move.drain) {
        if (move.drain > 0 && liquidOoze(defender) && total > 0) {
            // Lodo Líquido: en lugar de curarse, se hace daño
            events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
            hurt(attacker, total * move.drain / 100, side, events, 'ooze-damage');
        } else if (move.drain > 0) {
            effect = heal(attacker, total * move.drain / 100, side, events) || effect;
        } else if (attacker.hp > 0 && !noRecoil(attacker)) {
            const recoil = Math.max(1, Math.floor(total * -move.drain / 100));
            attacker.hp = Math.max(0, attacker.hp - recoil);
            events.push({ type: 'recoil', side, pokemon: attacker.name, damage: recoil, hp: attacker.hp });
        }
    }
    // Vidasfera: un 10 % de la vida por cada ataque que hace daño
    if (!status && total > 0 && attacker.hp > 0 && lifeOrbRecoil(attacker)) {
        const recoil = Math.min(attacker.hp, lifeOrbRecoil(attacker));
        attacker.hp -= recoil;
        events.push({ type: 'recoil', side, pokemon: attacker.name, damage: recoil, hp: attacker.hp, item: 'life-orb' });
    }
    // Al golpearle con un ataque físico: Electricidad Estática, Punto Tóxico, Cuerpo Llama, Efecto Espora,
    // Gran Encanto y Piel Tosca
    const contact = !behindSub && move.damageClass === 'physical' && total > 0;
    if (contact && attacker.hp > 0) {
        const fx = contactEffect(defender, rng);
        if (fx?.status && !attacker.status) {
            events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
            applyStatus(attacker, fx.status, side, rng, events, field);
        } else if (fx?.infatuate && attacker.gender && defender.gender && attacker.gender !== defender.gender && !attacker.volatile.attract) {
            events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
            infatuate(defender, attacker, side, events);
        }
        const rough = roughSkinDamage(defender, attacker);
        if (rough && attacker.hp > 0) {
            events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
            attacker.hp = Math.max(0, attacker.hp - rough);
            events.push({ type: 'rough-skin', side, pokemon: attacker.name, damage: rough, hp: attacker.hp });
        }
    }
    if (defender.hp === 0 && total > 0 && !behindSub) {
        events.push({ type: 'faint', side: other(side), pokemon: defender.name });
        afterKo(attacker, defender, move, side, events);
    }
    if (attacker.hp === 0) {
        events.push({ type: 'faint', side, pokemon: attacker.name });
        return;
    }
    // Bayas: si el golpe le ha dejado con la mitad de la vida o menos
    if (!behindSub) checkBerry(defender, other(side), events);
    checkBerry(attacker, side, events);
    // Detrás del Sustituto no le llegan los efectos secundarios
    if (behindSub) return;

    const chanceBoost = effectChanceMultiplier(attacker);
    // Polvo Escudo: sin efectos secundarios de los ataques
    const shielded = !status && shieldDust(defender);
    // Retroceso (el rival no se mueve este turno si aún no lo ha hecho); Hedor: 10 % con cualquier ataque
    const flinchChance = move.flinchChance || (!status ? stenchFlinch(attacker) : 0);
    if (!status && !shielded && flinchChance && defender.hp > 0 && !ctx.defenderActed && !blocksFlinch(defender) && rng() * 100 < flinchChance * chanceBoost) {
        defender.volatile.flinch = true;
    }

    // Estado alterado o efecto temporal: en los de estado siempre (chance 0 = siempre); en los de daño,
    // con su probabilidad (atrapar siempre)
    if (move.ailment && defender.hp > 0 && !(shielded && move.ailment !== 'trap')) {
        const always = status || move.ailment === 'trap';
        const chance = (move.ailmentChance || (always ? 100 : 0)) * (status ? 1 : chanceBoost);
        // Triataque: quema, congela o paraliza (uno al azar)
        const ailment = move.name === 'tri-attack' ? ['burn', 'freeze', 'paralysis'][Math.floor(rng() * 3)] : move.ailment;
        if (chance > 0 && rng() * 100 < chance) {
            if (STATUSES.includes(ailment)) {
                const applied = applyStatus(defender, ailment, other(side), rng, events, field);
                // Tóxico / Colmillo veneno: envenenamiento grave
                if (applied && ailment === 'poison' && BADLY_POISON_MOVES.includes(move.name) && defender.status === 'poison') {
                    defender.volatile.toxic = 1;
                    const last = events.findLast((ev) => ev.type === 'status' && ev.side === other(side));
                    if (last) last.badly = true;
                }
                // Sincronía: el rival sufre lo mismo
                if (applied && synchronizes(defender, ailment) && attacker.hp > 0 && !attacker.status) {
                    events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
                    applyStatus(attacker, ailment, side, rng, events, field);
                }
                effect = applied || effect;
            } else if (ailment === 'infatuation') {
                effect = infatuate(attacker, defender, other(side), events) || effect;
            } else if (VOLATILE_AILMENTS.includes(ailment) && ailment !== 'perish-song' && ailment !== 'ingrain') {
                effect = applyVolatile(defender, ailment, other(side), move, rng, events) || effect;
            }
        }
    }
    // Cambios de estadísticas (Neblina protege de los que bajan los del rival)
    if (move.statChanges?.length) {
        const chance = (move.statChance || (status ? 100 : 0)) * (status ? 1 : chanceBoost);
        const toUser = move.statTarget === 'user';
        const who = toUser ? attacker : defender;
        const whoSide = toUser ? side : other(side);
        if ((toUser || (defender.hp > 0 && !shielded)) && chance > 0 && rng() * 100 < chance) {
            const lowering = !toUser && move.statChanges.some((c) => c.change < 0);
            if (lowering && field[whoSide]?.mist) {
                events.push({ type: 'blocked', side: whoSide, pokemon: who.name, reason: 'mist' });
            } else {
                for (const { stat, change } of move.statChanges) {
                    // Cuerpo Puro, Vista Lince...: el rival no le puede bajar estas estadísticas
                    if (!toUser && change < 0 && blocksStatDrop(who, stat)) {
                        events.push({ type: 'blocked', side: whoSide, pokemon: who.name, reason: 'ability', ability: who.ability });
                        continue;
                    }
                    effect = applyStat(who, stat, change, whoSide, events) || effect;
                }
            }
        }
    }
    // Curación propia (Recuperación, etc.)
    if (move.healing > 0) {
        // Sol matinal, Síntesis, Luz lunar: más con sol, menos con otro clima
        const weather = WEATHER_HEAL_MOVES.includes(move.name) ? field.weather?.type : null;
        const percent = weather ? (weather === 'sun' ? 200 / 3 : 25) : move.healing;
        effect = heal(attacker, attacker.maxHp * percent / 100, side, events) || effect;
    }
    if (status && !effect) moveEvent.noEffect = true;
};

/** Daños y efectos al final del turno de un combatiente. */
const endOfTurn = (combatant, side, opponent, events, field, rng) => {
    const v = combatant.volatile;
    if (combatant.hp === 0) return;
    // Veneno y quemadura
    if (['burn', 'poison'].includes(combatant.status)) {
        // Envenenamiento grave: 1/16, 2/16, 3/16... de la vida
        const badly = combatant.status === 'poison' && v.toxic;
        const fraction = badly ? v.toxic / 16 : combatant.status === 'poison' ? 1 / 8 : 1 / 16;
        if (badly) v.toxic = Math.min(15, v.toxic + 1);
        const damage = Math.max(1, Math.floor(combatant.maxHp * fraction));
        combatant.hp = Math.max(0, combatant.hp - damage);
        events.push({ type: 'residual', side, pokemon: combatant.name, status: combatant.status, damage, hp: combatant.hp, ...(badly ? { badly: true } : {}) });
        if (combatant.hp === 0) {
            events.push({ type: 'faint', side, pokemon: combatant.name });
            return;
        }
    }
    // Clima
    const weather = field.weather?.type;
    if ((weather === 'sandstorm' || weather === 'hail') && !WEATHER_IMMUNE[weather].some((t) => combatant.types.includes(t))
        && !combatant.volatile.invulnerable && !weatherImmuneByAbility(combatant, weather)) {
        hurt(combatant, combatant.maxHp / 16, side, events, 'weather-damage', { weather });
        if (combatant.hp === 0) return;
    }
    // Drenadoras: el rival se cura lo que pierde
    if (v.leechSeed && opponent.hp > 0) {
        const lost = hurt(combatant, combatant.maxHp / 8, side, events, 'leech');
        // Lodo Líquido: quien sembró se hace daño en lugar de curarse
        if (liquidOoze(combatant)) hurt(opponent, lost, other(side), events, 'ooze-damage');
        else heal(opponent, lost, other(side), events, 'leech-seed');
        if (combatant.hp === 0) return;
    }
    // Atrapado (Atadura, Constricción, Giro fuego...)
    if (v.trap) {
        hurt(combatant, combatant.maxHp / 16, side, events, 'trap-damage', { move: v.trap.move });
        v.trap.turns -= 1;
        if (v.trap.turns <= 0) {
            events.push({ type: 'volatile', side, pokemon: combatant.name, effect: 'trap', end: true });
            delete v.trap;
        }
        if (combatant.hp === 0) return;
    }
    // Maldición
    if (v.curse) {
        hurt(combatant, combatant.maxHp / 4, side, events, 'curse-damage');
        if (combatant.hp === 0) return;
    }
    // Fijar blanco: si no lo ha aprovechado, se pasa
    if (v.lockOn) {
        v.lockOn -= 1;
        if (v.lockOn <= 0) delete v.lockOn;
    }
    // Pesadilla
    if (v.nightmare && combatant.status === 'sleep') {
        hurt(combatant, combatant.maxHp / 4, side, events, 'nightmare-damage');
        if (combatant.hp === 0) return;
    }
    // Arraigo
    if (v.ingrain) heal(combatant, combatant.maxHp / 16, side, events, 'ingrain');
    // Cura Lluvia
    const rainDish = rainDishHeal(combatant, field);
    if (rainDish) heal(combatant, rainDish, side, events, 'ability');
    // Mudar: 1/3 de curarse del estado
    if (combatant.status && shedSkin(combatant) && rng() < 1 / 3) {
        events.push({ type: 'ability', side, pokemon: combatant.name, ability: combatant.ability });
        cureStatus(combatant);
        events.push({ type: 'status-cured', side, pokemon: combatant.name });
    }
    // Vínculo: a veces se sacude el problema de estado para que su entrenador no se preocupe
    if (bondCures(combatant, rng)) {
        cureStatus(combatant);
        events.push({ type: 'status-cured', side, pokemon: combatant.name, bond: true });
    }
    // Restos
    const leftovers = leftoversHeal(combatant);
    if (leftovers) heal(combatant, leftovers, side, events, 'leftovers');
    // Baya de curación (tras el veneno, la arena...)
    checkBerry(combatant, side, events);
    // Impulso
    if (speedBoostAtEnd(combatant) && combatant.stages.speed < 6) {
        events.push({ type: 'ability', side, pokemon: combatant.name, ability: combatant.ability });
        applyStat(combatant, 'speed', 1, side, events);
    }
    // Bostezo: se duerme al final del turno siguiente
    if (v.yawn) {
        v.yawn -= 1;
        if (v.yawn <= 0) {
            delete v.yawn;
            if (!combatant.status && !field.uproar) {
                combatant.status = 'sleep';
                combatant.sleepTurns = 1 + Math.floor(rng() * 3);
                events.push({ type: 'status', side, pokemon: combatant.name, status: 'sleep' });
            }
        }
    }
    // Anulación
    if (v.disabled) {
        v.disabled.turns -= 1;
        if (v.disabled.turns <= 0) {
            events.push({ type: 'volatile', side, pokemon: combatant.name, effect: 'disable', end: true, move: v.disabled.move });
            delete v.disabled;
        }
    }
    // Mofa
    if (v.taunt) {
        v.taunt -= 1;
        if (v.taunt <= 0) {
            delete v.taunt;
            events.push({ type: 'volatile', side, pokemon: combatant.name, effect: 'taunt', end: true });
        }
    }
    // Otra vez: se acaba con los turnos o si se queda sin PP
    if (v.encore) {
        const encored = combatant.moves.find((m) => m.name === v.encore.move);
        v.encore = { ...v.encore, turns: v.encore.turns - 1 };
        if (v.encore.turns <= 0 || !encored || encored.ppLeft <= 0) {
            events.push({ type: 'volatile', side, pokemon: combatant.name, effect: 'encore', end: true });
            delete v.encore;
        }
    }
    // Canto mortal
    if (v.perish != null) {
        v.perish -= 1;
        events.push({ type: 'volatile', side, pokemon: combatant.name, effect: 'perish', count: v.perish });
        if (v.perish <= 0) {
            combatant.hp = 0;
            events.push({ type: 'faint', side, pokemon: combatant.name });
        }
    }
};

/** Pasa un turno del clima y de las pantallas. */
const tickField = (field, events) => {
    if (field.weather) {
        field.weather.turns -= 1;
        if (field.weather.turns <= 0) {
            events.push({ type: 'weather', weather: field.weather.type, end: true });
            field.weather = null;
        }
    }
    for (const side of ['player', 'enemy']) {
        for (const key of Object.keys(field[side])) {
            // Premonición, Deseo y Púas no caducan así
            if (typeof field[side][key] !== 'number' || key === 'spikes') continue;
            field[side][key] -= 1;
            if (field[side][key] <= 0) {
                delete field[side][key];
                events.push({ type: 'screen', side, screen: key, end: true });
            }
        }
    }
};

/**
 * Resuelve un turno completo.
 * `playerMove` (o `enemyMove`) es null cuando ese lado ha gastado el turno en otra cosa
 * (cambio de pokemon, objeto...): entonces solo actúa el otro. Si un lado está cargando o
 * recargando, el motor usa su movimiento pendiente aunque se haya elegido otro.
 * Devuelve copias actualizadas (hp, ppLeft, estado, etapas, efectos temporales), el campo
 * (clima, pantallas), si alguien ha hecho huir al otro (`fled`) y los eventos para animar en el cliente.
 * `canSwitch` ({ player, enemy }): si ese lado tiene a quién sacar (Relevo); `batonPass` dice quién lo ha usado.
 * `endTurn: false` resuelve solo los ataques, sin el final del turno (Persecución contra quien se retira).
 */
export const resolveTurn = ({ player, enemy, playerMove, enemyMove, rng, field: fieldIn = null, allowFlee = false, metronomePool = null,
    canSwitch = null, endTurn = true }) => {
    const p = clone(player);
    const e = clone(enemy);
    const field = cloneField(fieldIn);
    const events = [];
    // Alboroto en marcha (no se guarda: se deduce de los combatientes)
    field.uproar = Boolean(p.volatile.uproar || e.volatile.uproar);
    // Aclimatación, Bucle Aire: mientras luchan, el clima no hace nada (pero sigue contando sus turnos)
    const weatherless = () => [p, e].some((c) => c.hp > 0 && WEATHERLESS.includes(c.ability));
    let heldWeather = null;
    const suppressWeather = () => {
        if (field.weather && weatherless()) {
            heldWeather = field.weather;
            field.weather = null;
        }
    };
    const restoreWeather = () => {
        if (heldWeather && !field.weather) field.weather = heldWeather;
        heldWeather = null;
    };
    // Predicción (Castform): su tipo sigue al clima
    const forecast = () => {
        for (const [c, s] of [[p, 'player'], [e, 'enemy']]) {
            const type = forecastType(c, weatherless() ? null : field);
            if (type && !(c.types.length === 1 && c.types[0] === type)) {
                c.types = [type];
                c.volatile.typeOverride = [type];
                events.push({ type: 'conversion', side: s, pokemon: c.name, newType: type, ability: c.ability });
            }
        }
    };
    for (const c of [p, e]) {
        if (c.volatile.typeOverride) c.types = [...c.volatile.typeOverride];
        if (c.volatile.traced) c.ability = c.volatile.traced;
    }
    // Al salir a luchar: Intimidación, clima...
    enterBattle(p, 'player', e, events, field);
    enterBattle(e, 'enemy', p, events, field);
    forecast();
    suppressWeather();
    const lockedMove = (c, chosen) => {
        // Objeto elegido: solo el movimiento fijado (mientras le queden PP)
        const lock = c.volatile.choiceLock && c.moves.find((m) => m.name === c.volatile.choiceLock && m.ppLeft > 0);
        if (lock && chosen && chosen.name !== lock.name && !c.volatile.charging && !c.volatile.bide) return lock;
        // Otra vez: repite el movimiento (si no está atado a otro)
        const encored = c.volatile.encore && c.moves.find((m) => m.name === c.volatile.encore.move && m.ppLeft > 0);
        if (encored && chosen && !lockedMoveName(c) && !c.volatile.bide && !c.volatile.recharge) return encored;
        if (c.volatile.bide) return c.moves.find((m) => m.name === 'bide') || chosen;
        // Cargando, Saña, Rodar...: sigue con el mismo
        if (lockedMoveName(c)) return c.moves.find((m) => m.name === lockedMoveName(c)) || chosen;
        if (c.volatile.recharge) return chosen || STRUGGLE; // no se mueve; canAct lo cuenta
        return chosen;
    };
    const pMove = lockedMove(p, playerMove);
    const eMove = lockedMove(e, enemyMove);
    // Puño certero: se concentra antes de que nadie se mueva
    for (const [side, c, m] of [['player', p, pMove], ['enemy', e, eMove]]) {
        if (m?.name === 'focus-punch' && c.hp > 0 && !c.volatile.recharge) events.push({ type: 'focus', side, pokemon: c.name });
    }
    for (const c of [p, e]) {
        delete c.volatile.protect;
        delete c.volatile.enduring;
        delete c.volatile.flinch;
        delete c.volatile.lastDamage;
    }

    // Garra rápida: a veces (20 %) actúa primero, si los dos movimientos tienen la misma prioridad
    const samePriority = pMove && eMove && (pMove.priority || 0) === (eMove.priority || 0);
    const pClaw = samePriority && quickClaw(p) && rng() < 0.2;
    const eClaw = samePriority && !pClaw && quickClaw(e) && rng() < 0.2;
    if (pClaw) events.push({ type: 'item-activated', side: 'player', pokemon: p.name, item: p.heldItem });
    if (eClaw) events.push({ type: 'item-activated', side: 'enemy', pokemon: e.name, item: e.heldItem });
    const playerFirst = pClaw || (!eClaw && pMove && goesFirst(p, pMove, e, eMove, rng, field));
    const order = playerFirst
        ? [['player', p, e, pMove], ['enemy', e, p, eMove]]
        : [['enemy', e, p, eMove], ['player', p, e, pMove]];

    let fled = null;
    let batonPass = null;
    let acted = 0;
    for (const [side, attacker, defender, move] of order) {
        const first = acted === 0;
        acted += 1;
        if (!move || attacker.hp === 0 || defender.hp === 0 || fled) continue;
        if (!canAct(attacker, side, rng, events, move, defender, field)) {
            // Si no puede moverse, se pierde la carga (y Saña, Rodar o Alboroto se cortan)
            delete attacker.volatile.charging;
            delete attacker.volatile.invulnerable;
            delete attacker.volatile.rampage;
            delete attacker.volatile.rolling;
            if (attacker.volatile.uproar) {
                delete attacker.volatile.uproar;
                field.uproar = Boolean(defender.volatile.uproar);
            }
            continue;
        }
        const ctx = { first, defenderActed: !first, fled: false, allowFlee, metronomePool, canSwitch };
        useMove(attacker, defender, move, side, rng, events, field, ctx);
        if (ctx.fled) fled = side;
        if (ctx.batonPass) batonPass = side;
        if (move.name === 'uproar' && attacker.hp > 0) uproarStep(attacker, defender, side, rng, events, field);
        // Ausente: el turno siguiente no hace nada
        if (truant(attacker)) attacker.volatile.truantLoaf = true;
        // Un movimiento de clima nuevo (Danza Lluvia...) cuenta, y Castform cambia
        if (field.weather && heldWeather) heldWeather = null;
        forecast();
        suppressWeather();
        // Fijar blanco se gasta con el siguiente movimiento
        if (!LOCK_ON_MOVES.includes(move.name)) delete attacker.volatile.lockOn;
        if (RAMPAGE_MOVES.includes(move.name) && attacker.hp > 0) rampageStep(attacker, move, side, rng, events);
    }
    if (!endTurn) {
        restoreWeather();
        delete field.uproar;
        return { player: p, enemy: e, events, field, fled, batonPass };
    }
    // Turnos que lleva luchando cada uno (Sorpresa solo funciona en el primero)
    for (const [c, m] of [[p, pMove], [e, eMove]]) if (m) c.volatile.activeTurns = (c.volatile.activeTurns || 0) + 1;
    // Premonición / Deseo oculto: llega el golpe a quien esté luchando en ese lado
    if (!fled) {
        for (const [s, c] of [['player', p], ['enemy', e]]) {
            const future = field[s].future;
            if (!future) continue;
            future.turns -= 1;
            if (future.turns > 0) continue;
            delete field[s].future;
            if (c.hp > 0 && future.damage > 0) hurt(c, future.damage, s, events, 'future-hit', { move: future.move });
        }
        // Deseo: se cumple al final del turno siguiente
        for (const [s, c] of [['player', p], ['enemy', e]]) {
            const wish = field[s].wish;
            if (!wish) continue;
            wish.turns -= 1;
            if (wish.turns > 0) continue;
            delete field[s].wish;
            if (c.hp > 0) {
                events.push({ type: 'wish-granted', side: s, pokemon: wish.pokemon });
                heal(c, wish.amount, s, events, 'wish');
            }
        }
    }
    if (!fled) {
        endOfTurn(p, 'player', e, events, field, rng);
        endOfTurn(e, 'enemy', p, events, field, rng);
        restoreWeather();
        tickField(field, events);
    }
    for (const c of [p, e]) delete c.volatile.flinch;
    restoreWeather();
    delete field.uproar;
    return { player: p, enemy: e, events, field, fled, batonPass };
};

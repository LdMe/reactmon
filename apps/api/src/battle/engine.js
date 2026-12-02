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
 *
 * field (clima y efectos de cada lado):
 *   { weather: { type: 'rain' | 'sun' | 'sandstorm' | 'hail', turns } | null,
 *     player: { reflect, lightScreen, safeguard, mist }, enemy: { ... } }   // turnos que quedan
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

import {
    statModifier, accuracyModifier, ignoresBurn, damageModifier, abilityBlocks, enduresHit, ohkoImmune, noRecoil,
    blocksFlinch, blocksConfusion, effectChanceMultiplier, blocksStatus, blocksStatDrop, contactStatus, berryHeal,
    curesStatusAtOnce, entryEffect, leftoversHeal, speedBoostAtEnd, lifeOrbRecoil, quickClaw, isChoiceItem,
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
    const hiding = defender.volatile?.invulnerable;
    if (hiding && !HITS_INVULNERABLE[hiding]?.includes(move.name)) return false;
    if (move.accuracy == null) return true;
    let accuracy = move.accuracy;
    if (move.name === 'thunder' && field?.weather?.type === 'rain') return true;
    if (move.name === 'thunder' && field?.weather?.type === 'sun') accuracy = 50;
    const evasion = defender.volatile?.identified ? Math.min(0, defender.stages?.evasion || 0) : (defender.stages?.evasion || 0);
    const stage = Math.max(-6, Math.min(6, (attacker.stages?.accuracy || 0) - evasion));
    return rng() * 100 < accuracy * accuracyMultiplier(stage) * accuracyModifier(attacker);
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
    result.critical = rng() < CRIT_BY_STAGE[critStage];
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

const usableMoves = (combatant) => combatant.moves.filter((m) => m.ppLeft > 0 && combatant.volatile?.disabled?.move !== m.name);

/** ¿Tendría algún efecto este movimiento de estado ahora mismo? */
const statusMoveUseful = (move, user, target) => {
    if (move.ailment && STATUSES.includes(move.ailment) && !target.status
        && !STATUS_IMMUNITY[move.ailment].some((t) => target.types.includes(t))) return true;
    if (move.ailment === 'confusion' && !target.volatile?.confusion) return true;
    if (move.ailment === 'leech-seed' && !target.volatile?.leechSeed && !target.types.includes('grass')) return true;
    for (const { stat, change } of move.statChanges || []) {
        const who = move.statTarget === 'user' ? user : target;
        const stage = who.stages?.[stat] || 0;
        if ((change > 0 && stage < 6) || (change < 0 && stage > -6)) return true;
    }
    return move.healing > 0 && user.hp < user.maxHp;
};

/**
 * Movimiento del rival.
 * Salvajes: al azar. Entrenadores (`smart`): el 70 % de las veces el de más daño esperado,
 * o un movimiento de estado útil si no hace daño ninguno.
 */
export const chooseEnemyMove = (enemy, target, rng, { smart = false } = {}) => {
    const moves = usableMoves(enemy);
    if (moves.length === 0) return STRUGGLE;
    if (smart && rng() < 0.7) {
        const score = (m) => {
            if (isStatusMove(m)) return statusMoveUseful(m, enemy, target) ? 15 : 0;
            if (fixedDamageMove(m)) return 40;
            // Los de potencia variable cuentan como 60 al elegir
            return (m.power > 0 ? m.power : hasVariablePower(m) ? 60 : 0) * effectiveness(m, target.types) * (enemy.types.includes(m.type) ? STAB_MULTIPLIER : 1);
        };
        return moves.reduce((best, m) => (score(m) > score(best) ? m : best));
    }
    return moves[Math.floor(rng() * moves.length)];
};

/** ¿Tiene el movimiento elegido por adelantado (cargando o recargando)? */
export const isLocked = (combatant) => Boolean(combatant.volatile?.charging || combatant.volatile?.recharge);

/** Movimiento del jugador por índice; si no quedan PP en ninguno, Forcejeo. */
export const pickPlayerMove = (player, moveIndex) => {
    // Cargando o recargando: el motor decide (ver resolveTurn)
    if (isLocked(player)) return player.moves.find((m) => m.name === player.volatile.charging) || STRUGGLE;
    if (usableMoves(player).length === 0) return STRUGGLE;
    const move = player.moves[moveIndex];
    if (!move) throw new Error('Movimiento no válido');
    if (move.ppLeft <= 0) throw new Error('No quedan PP para ese movimiento');
    if (player.volatile?.disabled?.move === move.name) throw new Error('Ese movimiento está anulado');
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

const cloneField = (f) => ({
    weather: f?.weather ? { ...f.weather } : null,
    player: { ...(f?.player || {}) },
    enemy: { ...(f?.enemy || {}) },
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
    who.heldItem = null;
};

/** Baya de curación: se la come si le queda la mitad de la vida o menos. */
const checkBerry = (who, side, events) => {
    const amount = berryHeal(who);
    if (!amount) return;
    const item = who.heldItem;
    who.heldItem = null;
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
    const effect = entryEffect(c);
    if (!effect) return;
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
            v.confusion = 1 + Math.floor(rng() * 4); // 1-4 turnos tras este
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
const canAct = (attacker, side, rng, events, move) => {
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
    if (attacker.status === 'sleep') {
        if (attacker.sleepTurns > 0) {
            attacker.sleepTurns -= 1;
            events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'sleep' });
            return false;
        }
        attacker.status = null;
        v.nightmare = false;
        events.push({ type: 'wake', side, pokemon: attacker.name });
    }
    if (attacker.status === 'freeze') {
        if (rng() < 0.2) {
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
    if (v.disabled && v.disabled.move === move?.name) {
        events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'disabled', move: move.label || move.name });
        return false;
    }
    if (v.confusion) {
        v.confusion -= 1;
        if (v.confusion <= 0) {
            delete v.confusion;
            events.push({ type: 'volatile', side, pokemon: attacker.name, effect: 'confusion', end: true });
        } else if (rng() < 1 / 3) {
            // Se golpea a sí mismo: 40 de potencia, físico y sin tipo
            const self = { name: 'confusion-hit', power: 40, accuracy: null, damageClass: 'physical', type: 'typeless', relations: { double: [], half: [], none: [] } };
            const { damage } = calcDamage({ ...attacker, volatile: {} }, { ...attacker, volatile: {}, types: [] }, self, () => 0.99);
            hurt(attacker, damage, side, events, 'confusion-hurt');
            return false;
        }
    }
    return true;
};

/** Movimientos con un efecto propio que no describe la categoría de PokeAPI. */
const specialMove = (attacker, defender, move, side, rng, events, field, ctx) => {
    const v = attacker.volatile;
    switch (move.name) {
        case 'rest':
            if (attacker.hp === attacker.maxHp) return false;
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
        default:
            break;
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
        // Solo contra salvajes (contra entrenadores y en PvP no hace nada)
        if (!ctx.allowFlee) return false;
        events.push({ type: 'flee', side, pokemon: attacker.name, move: move.label || move.name, target: move.name === 'teleport' ? side : other(side) });
        ctx.fled = true;
        return true;
    }
    return null; // no es especial
};

const hitCount = (move, rng) => {
    if (!move.maxHits || move.maxHits <= 1) return 1;
    if (move.minHits === move.maxHits) return move.maxHits;
    // 2-5 golpes: 2 y 3 más probables
    const roll = rng();
    const count = roll < 0.35 ? 2 : roll < 0.7 ? 3 : roll < 0.85 ? 4 : 5;
    return Math.max(move.minHits || 2, Math.min(move.maxHits, count));
};

/** Movimientos que usan otro movimiento (ver useMove). */
const CALLING_MOVES = ['mirror-move', 'metronome', 'mimic'];
// Metrónomo no puede sacar estos (se llamarían a sí mismos o no tienen sentido aquí)
const METRONOME_BANNED = ['metronome', 'mirror-move', 'mimic', 'struggle', 'sketch', 'transform', 'substitute', 'bide', 'counter', 'mirror-coat', 'metal-burst', 'protect', 'detect', 'endure'];

/** El movimiento que usa un movimiento "llamador", o null si falla. */
const calledMove = (attacker, defender, move, rng, ctx) => {
    if (move.name === 'mirror-move') {
        const last = defender.volatile.lastMove;
        if (!last || CALLING_MOVES.includes(last)) return null;
        return defender.moves?.find((m) => m.name === last) || null;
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

    // PP: al cargar se gastan en el primer turno (los movimientos llamados por otro no gastan)
    if (!continuing && !ctx.called) {
        const own = attacker.moves.find((m) => m.name === move.name);
        if (own) own.ppLeft -= 1;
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
    if (!PROTECT_MOVES.includes(move.name)) v.protectStreak = 0;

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

    // Protección del rival (no para los movimientos que se usan sobre uno mismo)
    const targetsOther = !['user', 'users-field', 'entire-field', 'user-and-allies'].includes(move.target);
    if (defender.volatile.protect && targetsOther) {
        events.push({ type: 'protected', side, pokemon: attacker.name, target: defender.name, move: move.name, moveLabel: move.label || move.name });
        return;
    }

    // Habilidades que anulan el movimiento (Levitación, Absorbe Agua...)
    const blockedBy = targetsOther ? abilityBlocks(defender, move) : null;
    if (blockedBy) {
        events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
            moveType: move.type, damageClass: move.damageClass, damage: 0, targetHp: defender.hp, noEffect: true });
        events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
        if (blockedBy === 'absorb') heal(defender, defender.maxHp / 4, other(side), events, 'ability');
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

    // Golpe directo (Fisura, Guillotina...): falla contra rivales de más nivel
    if (move.category === 'ohko') {
        const immune = effectiveness(move, defender.types) === 0 || ohkoImmune(defender);
        const chance = 30 + attacker.level - defender.level;
        const success = !immune && attacker.level >= defender.level && rng() * 100 < chance
            && (!defender.volatile.invulnerable || HITS_INVULNERABLE[defender.volatile.invulnerable]?.includes(move.name));
        const damage = success ? defender.hp : 0;
        defender.hp -= damage;
        events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
            moveType: move.type, damageClass: move.damageClass, damage, effectiveness: immune ? 0 : 1, critical: false, missed: !success && !immune, noEffect: immune, ohko: success, targetHp: defender.hp });
        if (defender.hp === 0) events.push({ type: 'faint', side: other(side), pokemon: defender.name });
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
        defender.hp = Math.max(0, defender.hp - damage);
        if (defender.hp === 0 && damage > 0 && !endured) {
            const by = enduresHit(defender, wasFull);
            if (by) {
                defender.hp = 1;
                endured = by;
            }
        }
    };
    let hit = calcDamage(attacker, defender, move, rng, field, other(side));
    let total = hit.damage;
    applyHit(hit.damage);
    let landed = hit.missed ? 0 : 1;
    for (let i = 1; i < count && !hit.missed && defender.hp > 0; i++) {
        const next = calcDamage(attacker, defender, { ...move, accuracy: null }, rng, field, other(side));
        applyHit(next.damage);
        total += next.damage;
        landed += 1;
        hit = { ...next, critical: hit.critical || next.critical };
    }
    const moveEvent = { type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name,
        moveType: move.type, damageClass: move.damageClass, ...hit, damage: total, targetHp: defender.hp,
        ...(count > 1 && !hit.missed ? { hits: landed } : {}), ...(behindSub && total > 0 ? { substitute: true } : {}) };
    events.push(moveEvent);
    if (behindSub && total > 0) events.push({ type: 'substitute', side: other(side), pokemon: defender.name, phase: subBroken ? 'broken' : 'hit' });
    if (endured) {
        events.push({ type: 'endure', side: other(side), pokemon: defender.name, by: endured, item: endured === 'item' ? defender.heldItem : null, ability: endured === 'ability' ? defender.ability : null });
        if (endured === 'item') defender.heldItem = null;
    }
    if (total > 0) defender.volatile.lastDamage = { amount: total, damageClass: move.damageClass };
    if (total > 0 && defender.volatile.bide) defender.volatile.bide.damage += total;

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

    // Drenaje (positivo) o daño de retroceso (negativo), en % del daño hecho
    if (!status && move.drain) {
        if (move.drain > 0) {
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
    // Electricidad Estática, Punto Tóxico, Cuerpo Llama: al golpear con un ataque físico (30 %)
    const contact = !behindSub && move.damageClass === 'physical' && total > 0 && contactStatus(defender);
    if (contact && attacker.hp > 0 && !attacker.status && rng() < 0.3) {
        events.push({ type: 'ability', side: other(side), pokemon: defender.name, ability: defender.ability });
        applyStatus(attacker, contact, side, rng, events, field);
    }
    if (defender.hp === 0 && total > 0 && !behindSub) {
        events.push({ type: 'faint', side: other(side), pokemon: defender.name });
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
    // Retroceso (el rival no se mueve este turno si aún no lo ha hecho)
    if (!status && move.flinchChance && defender.hp > 0 && !ctx.defenderActed && !blocksFlinch(defender) && rng() * 100 < move.flinchChance * chanceBoost) {
        defender.volatile.flinch = true;
    }

    // Estado alterado o efecto temporal: en los de estado siempre (chance 0 = siempre); en los de daño,
    // con su probabilidad (atrapar siempre)
    if (move.ailment && defender.hp > 0) {
        const always = status || move.ailment === 'trap';
        const chance = (move.ailmentChance || (always ? 100 : 0)) * (status ? 1 : chanceBoost);
        if (chance > 0 && rng() * 100 < chance) {
            if (STATUSES.includes(move.ailment)) {
                effect = applyStatus(defender, move.ailment, other(side), rng, events, field) || effect;
            } else if (VOLATILE_AILMENTS.includes(move.ailment) && move.ailment !== 'perish-song' && move.ailment !== 'ingrain') {
                effect = applyVolatile(defender, move.ailment, other(side), move, rng, events) || effect;
            }
        }
    }
    // Cambios de estadísticas (Neblina protege de los que bajan los del rival)
    if (move.statChanges?.length) {
        const chance = (move.statChance || (status ? 100 : 0)) * (status ? 1 : chanceBoost);
        const toUser = move.statTarget === 'user';
        const who = toUser ? attacker : defender;
        const whoSide = toUser ? side : other(side);
        if ((toUser || defender.hp > 0) && chance > 0 && rng() * 100 < chance) {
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
        effect = heal(attacker, attacker.maxHp * move.healing / 100, side, events) || effect;
    }
    if (status && !effect) moveEvent.noEffect = true;
};

/** Daños y efectos al final del turno de un combatiente. */
const endOfTurn = (combatant, side, opponent, events, field, rng) => {
    const v = combatant.volatile;
    if (combatant.hp === 0) return;
    // Veneno y quemadura
    if (['burn', 'poison'].includes(combatant.status)) {
        const damage = Math.max(1, Math.floor(combatant.maxHp / (combatant.status === 'poison' ? 8 : 16)));
        combatant.hp = Math.max(0, combatant.hp - damage);
        events.push({ type: 'residual', side, pokemon: combatant.name, status: combatant.status, damage, hp: combatant.hp });
        if (combatant.hp === 0) {
            events.push({ type: 'faint', side, pokemon: combatant.name });
            return;
        }
    }
    // Clima
    const weather = field.weather?.type;
    if ((weather === 'sandstorm' || weather === 'hail') && !WEATHER_IMMUNE[weather].some((t) => combatant.types.includes(t))
        && !combatant.volatile.invulnerable) {
        hurt(combatant, combatant.maxHp / 16, side, events, 'weather-damage', { weather });
        if (combatant.hp === 0) return;
    }
    // Drenadoras: el rival se cura lo que pierde
    if (v.leechSeed && opponent.hp > 0) {
        const lost = hurt(combatant, combatant.maxHp / 8, side, events, 'leech');
        heal(opponent, lost, other(side), events, 'leech-seed');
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
    // Pesadilla
    if (v.nightmare && combatant.status === 'sleep') {
        hurt(combatant, combatant.maxHp / 4, side, events, 'nightmare-damage');
        if (combatant.hp === 0) return;
    }
    // Arraigo
    if (v.ingrain) heal(combatant, combatant.maxHp / 16, side, events, 'ingrain');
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
            if (!combatant.status) {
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
 */
export const resolveTurn = ({ player, enemy, playerMove, enemyMove, rng, field: fieldIn = null, allowFlee = false, metronomePool = null }) => {
    const p = clone(player);
    const e = clone(enemy);
    const field = cloneField(fieldIn);
    const events = [];
    for (const c of [p, e]) if (c.volatile.typeOverride) c.types = [...c.volatile.typeOverride];
    // Al salir a luchar: Intimidación, clima...
    enterBattle(p, 'player', e, events, field);
    enterBattle(e, 'enemy', p, events, field);
    const lockedMove = (c, chosen) => {
        // Objeto elegido: solo el movimiento fijado (mientras le queden PP)
        const lock = c.volatile.choiceLock && c.moves.find((m) => m.name === c.volatile.choiceLock && m.ppLeft > 0);
        if (lock && chosen && chosen.name !== lock.name && !c.volatile.charging && !c.volatile.bide) return lock;
        if (c.volatile.bide) return c.moves.find((m) => m.name === 'bide') || chosen;
        if (c.volatile.charging) return c.moves.find((m) => m.name === c.volatile.charging) || chosen;
        if (c.volatile.recharge) return chosen || STRUGGLE; // no se mueve; canAct lo cuenta
        return chosen;
    };
    const pMove = lockedMove(p, playerMove);
    const eMove = lockedMove(e, enemyMove);
    for (const c of [p, e]) {
        delete c.volatile.protect;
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
    let acted = 0;
    for (const [side, attacker, defender, move] of order) {
        const first = acted === 0;
        acted += 1;
        if (!move || attacker.hp === 0 || defender.hp === 0 || fled) continue;
        if (!canAct(attacker, side, rng, events, move)) {
            // Si no puede moverse, se pierde la carga
            delete attacker.volatile.charging;
            delete attacker.volatile.invulnerable;
            continue;
        }
        const ctx = { first, defenderActed: !first, fled: false, allowFlee, metronomePool };
        useMove(attacker, defender, move, side, rng, events, field, ctx);
        if (ctx.fled) fled = side;
    }
    if (!fled) {
        endOfTurn(p, 'player', e, events, field, rng);
        endOfTurn(e, 'enemy', p, events, field, rng);
        tickField(field, events);
    }
    for (const c of [p, e]) delete c.volatile.flinch;
    return { player: p, enemy: e, events, field, fled };
};

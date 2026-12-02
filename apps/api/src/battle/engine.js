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
 *   moves: [{ name, power, accuracy, priority, pp, ppLeft, type, damageClass, target,
 *             relations: { double, half, none },
 *             ailment, ailmentChance, statChanges: [{ stat, change }], statChance,
 *             statTarget: 'user' | 'target', drain, healing }]
 * }
 *
 * `rng` es una función que devuelve [0, 1). Se inyecta para que los tests sean deterministas.
 *
 * Eventos (side = 'player' | 'enemy'):
 *   move        side = quien ataca; targetHp, damage, effectiveness, critical, missed, noEffect
 *   faint       side = quien cae
 *   status      side = quien lo sufre; status
 *   stat        side = a quien afecta; stat, change (0 = ya no puede cambiar más)
 *   cant-move   side = quien no puede moverse; reason: 'sleep' | 'freeze' | 'paralysis'
 *   wake/thaw   side = quien se despierta/descongela
 *   residual    side = quien sufre el daño; status, damage, hp
 *   heal        side = quien se cura; amount, hp
 *   recoil      side = quien se hace daño; damage, hp
 */

export const CRIT_CHANCE = 1 / 24;
export const CRIT_MULTIPLIER = 1.5;
export const STAB_MULTIPLIER = 1.5;
export const STATUSES = ['burn', 'poison', 'paralysis', 'sleep', 'freeze'];
export const STAGE_STATS = ['attack', 'defense', 'spAttack', 'spDefense', 'speed', 'accuracy', 'evasion'];

/** Tipos inmunes a cada estado. */
const STATUS_IMMUNITY = {
    burn: ['fire'],
    poison: ['poison', 'steel'],
    paralysis: ['electric'],
    freeze: ['ice'],
    sleep: [],
};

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

const isStatusMove = (move) => move.damageClass === 'status' || !(move.power > 0);

export const emptyStages = () => Object.fromEntries(STAGE_STATS.map((s) => [s, 0]));

/** Multiplicador de una etapa de estadística (-6..+6). */
export const stageMultiplier = (stage = 0) => (stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage));
/** Precisión y evasión usan otra escala. */
const accuracyMultiplier = (stage = 0) => (stage >= 0 ? (3 + stage) / 3 : 3 / (3 - stage));

/** Estadística con etapas y estados aplicados. */
export const effectiveStat = (combatant, stat) => {
    let value = combatant.stats[stat] * stageMultiplier(combatant.stages?.[stat]);
    if (stat === 'speed' && combatant.status === 'paralysis') value *= 0.5;
    return value;
};

/** Multiplicador por tipos del movimiento contra los tipos del defensor (0, 0.25, 0.5, 1, 2, 4). */
export const effectiveness = (move, defenderTypes) => {
    let multiplier = 1;
    for (const type of defenderTypes) {
        if (move.relations.none.includes(type)) multiplier *= 0;
        else if (move.relations.double.includes(type)) multiplier *= 2;
        else if (move.relations.half.includes(type)) multiplier *= 0.5;
    }
    return multiplier;
};

/** ¿Acierta? Precisión del movimiento con las etapas de precisión del atacante y evasión del defensor. */
const hits = (attacker, defender, move, rng) => {
    if (move.accuracy == null) return true;
    const stage = Math.max(-6, Math.min(6, (attacker.stages?.accuracy || 0) - (defender.stages?.evasion || 0)));
    return rng() * 100 < move.accuracy * accuracyMultiplier(stage);
};

/**
 * Daño de un movimiento. Fórmula de la versión anterior del juego
 * ((2·nivel/5 + 2) · potencia · A/D / 50 + 2) con:
 * ataque/defensa físicos o especiales (con etapas), quemadura, STAB, crítico,
 * factor aleatorio 0,85–1 y precisión.
 */
export const calcDamage = (attacker, defender, move, rng) => {
    const result = { damage: 0, effectiveness: 1, critical: false, stab: false, missed: false, noEffect: false };

    if (!hits(attacker, defender, move, rng)) {
        result.missed = true;
        return result;
    }
    if (isStatusMove(move)) {
        return result;
    }

    const special = move.damageClass === 'special';
    let attack = effectiveStat(attacker, special ? 'spAttack' : 'attack');
    const defense = effectiveStat(defender, special ? 'spDefense' : 'defense');
    if (!special && attacker.status === 'burn') attack *= 0.5;

    result.effectiveness = effectiveness(move, defender.types);
    result.stab = attacker.types.includes(move.type);
    result.critical = rng() < CRIT_CHANCE;
    const random = 0.85 + rng() * 0.15;

    const base = ((2 * attacker.level / 5 + 2) * move.power * attack / Math.max(1, defense)) / 50 + 2;
    let damage = base
        * (result.stab ? STAB_MULTIPLIER : 1)
        * (result.critical ? CRIT_MULTIPLIER : 1)
        * random
        * result.effectiveness;
    damage = Math.round(damage);
    if (result.effectiveness > 0) damage = Math.max(1, damage);
    result.damage = damage;
    return result;
};

/** ¿Actúa primero `a`? Prioridad del movimiento, después velocidad efectiva; empate a suertes. */
export const goesFirst = (a, moveA, b, moveB, rng) => {
    const prioA = moveA?.priority || 0;
    const prioB = moveB?.priority || 0;
    if (prioA !== prioB) return prioA > prioB;
    const speedA = effectiveStat(a, 'speed');
    const speedB = effectiveStat(b, 'speed');
    if (speedA !== speedB) return speedA > speedB;
    return rng() < 0.5;
};

const usableMoves = (combatant) => combatant.moves.filter((m) => m.ppLeft > 0);

/** ¿Tendría algún efecto este movimiento de estado ahora mismo? */
const statusMoveUseful = (move, user, target) => {
    if (move.ailment && STATUSES.includes(move.ailment) && !target.status
        && !STATUS_IMMUNITY[move.ailment].some((t) => target.types.includes(t))) return true;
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
            return m.power * effectiveness(m, target.types) * (enemy.types.includes(m.type) ? STAB_MULTIPLIER : 1);
        };
        return moves.reduce((best, m) => (score(m) > score(best) ? m : best));
    }
    return moves[Math.floor(rng() * moves.length)];
};

/** Movimiento del jugador por índice; si no quedan PP en ninguno, Forcejeo. */
export const pickPlayerMove = (player, moveIndex) => {
    if (usableMoves(player).length === 0) return STRUGGLE;
    const move = player.moves[moveIndex];
    if (!move) throw new Error('Movimiento no válido');
    if (move.ppLeft <= 0) throw new Error('No quedan PP para ese movimiento');
    return move;
};

const clone = (c) => ({
    ...c,
    status: c.status || null,
    sleepTurns: c.sleepTurns || 0,
    stats: { ...c.stats },
    stages: { ...emptyStages(), ...c.stages },
    moves: c.moves.map((m) => ({ ...m })),
});

const other = (side) => (side === 'player' ? 'enemy' : 'player');

/** Intenta provocar un estado. Devuelve true si se aplica. */
export const applyStatus = (target, status, side, rng, events) => {
    if (!STATUSES.includes(status) || target.hp === 0 || target.status) return false;
    if (STATUS_IMMUNITY[status].some((t) => target.types.includes(t))) return false;
    target.status = status;
    if (status === 'sleep') target.sleepTurns = 1 + Math.floor(rng() * 3);
    events.push({ type: 'status', side, pokemon: target.name, status });
    return true;
};

const applyStat = (who, stat, change, side, events) => {
    const before = who.stages[stat] || 0;
    const after = Math.max(-6, Math.min(6, before + change));
    who.stages[stat] = after;
    events.push({ type: 'stat', side, pokemon: who.name, stat, change: after - before });
    return after !== before;
};

const heal = (who, amount, side, events) => {
    const healed = Math.min(who.maxHp - who.hp, Math.max(1, Math.floor(amount)));
    if (healed <= 0) return false;
    who.hp += healed;
    events.push({ type: 'heal', side, pokemon: who.name, amount: healed, hp: who.hp });
    return true;
};

/** ¿Puede moverse este turno? (sueño, congelación, parálisis) */
const canAct = (attacker, side, rng, events) => {
    if (attacker.status === 'sleep') {
        if (attacker.sleepTurns > 0) {
            attacker.sleepTurns -= 1;
            events.push({ type: 'cant-move', side, pokemon: attacker.name, reason: 'sleep' });
            return false;
        }
        attacker.status = null;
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
    return true;
};

const useMove = (attacker, defender, move, side, rng, events) => {
    const own = attacker.moves.find((m) => m.name === move.name);
    if (own) own.ppLeft -= 1;
    const hit = calcDamage(attacker, defender, move, rng);
    defender.hp = Math.max(0, defender.hp - hit.damage);
    const moveEvent = { type: 'move', side, pokemon: attacker.name, move: move.name, moveLabel: move.label || move.name, ...hit, targetHp: defender.hp };
    events.push(moveEvent);
    if (hit.missed) return;

    const status = isStatusMove(move);
    let effect = false;

    // Drenaje (positivo) o daño de retroceso (negativo), en % del daño hecho
    if (!status && move.drain) {
        if (move.drain > 0) {
            effect = heal(attacker, hit.damage * move.drain / 100, side, events) || effect;
        } else {
            const recoil = Math.max(1, Math.floor(hit.damage * -move.drain / 100));
            attacker.hp = Math.max(0, attacker.hp - recoil);
            events.push({ type: 'recoil', side, pokemon: attacker.name, damage: recoil, hp: attacker.hp });
        }
    }
    if (defender.hp === 0) {
        events.push({ type: 'faint', side: other(side), pokemon: defender.name });
    }
    if (attacker.hp === 0) {
        events.push({ type: 'faint', side, pokemon: attacker.name });
        return;
    }

    // Estado alterado: en los de estado siempre (chance 0 = siempre); en los de daño, con su probabilidad
    if (move.ailment && defender.hp > 0) {
        const chance = move.ailmentChance || (status ? 100 : 0);
        if (chance > 0 && rng() * 100 < chance) {
            effect = applyStatus(defender, move.ailment, other(side), rng, events) || effect;
        }
    }
    // Cambios de estadísticas
    if (move.statChanges?.length) {
        const chance = move.statChance || (status ? 100 : 0);
        const toUser = move.statTarget === 'user';
        const who = toUser ? attacker : defender;
        if ((toUser || defender.hp > 0) && chance > 0 && rng() * 100 < chance) {
            for (const { stat, change } of move.statChanges) {
                effect = applyStat(who, stat, change, toUser ? side : other(side), events) || effect;
            }
        }
    }
    // Curación propia (Recuperación, etc.)
    if (move.healing > 0) {
        effect = heal(attacker, attacker.maxHp * move.healing / 100, side, events) || effect;
    }
    if (status && !effect) moveEvent.noEffect = true;
};

/** Daño de veneno y quemadura al final del turno. */
const residual = (combatant, side, events) => {
    if (combatant.hp === 0 || !['burn', 'poison'].includes(combatant.status)) return;
    const damage = Math.max(1, Math.floor(combatant.maxHp / (combatant.status === 'poison' ? 8 : 16)));
    combatant.hp = Math.max(0, combatant.hp - damage);
    events.push({ type: 'residual', side, pokemon: combatant.name, status: combatant.status, damage, hp: combatant.hp });
    if (combatant.hp === 0) events.push({ type: 'faint', side, pokemon: combatant.name });
};

/**
 * Resuelve un turno completo.
 * `playerMove` (o `enemyMove`) es null cuando ese lado ha gastado el turno en otra cosa
 * (cambio de pokemon, objeto...): entonces solo actúa el otro.
 * Devuelve copias actualizadas (hp, ppLeft, estado, etapas) y la lista de eventos para animar en el cliente.
 */
export const resolveTurn = ({ player, enemy, playerMove, enemyMove, rng }) => {
    const p = clone(player);
    const e = clone(enemy);
    const events = [];

    const order = playerMove && goesFirst(p, playerMove, e, enemyMove, rng)
        ? [['player', p, e, playerMove], ['enemy', e, p, enemyMove]]
        : [['enemy', e, p, enemyMove], ['player', p, e, playerMove]];

    for (const [side, attacker, defender, move] of order) {
        if (!move || attacker.hp === 0 || defender.hp === 0) continue;
        if (!canAct(attacker, side, rng, events)) continue;
        useMove(attacker, defender, move, side, rng, events);
    }
    residual(p, 'player', events);
    residual(e, 'enemy', events);
    return { player: p, enemy: e, events };
};

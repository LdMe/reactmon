/**
 * Motor de combate: funciones puras, sin base de datos.
 *
 * Un "combatiente" es una foto plana de un Pokémon (ver snapshot.js):
 * {
 *   id, name, level, hp, maxHp,
 *   types: ['grass', 'poison'],
 *   stats: { attack, defense, spAttack, spDefense, speed },
 *   moves: [{ name, power, accuracy, priority, pp, ppLeft, type, damageClass,
 *             relations: { double: [...], half: [...], none: [...] } }]
 * }
 *
 * `rng` es una función que devuelve [0, 1). Se inyecta para que los tests sean deterministas.
 */

export const CRIT_CHANCE = 1 / 24;
export const CRIT_MULTIPLIER = 1.5;
export const STAB_MULTIPLIER = 1.5;

/** Movimiento de emergencia cuando no quedan PP en ningún movimiento. */
export const STRUGGLE = Object.freeze({
    name: 'struggle',
    power: 50,
    accuracy: null,
    priority: 0,
    pp: Infinity,
    ppLeft: Infinity,
    type: 'typeless',
    damageClass: 'physical',
    relations: { double: [], half: [], none: [] },
});

const isStatusMove = (move) => move.damageClass === 'status' || !(move.power > 0);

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

/**
 * Daño de un movimiento. Fórmula de la versión anterior del juego
 * ((2·nivel/5 + 2) · potencia · A/D / 50 + 2) con:
 * ataque/defensa físicos o especiales, STAB, crítico, factor aleatorio 0,85–1 y precisión.
 */
export const calcDamage = (attacker, defender, move, rng) => {
    const result = { damage: 0, effectiveness: 1, critical: false, stab: false, missed: false, noEffect: false };

    if (move.accuracy != null && rng() * 100 >= move.accuracy) {
        result.missed = true;
        return result;
    }
    if (isStatusMove(move)) {
        // Los efectos de estado llegarán en la Fase 5
        result.noEffect = true;
        return result;
    }

    const special = move.damageClass === 'special';
    const attack = special ? attacker.stats.spAttack : attacker.stats.attack;
    const defense = special ? defender.stats.spDefense : defender.stats.defense;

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

/** ¿Actúa primero `a`? Prioridad del movimiento, después velocidad; empate a suertes. */
export const goesFirst = (a, moveA, b, moveB, rng) => {
    const prioA = moveA?.priority || 0;
    const prioB = moveB?.priority || 0;
    if (prioA !== prioB) return prioA > prioB;
    if (a.stats.speed !== b.stats.speed) return a.stats.speed > b.stats.speed;
    return rng() < 0.5;
};

const usableMoves = (combatant) => combatant.moves.filter((m) => m.ppLeft > 0);

/**
 * Movimiento del rival.
 * Salvajes: al azar. Entrenadores (`smart`): el de más daño esperado el 70 % de las veces.
 */
export const chooseEnemyMove = (enemy, target, rng, { smart = false } = {}) => {
    const moves = usableMoves(enemy);
    if (moves.length === 0) return STRUGGLE;
    if (smart && rng() < 0.7) {
        const score = (m) => isStatusMove(m)
            ? 0
            : m.power * effectiveness(m, target.types) * (enemy.types.includes(m.type) ? STAB_MULTIPLIER : 1);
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

const clone = (c) => ({ ...c, stats: { ...c.stats }, moves: c.moves.map((m) => ({ ...m })) });

const useMove = (attacker, defender, move, side, rng, events) => {
    const own = attacker.moves.find((m) => m.name === move.name);
    if (own) own.ppLeft -= 1;
    const hit = calcDamage(attacker, defender, move, rng);
    defender.hp = Math.max(0, defender.hp - hit.damage);
    events.push({ type: 'move', side, pokemon: attacker.name, move: move.name, ...hit, targetHp: defender.hp });
    if (defender.hp === 0) {
        events.push({ type: 'faint', side: side === 'player' ? 'enemy' : 'player', pokemon: defender.name });
    }
};

/**
 * Resuelve un turno completo.
 * `playerMove` es null cuando el jugador ha gastado el turno en otra cosa (cambio de pokemon):
 * entonces solo ataca el rival.
 * Devuelve copias actualizadas (hp, ppLeft) y la lista de eventos para animar en el cliente.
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
        useMove(attacker, defender, move, side, rng, events);
    }
    return { player: p, enemy: e, events };
};

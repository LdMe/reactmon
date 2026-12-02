import Pokemon from '../models/pokemon.js';
import { backfillMeta } from '../controllers/pokemon/moveController.js';
import { emptyStages } from './engine.js';

const STAT_KEYS = {
    attack: 'attack',
    defense: 'defense',
    'special-attack': 'spAttack',
    'special-defense': 'spDefense',
    speed: 'speed',
    accuracy: 'accuracy',
    evasion: 'evasion',
};
// Movimientos cuyos cambios de estadísticas son para quien los usa. Ojo: 'net-good-stats' NO es uno
// de ellos (Gruñido o Malicioso lo son: bajan las del rival y eso es "bueno" para quien lo usa).
const USER_TARGETS = ['user', 'users-field', 'user-and-allies', 'user-or-ally', 'all-allies', 'ally'];
const RAISE_CATEGORIES = ['damage-raise', 'damage+raise'];

const names = (list = []) => list.map((t) => t?.name ?? t).filter(Boolean);
/**
 * Estadística a un nivel, con la fórmula de los juegos: base · 2 · nivel / 100 + 5
 * (la base lleva el multiplicador individual de cada pokemon, entre 0,75 y 1,25).
 */
export const statAtLevel = (stat, level) => (stat
    ? Math.floor(2 * stat.base_stat * (stat.multiplier || 1) * (level || 1) / 100) + 5
    : 5);
const statValue = (stats, index, level) => statAtLevel(stats?.[index], level);

/** Nombre del movimiento en castellano (PokeAPI), o el interno si no lo tiene. */
export const moveLabel = (move) =>
    move?.names?.find((n) => n.language?.name === 'es')?.name || move?.name;

export const ppKey = (pokemonId, moveName) => `${pokemonId}:${moveName}`;

/** PP que le quedan a un movimiento según el pokemon guardado (undefined = lleno). */
export const savedPp = (pokemon, moveName) => {
    const saved = pokemon?.movePp;
    const value = saved instanceof Map ? saved.get(moveName) : saved?.[moveName];
    return Number.isFinite(value) ? value : undefined;
};

/** Movimiento de la BD (con `type` poblado) -> movimiento del motor. */
export const toEngineMove = (move, ppLeft) => {
    const rel = move.type?.damage_relations || {};
    const pp = move.pp || 10;
    const meta = move.meta || null;
    const damageClass = move.damage_class?.name || 'physical';
    const ailment = meta?.ailment?.name;
    const statChanges = (move.stat_changes || [])
        .map((c) => ({ stat: STAT_KEYS[c.stat?.name], change: c.change }))
        .filter((c) => c.stat && c.change);
    const toUser = USER_TARGETS.includes(move.target?.name) || RAISE_CATEGORIES.includes(meta?.category?.name);
    return {
        name: move.name,
        label: moveLabel(move),
        power: move.power || 0,
        accuracy: move.accuracy ?? null,
        priority: move.priority || 0,
        pp,
        ppLeft: ppLeft ?? pp,
        type: move.type?.name || 'normal',
        damageClass,
        target: move.target?.name || 'selected-pokemon',
        ailment: ailment && ailment !== 'none' ? ailment : null,
        ailmentChance: meta?.ailment_chance || 0,
        statChanges,
        // Sin meta (movimientos antiguos) se usa effect_chance para los de daño
        statChance: meta ? (meta.stat_chance || 0) : (damageClass === 'status' ? 0 : (move.effect_chance || 0)),
        statTarget: toUser ? 'user' : 'target',
        drain: meta?.drain || 0,
        healing: meta?.healing || 0,
        // Efectos extra (ver engine.js): categoría de PokeAPI, golpes, turnos, retroceso y crítico
        category: meta?.category?.name || null,
        minHits: meta?.min_hits || null,
        maxHits: meta?.max_hits || null,
        minTurns: meta?.min_turns || null,
        maxTurns: meta?.max_turns || null,
        flinchChance: meta?.flinch_chance || 0,
        critRate: meta?.crit_rate || 0,
        relations: {
            double: names(rel.double_damage_to),
            half: names(rel.half_damage_to),
            none: names(rel.no_damage_to),
        },
    };
};

/**
 * Documento Pokemon (con activeMoves.type poblado) -> combatiente del motor.
 * `pp` es el Map del combate con los PP gastados; `stages`, las etapas de estadísticas del combate.
 */
export const toCombatant = (pokemon, pp, stages, volatile) => {
    const id = String(pokemon._id);
    return {
        id,
        name: pokemon.name,
        level: pokemon.level,
        hp: pokemon.hp,
        maxHp: pokemon.maxHp,
        types: names(pokemon.types),
        stats: {
            attack: statValue(pokemon.stats, 1, pokemon.level),
            defense: statValue(pokemon.stats, 2, pokemon.level),
            spAttack: statValue(pokemon.stats, 3, pokemon.level),
            spDefense: statValue(pokemon.stats, 4, pokemon.level),
            speed: statValue(pokemon.stats, 5, pokemon.level),
        },
        status: pokemon.status || null,
        sleepTurns: pokemon.sleepTurns || 0,
        stages: { ...emptyStages(), ...stages },
        // Estado temporal del combate (confusión, Drenadoras, atrapado, cargando...; ver engine.js)
        volatile: { ...(volatile || {}) },
        moves: (pokemon.activeMoves || []).filter(Boolean).map((m) => toEngineMove(m, pp?.get(ppKey(id, m.name)) ?? savedPp(pokemon, m.name))),
    };
};

/** Carga pokemons con sus movimientos y tipos, en el orden de `ids`. */
export const loadPokemons = async (ids) => {
    const docs = await Pokemon.find({ _id: { $in: ids } })
        .populate({ path: 'activeMoves', populate: { path: 'type' } });
    // Movimientos guardados antes de que existiera `meta` (sin él no envenenan, duermen, confunden...):
    // se completan una vez desde PokeAPI y quedan guardados
    const missing = [...new Map(docs.flatMap((d) => d.activeMoves || [])
        .filter((m) => m && m.meta === undefined).map((m) => [m.name, m])).values()];
    if (missing.length) {
        await Promise.all(missing.map((m) => backfillMeta(m).catch(() => false)));
        for (const doc of docs) {
            for (const m of doc.activeMoves || []) {
                const filled = missing.find((x) => x.name === m?.name);
                if (filled && m.meta === undefined) m.meta = filled.meta;
            }
        }
    }
    const byId = new Map(docs.map((d) => [String(d._id), d]));
    return ids.map((id) => byId.get(String(id))).filter(Boolean);
};

import Pokemon from '../models/pokemon.js';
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
const SELF_CATEGORIES = ['net-good-stats', 'damage+raise'];

const names = (list = []) => list.map((t) => t?.name ?? t).filter(Boolean);
const statValue = (stats, index) => {
    const stat = stats?.[index];
    return stat ? Math.round(stat.base_stat * (stat.multiplier || 1)) : 1;
};

/** Nombre del movimiento en castellano (PokeAPI), o el interno si no lo tiene. */
export const moveLabel = (move) =>
    move?.names?.find((n) => n.language?.name === 'es')?.name || move?.name;

export const ppKey = (pokemonId, moveName) => `${pokemonId}:${moveName}`;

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
    const toUser = SELF_CATEGORIES.includes(meta?.category?.name) || move.target?.name === 'user';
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
            attack: statValue(pokemon.stats, 1),
            defense: statValue(pokemon.stats, 2),
            spAttack: statValue(pokemon.stats, 3),
            spDefense: statValue(pokemon.stats, 4),
            speed: statValue(pokemon.stats, 5),
        },
        status: pokemon.status || null,
        sleepTurns: pokemon.sleepTurns || 0,
        stages: { ...emptyStages(), ...stages },
        // Estado temporal del combate (confusión, Drenadoras, atrapado, cargando...; ver engine.js)
        volatile: { ...(volatile || {}) },
        moves: (pokemon.activeMoves || []).filter(Boolean).map((m) => toEngineMove(m, pp?.get(ppKey(id, m.name)))),
    };
};

/** Carga pokemons con sus movimientos y tipos, en el orden de `ids`. */
export const loadPokemons = async (ids) => {
    const docs = await Pokemon.find({ _id: { $in: ids } })
        .populate({ path: 'activeMoves', populate: { path: 'type' } });
    const byId = new Map(docs.map((d) => [String(d._id), d]));
    return ids.map((id) => byId.get(String(id))).filter(Boolean);
};

import Pokemon from '../models/pokemon.js';

const names = (list = []) => list.map((t) => t?.name ?? t).filter(Boolean);
const statValue = (stats, index) => {
    const stat = stats?.[index];
    return stat ? Math.round(stat.base_stat * (stat.multiplier || 1)) : 1;
};

export const ppKey = (pokemonId, moveName) => `${pokemonId}:${moveName}`;

/** Movimiento de la BD (con `type` poblado) -> movimiento del motor. */
export const toEngineMove = (move, ppLeft) => {
    const rel = move.type?.damage_relations || {};
    const pp = move.pp || 10;
    return {
        name: move.name,
        power: move.power || 0,
        accuracy: move.accuracy ?? null,
        priority: move.priority || 0,
        pp,
        ppLeft: ppLeft ?? pp,
        type: move.type?.name || 'normal',
        damageClass: move.damage_class?.name || 'physical',
        relations: {
            double: names(rel.double_damage_to),
            half: names(rel.half_damage_to),
            none: names(rel.no_damage_to),
        },
    };
};

/**
 * Documento Pokemon (con activeMoves.type poblado) -> combatiente del motor.
 * `pp` es el Map del combate con los PP gastados.
 */
export const toCombatant = (pokemon, pp) => {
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

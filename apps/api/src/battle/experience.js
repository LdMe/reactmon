import Pokemon from '../models/pokemon.js';
import Move from '../models/templates/move.js';
import { moveLabel, statAtLevel } from './snapshot.js';
import pokemonController from '../controllers/pokemon/pokemonController.js';
import { getSettings } from '../settings.js';
import { eventMultiplierSync } from '../events.js';
import { addBond, bondForXp } from '../bond.js';

/** { nombreInterno: nombre en castellano } de una lista de movimientos. */
const moveLabels = async (names) => {
    if (names.length === 0) return {};
    const docs = await Move.find({ name: { $in: names } }, { name: 1, names: 1 });
    return Object.fromEntries(docs.map((d) => [d.name, moveLabel(d)]));
};

/** Ids de los movimientos que sabe (poblados o no). */
const moveIds = (pokemon) => (pokemon?.activeMoves || []).map((m) => String(m?._id ?? m));

/**
 * Experiencia.
 * - Para pasar del nivel L al L+1 hacen falta L² + 10·L puntos (75 a nivel 5, 3000 a nivel 50).
 * - Debilitar a un rival da 12 · nivel del rival, multiplicado por la diferencia de nivel con el pokemon
 *   que lo debilita (entre ×0,5 y ×2) y por 1,5 si es de entrenador o gimnasio.
 * Se reparte a partes iguales entre los que han luchado contra él y siguen en pie; quien lleva
 * Repartir Exp. sin haber luchado se lleva la mitad y los que han luchado, la otra mitad (ver reward en service.js).
 */
export const xpToNext = (level) => level * level + 10 * level;

export const xpReward = (enemyLevel, ownLevel, kind) => {
    const ratio = Math.min(2, Math.max(0.5, enemyLevel / Math.max(1, ownLevel)));
    const multiplier = kind === 'wild' ? 1 : 1.5;
    return Math.max(1, Math.floor(enemyLevel * 12 * ratio * multiplier * getSettings().multipliers.xp * eventMultiplierSync('xp')));
};

/** Estadísticas de un pokemon a su nivel (las mismas que en combate), para enseñar lo que suben. */
const STAT_ORDER = ['hp', 'attack', 'defense', 'spAttack', 'spDefense', 'speed'];
export const statsOf = (pokemon) => Object.fromEntries(STAT_ORDER.map((key, i) => [
    key, i === 0 ? pokemon.maxHp : statAtLevel(pokemon.stats?.[i], pokemon.level),
]));
const statChanges = (before, after) => STAT_ORDER.map((key) => ({ stat: key, value: after[key], gain: after[key] - before[key] }));

/**
 * Suma experiencia y sube los niveles que toque (con evoluciones y movimientos nuevos).
 * Con el nivel máximo del entrenador alcanzado, la experiencia se queda en la barra llena.
 * Añade a `events`: xp, level-up, evolve, learn-move (lo que corresponda).
 */
export const gainXp = async (pokemonId, amount, events, { share = false } = {}) => {
    const pokemon = await Pokemon.findById(pokemonId).populate('owner');
    if (!pokemon) return null;
    const cap = Math.min(100, pokemon.owner?.maxLevel ?? 100);
    // `bar`: tramos de la barra de experiencia para animarla (uno por cada nivel que atraviesa)
    const bar = [];
    const xpEvent = { type: 'xp', pokemon: pokemon.name, id: String(pokemon._id), amount, bar, ...(share ? { share: true } : {}) };
    events.push(xpEvent);

    let from = Math.min(pokemon.xp || 0, xpToNext(pokemon.level));
    let xp = (pokemon.xp || 0) + amount;
    let levels = 0;
    let level = pokemon.level;
    while (level < cap && xp >= xpToNext(level)) {
        bar.push({ level, from, to: xpToNext(level), next: xpToNext(level) });
        xp -= xpToNext(level);
        from = 0;
        level += 1;
        levels += 1;
    }
    if (level >= cap) xp = Math.min(xp, xpToNext(level));
    bar.push({ level, from, to: xp, next: xpToNext(level) });
    await Pokemon.updateOne({ _id: pokemon._id }, { xp });
    // Combatir juntos une: algo de vínculo por la experiencia y más por cada nivel (antes de subir, por si evoluciona por amistad)
    if (pokemon.owner) await addBond(pokemon._id, bondForXp(levels));

    let updated = pokemon;
    for (let i = 0; i < levels; i++) {
        const before = { name: updated.name, pending: updated.pendingMoves?.length || 0, stats: statsOf(updated), moves: moveIds(updated) };
        updated = await pokemonController.addLevel(pokemon._id);
        if (!updated) break;
        // stats: [{ stat, value, gain }] para enseñar qué ha subido y cuánto
        events.push({ type: 'level-up', pokemon: before.name, level: updated.level, id: String(pokemon._id), stats: statChanges(before.stats, statsOf(updated)) });
        if (updated.name !== before.name) {
            events.push({ type: 'evolve', from: before.name, to: updated.name, id: String(pokemon._id), speciesId: Number(updated.id) });
        }
        // Con hueco, el movimiento se aprende sin preguntar: también se dice
        const added = moveIds(updated).filter((id) => !before.moves.includes(id));
        if (added.length > 0) {
            const docs = await Move.find({ _id: { $in: added } }, { name: 1, names: 1 });
            for (const doc of docs) events.push({ type: 'learn', pokemon: updated.name, id: String(pokemon._id), move: moveLabel(doc), auto: true });
        }
        const newMoves = (updated.pendingMoves || []).slice(before.pending);
        const labels = await moveLabels(newMoves);
        for (const move of newMoves) {
            events.push({ type: 'learn-move', pokemon: updated.name, id: String(pokemon._id), move, moveLabel: labels[move] || move });
        }
    }
    return updated;
};

/**
 * Guardería y huevos.
 * - Caben dos pokemon (salen del equipo o del PC) y ganan experiencia con el tiempo real.
 *   Al sacar uno se paga según los niveles que haya subido; sube con evoluciones y movimientos nuevos.
 * - Con una pareja que pueda criar (macho y hembra con un grupo huevo en común, o con Ditto; ver pairInfo
 *   en breeding.js), cada EGG_HOURS aparece un huevo de la especie de la madre. El hijo hereda las stats
 *   de los dos con algo de azar y algunos movimientos (ver config/breeding.js); los objetos de cría que
 *   lleven equipados se gastan.
 * - Los huevos eclosionan tras ganar unos cuantos combates (más cuanto más rara es la especie).
 *
 * user.daycare = { slots: [{ pokemon, since }], eggAt } | null (las antiguas: { pokemon, since, eggAt })
 * user.eggs = [{ species, id, progress, needed, since, stats: [6 multiplicadores], moves: [heredados], parents }]
 */
import Pokemon from './models/pokemon.js';
import SpeciesTemplate from './models/templates/species.js';
import HttpError from './utils/httpError.js';
import { getUserOr404, sameId } from './controllers/guards.js';
import { assertNoActiveBattle } from './battle/service.js';
import { xpToNext, gainXp } from './battle/experience.js';
import pokemonController from './controllers/pokemon/pokemonController.js';
import { getSettings } from './settings.js';
import { defaultRarity } from './config/pokemon.js';
import { inheritStats, inheritedMoves, KNOT_ITEM, SMOOTH_ITEM, BREEDING_ITEMS } from './config/breeding.js';
import { ensureGenders, parentInfo, pairInfo, pairSummary, compatibilityWith } from './breeding.js';
import { registerCaught } from './pokedex.js';
import { trackMissions, happeningsFromEvents } from './missions.js';
import { MAX_TEAM, storageFull } from './storage.js';
import { addMoney } from './economy.js';

export const XP_PER_MINUTE = 2;
export const EGG_HOURS = 4;
export const MAX_EGGS = 3;
export const MAX_SLOTS = 2;
const EGG_STEPS = { common: 3, uncommon: 5, rare: 8, 'very-rare': 12, legendary: 20 };

const minutesSince = (date, now = new Date()) => Math.max(0, Math.floor((now - new Date(date)) / 60000));

/** Niveles que subiría con `xp` puntos desde (nivel, xp actual), sin pasar de `cap`. */
export const levelsFor = (level, currentXp, xp, cap) => {
    let lvl = level;
    let pool = (currentXp || 0) + xp;
    while (lvl < cap && pool >= xpToNext(lvl)) {
        pool -= xpToNext(lvl);
        lvl += 1;
    }
    return lvl - level;
};

export const withdrawCost = (levels) => 100 + levels * 100;

/** Pokemon de la guardería: [{ pokemon, since }] (admite el formato antiguo, de uno solo). */
export const daycareSlots = (user) => {
    const d = user.daycare;
    if (!d) return [];
    if (Array.isArray(d.slots)) return d.slots;
    return d.pokemon ? [{ pokemon: d.pokemon, since: d.since }] : [];
};

const saveSlots = (user, slots, eggAt) => {
    user.daycare = slots.length ? { slots, eggAt } : null;
    user.markModified('daycare');
};

let random = Math.random;
/** Para los tests: azar de la herencia. */
export const setBreedingRandom = (fn) => { random = fn || Math.random; };

/** La pareja de la guardería: { ok, species?, reason? } o null si no hay dos. */
const pairOf = async (docs) => {
    if (docs.length < 2 || docs.some((d) => !d)) return null;
    const [a, b] = await Promise.all(docs.map(parentInfo));
    return pairInfo(a, b);
};

export const daycareView = async (username, now = new Date()) => {
    const user = await getUserOr404(username);
    const eggs = (user.eggs || []).map((egg) => ({ ...egg, left: Math.max(0, egg.needed - egg.progress) }));
    const slots = daycareSlots(user);
    const docs = await Promise.all(slots.map((s) => Pokemon.findById(s.pokemon)));
    await ensureGenders(docs.filter(Boolean));
    const pair = await pairOf(docs);
    const eggAt = user.daycare?.eggAt || slots[1]?.since || null;
    const waited = eggAt ? minutesSince(eggAt, now) : 0;
    return {
        slots: slots.map((slot, i) => {
            const pokemon = docs[i];
            const minutes = minutesSince(slot.since, now);
            const xp = minutes * XP_PER_MINUTE;
            const levels = pokemon ? levelsFor(pokemon.level, pokemon.xp, xp, Math.min(100, user.maxLevel)) : 0;
            return {
                pokemon: pokemon && {
                    _id: pokemon._id, name: pokemon.name, level: pokemon.level, id: pokemon.id, shiny: pokemon.shiny,
                    sprites: pokemon.sprites, gender: pokemon.gender ?? null, grade: pokemon.grade, quality: pokemon.quality,
                    stats: pokemon.stats, heldItem: pokemon.heldItem,
                },
                since: slot.since,
                minutes,
                xp,
                levels,
                cost: withdrawCost(levels),
            };
        }),
        maxSlots: MAX_SLOTS,
        pair: pairSummary(pair),
        eggReady: Boolean(pair?.ok) && waited >= EGG_HOURS * 60 && eggs.length < MAX_EGGS,
        nextEggIn: pair?.ok ? Math.max(0, EGG_HOURS * 60 - waited) : null,
        eggs,
        maxEggs: MAX_EGGS,
        xpPerMinute: XP_PER_MINUTE,
        eggHours: EGG_HOURS,
    };
};

/**
 * Con un pokemon en la guardería: si podría tener huevos con cada uno de los demás (equipo y PC),
 * para saberlo antes de dejar el segundo. { partner, candidates: { [id]: { ok, reason?, mother? } } }
 */
export const daycareCompatibility = async (username) => {
    const user = await getUserOr404(username);
    const slots = daycareSlots(user);
    if (slots.length !== 1) return { partner: null, candidates: {} };
    const partner = await Pokemon.findById(slots[0].pokemon, { name: 1, id: 1, gender: 1 }).lean();
    const candidates = await Pokemon.find({ _id: { $in: [...user.pokemons, ...user.savedPokemons] } }, { name: 1, id: 1, gender: 1 }).lean();
    await ensureGenders([partner, ...candidates].filter(Boolean));
    if (!partner) return { partner: null, candidates: {} };
    return { partner: partner.name, candidates: await compatibilityWith(partner, candidates) };
};

export const deposit = async (username, pokemonId) => {
    const user = await getUserOr404(username);
    const slots = daycareSlots(user);
    if (slots.length >= MAX_SLOTS) throw new HttpError(409, 'La guardería está llena');
    const inTeam = user.pokemons.some((p) => sameId(p, pokemonId));
    const inPc = user.savedPokemons.some((p) => sameId(p, pokemonId));
    if (!inTeam && !inPc) throw new HttpError(404, 'Ese pokemon no es tuyo');
    if (inTeam && user.pokemons.length === 1) throw new HttpError(409, 'No puedes quedarte sin equipo');
    if (await Pokemon.exists({ _id: pokemonId, listed: true })) throw new HttpError(409, 'Está a la venta en el mercado: retira la oferta antes');
    await assertNoActiveBattle(username);
    user.pokemons = user.pokemons.filter((p) => !sameId(p, pokemonId));
    user.savedPokemons = user.savedPokemons.filter((p) => !sameId(p, pokemonId));
    const now = new Date();
    // El reloj del huevo empieza cuando hay pareja
    saveSlots(user, [...slots, { pokemon: pokemonId, since: now }], slots.length === 1 ? now : null);
    await user.save();
    return daycareView(username);
};

/** Recoge un pokemon de la guardería (`pokemonId`; si solo hay uno, puede faltar). */
export const withdraw = async (username, pokemonId = null, now = new Date()) => {
    const user = await getUserOr404(username);
    const slots = daycareSlots(user);
    if (slots.length === 0) throw new HttpError(404, 'No hay ningún pokemon en la guardería');
    const index = pokemonId ? slots.findIndex((s) => sameId(s.pokemon, pokemonId)) : (slots.length === 1 ? 0 : -1);
    if (index === -1) throw new HttpError(404, pokemonId ? 'Ese pokemon no está en la guardería' : 'Elige cuál recoges');
    if (storageFull(user)) throw new HttpError(409, 'Tienes el equipo y el PC llenos');
    await assertNoActiveBattle(username);
    const view = await daycareView(username, now);
    const { cost, xp } = view.slots[index];
    if ((user.money || 0) < cost) throw new HttpError(409, `Necesitas ${cost} monedas para recogerlo`);
    const id = slots[index].pokemon;
    const events = [];
    if (xp > 0) await gainXp(id, xp, events);
    addMoney(user, -cost, 'daycare');
    if (user.pokemons.length < MAX_TEAM) user.pokemons.push(id);
    else user.savedPokemons.push(id);
    // Sin pareja, el reloj del huevo se para
    saveSlots(user, slots.filter((_, i) => i !== index), null);
    trackMissions(user, happeningsFromEvents(events));
    registerCaught(user, events.filter((e) => e.type === 'evolve').map((e) => e.speciesId));
    await user.save();
    return { events, cost, pokemon: await Pokemon.findById(id) };
};

export const collectEgg = async (username, now = new Date()) => {
    const user = await getUserOr404(username);
    const view = await daycareView(username, now);
    if (!view.pair) throw new HttpError(409, 'Hacen falta dos pokemon en la guardería');
    if (!view.pair.ok) throw new HttpError(409, view.pair.reason);
    if (!view.eggReady) {
        throw new HttpError(409, (user.eggs || []).length >= MAX_EGGS ? `Como mucho ${MAX_EGGS} huevos a la vez` : 'Todavía no hay ningún huevo');
    }
    const slots = daycareSlots(user);
    const parents = await Promise.all(slots.map((s) => Pokemon.findById(s.pokemon)));
    const pair = await pairOf(parents);
    const name = pair.species;
    const template = await pokemonController.fetchPokemon(name);
    const species = await SpeciesTemplate.findOne({ id: Number(template?.id) }).lean();
    if (!template?.id) throw new HttpError(503, 'No se ha podido preparar el huevo');

    // Objetos de cría equipados: el Lazo destino del padre con mejores stats y la Piedra eterna de cualquiera
    const knotHolders = parents.filter((p) => p.heldItem === KNOT_ITEM);
    const total = (p) => (p.stats || []).reduce((sum, s) => sum + (Number(s.multiplier) || 1), 0);
    const knot = knotHolders.sort((x, y) => total(y) - total(x))[0] || null;
    const smooth = parents.some((p) => p.heldItem === SMOOTH_ITEM);
    const stats = inheritStats(parents[0], parents[1], { random, knot, smooth });
    const used = parents.filter((p) => BREEDING_ITEMS.includes(p.heldItem));
    await Promise.all(used.map((p) => Pokemon.updateOne({ _id: p._id }, { $set: { heldItem: null } })));

    // Movimientos que hereda: los huevo del padre y los que saben los dos (ver config/breeding.js)
    const known = (p) => (p?.activeMoves || []).map((m) => m?.name).filter(Boolean);
    const moves = inheritedMoves(template.moves, known(pair.father?.pokemon), known(pair.mother?.pokemon));

    saveSlots(user, slots, now);
    const needed = EGG_STEPS[defaultRarity(species)] || 5;
    user.eggs = [...(user.eggs || []), { species: name, id: Number(template.id), progress: 0, needed, since: now, stats, moves, parents: parents.map((p) => p.name) }];
    user.markModified('eggs');
    await user.save();
    return { ...(await daycareView(username, now)), usedItems: used.map((p) => ({ pokemon: p.name, item: p.heldItem })) };
};

/**
 * Tras ganar un combate, los huevos avanzan; los que llegan eclosionan (nivel 5, más probabilidad
 * de shiny, con las stats heredadas) en el equipo o el PC. Añade eventos 'hatch'.
 */
export const advanceEggs = async (user, events) => {
    if (!user.eggs?.length) return;
    const keep = [];
    for (const egg of user.eggs) {
        const progress = egg.progress + 1;
        if (progress < egg.needed || storageFull(user)) {
            keep.push({ ...egg, progress: Math.min(progress, egg.needed) });
            continue;
        }
        const baby = await pokemonController.getNewPokemon(egg.species, {
            level: 5, save: true, canBeShiny: true, shinyChance: Math.min(1, getSettings().shinyChance * 2),
            // Huevos de antes de la cría (sin stats): al azar, como siempre
            stats: Array.isArray(egg.stats) && egg.stats.length === 6 ? egg.stats.map((multiplier) => ({ multiplier })) : null,
            inheritedMoves: egg.moves || [],
        });
        if (!baby?._id) {
            keep.push(egg);
            continue;
        }
        await Pokemon.updateOne({ _id: baby._id }, { $set: { owner: user._id, xp: 0 }, $unset: { origin: 1 } });
        if (user.pokemons.length < MAX_TEAM) user.pokemons.push(baby._id);
        else user.savedPokemons.push(baby._id);
        user.capturedPokemons = [...new Set([...(user.capturedPokemons || []), Number(baby.id)])];
        user.seenPokemons = [...new Set([...(user.seenPokemons || []), Number(baby.id)])];
        events.push({ type: 'hatch', pokemon: baby.name, shiny: Boolean(baby.shiny), grade: baby.grade });
    }
    user.eggs = keep;
    user.markModified?.('eggs');
};

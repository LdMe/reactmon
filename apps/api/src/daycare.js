/**
 * Guardería y huevos.
 * - Se deja un pokemon (sale del equipo o del PC) y gana experiencia con el tiempo real.
 *   Al sacarlo se paga según los niveles que haya subido; sube con evoluciones y movimientos nuevos.
 * - Cada EGG_HOURS en la guardería aparece un huevo de su especie base (si puede criar).
 *   Los huevos eclosionan tras ganar unos cuantos combates (más cuanto más rara es la especie).
 *
 * user.daycare = { pokemon, since, eggAt } | null · user.eggs = [{ species, id, progress, needed, since }]
 */
import Pokemon from './models/pokemon.js';
import SpeciesTemplate from './models/templates/species.js';
import HttpError from './utils/httpError.js';
import { getUserOr404, sameId } from './controllers/guards.js';
import { assertNoActiveBattle } from './battle/service.js';
import { xpToNext, gainXp } from './battle/experience.js';
import pokemonController from './controllers/pokemon/pokemonController.js';
import evolutionController from './controllers/pokemon/evolutionController.js';
import { getSettings } from './settings.js';
import { defaultRarity, MAX_POKEMON } from './config/pokemon.js';
import { trackMissions, happeningsFromEvents } from './missions.js';

export const XP_PER_MINUTE = 2;
export const EGG_HOURS = 4;
export const MAX_EGGS = 3;
const MAX_TEAM = 6;
const MAX_PC = 30;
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

/** Especie con la que nace el huevo: la primera fase de su cadena que esté en el juego. */
const eggSpecies = async (pokemon) => {
    const chain = await evolutionController.getEvolutions(pokemon).catch(() => []);
    let stage = chain.find((s) => s.name === pokemon.name);
    while (stage?.from) {
        const previous = chain.find((s) => s.name === stage.from);
        if (!previous || (previous.id && previous.id > MAX_POKEMON)) break;
        stage = previous;
    }
    return stage?.name || pokemon.name;
};

/** ¿Puede criar? (no los legendarios, míticos ni los del grupo "sin huevos"). */
const canBreed = (species) => species && !species.is_legendary && !species.is_mythical
    && !(species.egg_groups || []).some((g) => (g?.name ?? g) === 'no-eggs');

export const daycareView = async (username, now = new Date()) => {
    const user = await getUserOr404(username);
    const eggs = (user.eggs || []).map((egg) => ({ ...egg, left: Math.max(0, egg.needed - egg.progress) }));
    if (!user.daycare?.pokemon) return { pokemon: null, eggs, maxEggs: MAX_EGGS, xpPerMinute: XP_PER_MINUTE, eggHours: EGG_HOURS };
    const pokemon = await Pokemon.findById(user.daycare.pokemon, { moves: 0, evolutions: 0 }).lean();
    const minutes = minutesSince(user.daycare.since, now);
    const xp = minutes * XP_PER_MINUTE;
    const levels = pokemon ? levelsFor(pokemon.level, pokemon.xp, xp, Math.min(100, user.maxLevel)) : 0;
    const eggReady = minutesSince(user.daycare.eggAt || user.daycare.since, now) >= EGG_HOURS * 60;
    return {
        pokemon: pokemon && { _id: pokemon._id, name: pokemon.name, level: pokemon.level, id: pokemon.id, shiny: pokemon.shiny, sprite: pokemon.sprites?.front_default },
        since: user.daycare.since,
        minutes,
        xp,
        levels,
        cost: withdrawCost(levels),
        eggReady: eggReady && eggs.length < MAX_EGGS,
        nextEggIn: Math.max(0, EGG_HOURS * 60 - minutesSince(user.daycare.eggAt || user.daycare.since, now)),
        eggs,
        maxEggs: MAX_EGGS,
        xpPerMinute: XP_PER_MINUTE,
        eggHours: EGG_HOURS,
    };
};

export const deposit = async (username, pokemonId) => {
    const user = await getUserOr404(username);
    if (user.daycare?.pokemon) throw new HttpError(409, 'Ya hay un pokemon en la guardería');
    const inTeam = user.pokemons.some((p) => sameId(p, pokemonId));
    const inPc = user.savedPokemons.some((p) => sameId(p, pokemonId));
    if (!inTeam && !inPc) throw new HttpError(404, 'Ese pokemon no es tuyo');
    if (inTeam && user.pokemons.length === 1) throw new HttpError(409, 'No puedes quedarte sin equipo');
    await assertNoActiveBattle(username);
    user.pokemons = user.pokemons.filter((p) => !sameId(p, pokemonId));
    user.savedPokemons = user.savedPokemons.filter((p) => !sameId(p, pokemonId));
    user.daycare = { pokemon: pokemonId, since: new Date(), eggAt: new Date() };
    user.markModified('daycare');
    await user.save();
    return daycareView(username);
};

export const withdraw = async (username, now = new Date()) => {
    const user = await getUserOr404(username);
    if (!user.daycare?.pokemon) throw new HttpError(404, 'No hay ningún pokemon en la guardería');
    if (user.pokemons.length >= MAX_TEAM && user.savedPokemons.length >= MAX_PC) throw new HttpError(409, 'Tienes el equipo y el PC llenos');
    await assertNoActiveBattle(username);
    const view = await daycareView(username, now);
    if ((user.money || 0) < view.cost) throw new HttpError(409, `Necesitas ${view.cost} monedas para recogerlo`);
    const pokemonId = user.daycare.pokemon;
    const events = [];
    if (view.xp > 0) await gainXp(pokemonId, view.xp, events);
    user.money -= view.cost;
    if (user.pokemons.length < MAX_TEAM) user.pokemons.push(pokemonId);
    else user.savedPokemons.push(pokemonId);
    user.daycare = null;
    user.markModified('daycare');
    trackMissions(user, happeningsFromEvents(events));
    await user.save();
    return { events, cost: view.cost, pokemon: await Pokemon.findById(pokemonId) };
};

export const collectEgg = async (username, now = new Date()) => {
    const user = await getUserOr404(username);
    const view = await daycareView(username, now);
    if (!view.pokemon) throw new HttpError(404, 'No hay ningún pokemon en la guardería');
    if (!view.eggReady) {
        throw new HttpError(409, (user.eggs || []).length >= MAX_EGGS ? `Como mucho ${MAX_EGGS} huevos a la vez` : 'Todavía no hay ningún huevo');
    }
    const pokemon = await Pokemon.findById(user.daycare.pokemon);
    const name = await eggSpecies(pokemon);
    const template = await pokemonController.fetchPokemon(name);
    const species = await SpeciesTemplate.findOne({ id: Number(template?.id) }).lean();
    user.daycare = { ...user.daycare, eggAt: now };
    user.markModified('daycare');
    if (!canBreed(species)) {
        await user.save();
        throw new HttpError(409, `${pokemon.name} no puede tener huevos`);
    }
    const needed = EGG_STEPS[defaultRarity(species)] || 5;
    user.eggs = [...(user.eggs || []), { species: name, id: Number(template.id), progress: 0, needed, since: now }];
    user.markModified('eggs');
    await user.save();
    return daycareView(username, now);
};

/**
 * Tras ganar un combate, los huevos avanzan; los que llegan eclosionan (nivel 5, más probabilidad
 * de shiny) en el equipo o el PC. Añade eventos 'hatch'.
 */
export const advanceEggs = async (user, events) => {
    if (!user.eggs?.length) return;
    const keep = [];
    for (const egg of user.eggs) {
        const progress = egg.progress + 1;
        if (progress < egg.needed || (user.pokemons.length >= MAX_TEAM && user.savedPokemons.length >= MAX_PC)) {
            keep.push({ ...egg, progress: Math.min(progress, egg.needed) });
            continue;
        }
        const baby = await pokemonController.getNewPokemon(egg.species, {
            level: 5, save: true, canBeShiny: true, shinyChance: Math.min(1, getSettings().shinyChance * 2),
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
        events.push({ type: 'hatch', pokemon: baby.name, shiny: Boolean(baby.shiny) });
    }
    user.eggs = keep;
    user.markModified?.('eggs');
};

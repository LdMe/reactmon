/**
 * Sobres: recompensa sorpresa de las misiones y de los combates importantes.
 *
 * Un tipo de sobre (colección `packtypes`, se crean y editan en el panel) lleva:
 *   - dinero entre `money.min` y `money.max`;
 *   - de `draws.min` a `draws.max` premios sorteados de `prizes` [{ item, min, max, weight }];
 *   - con `pokemon.chance` %, además un pokemon: de la zona del jugador, de una zona, de unos tipos,
 *     de una lista o cualquiera (nunca legendarios ni míticos), con más probabilidad de shiny;
 *   - con `appearance.chance` %, un aspecto de entrenador de la tienda de estilo (de la rareza del sobre;
 *     si ya lo tiene, se cambia por la mitad de su precio).
 * Los sobres que tiene cada jugador están en user.packs ({ clave: cantidad }). Al abrir uno, el servidor
 * sortea y entrega el contenido; la pantalla solo lo enseña (rasgar el sobre y destapar las cartas).
 * De dónde salen (misiones, gimnasios, Torre...) se configura en Ajustes > packSources.
 */
import mongoose, { Schema } from 'mongoose';
import HttpError from './utils/httpError.js';
import Pokemon from './models/pokemon.js';
import PokemonTemplate from './models/templates/pokemon.js';
import SpeciesTemplate from './models/templates/species.js';
import Zone, { zoneGenerations } from './models/templates/zone.js';
import { allItems, addItems, countOf, MAX_ITEM_STACK, ITEM_ICONS, isEliteMachine } from './items.js';
import { getSettings } from './settings.js';
import { MAX_POKEMON, generationOf } from './config/pokemon.js';
import { spawnTable, pickSpawn } from './spawns.js';
import pokemonController from './controllers/pokemon/pokemonController.js';
import { MAX_TEAM, storageFull } from './storage.js';
import { APPEARANCES } from '../content/appearances.js';
import { appearancePrice } from './style.js';
import { userRegion, regionOfZone, championRegions, regionBadges } from './regions.js';
import { addMoney } from './economy.js';

export const PACK_TIERS = ['common', 'rare', 'epic'];
/** Rarezas de los aspectos que pueden salir en cada tipo de sobre. */
const PACK_APPEARANCE_RARITIES = { common: ['common'], rare: ['common', 'rare'], epic: ['rare', 'epic'] };
export const POKEMON_SOURCES = ['zone', 'fixed-zone', 'types', 'list', 'any'];
const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];

const packSchema = new Schema({
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    tier: { type: String, enum: PACK_TIERS, default: 'common' },
    color: { type: String, default: '#2a75bb' },
    icon: { type: String, default: 'poke-ball' },
    money: { min: { type: Number, default: 0 }, max: { type: Number, default: 0 } },
    draws: { min: { type: Number, default: 1 }, max: { type: Number, default: 2 } },
    prizes: { type: [{ _id: false, item: String, min: Number, max: Number, weight: Number }], default: [] },
    pokemon: {
        chance: { type: Number, default: 0 },
        source: { type: String, enum: POKEMON_SOURCES, default: 'zone' },
        zone: { type: String, default: '' },
        types: { type: [String], default: [] },
        species: { type: [String], default: [] },
        levelOffset: { type: Number, default: 3 },
        shinyMultiplier: { type: Number, default: 2 },
    },
    appearance: { chance: { type: Number, default: 0 } },
    order: { type: Number, default: 0 },
}, { timestamps: true });

export const PackType = mongoose.model('PackType', packSchema);

const prize = (item, min, max, weight) => ({ item, min, max, weight });

/**
 * Da un pokemon nuevo a un jugador (al equipo o, si está lleno, al PC). No guarda el usuario.
 * Devuelve { name, id, level, shiny, where } o null si no hay sitio o no se ha podido crear.
 */
export const giveNewPokemon = async (user, species, level, { shinyChance = 0 } = {}) => {
    if (storageFull(user)) return null;
    const pokemon = await pokemonController.getNewPokemon(species, { level, save: true, canBeShiny: shinyChance > 0, shinyChance, adjustForm: true });
    if (!pokemon?._id) return null;
    await Pokemon.updateOne({ _id: pokemon._id }, { $set: { owner: user._id, xp: 0 }, $unset: { origin: 1 } });
    const where = user.pokemons.length < MAX_TEAM ? 'team' : 'pc';
    if (where === 'team') user.pokemons.push(pokemon._id); else user.savedPokemons.push(pokemon._id);
    user.capturedPokemons = [...new Set([...(user.capturedPokemons || []), Number(pokemon.id)])];
    user.seenPokemons = [...new Set([...(user.seenPokemons || []), Number(pokemon.id)])];
    return { name: pokemon.name, id: Number(pokemon.id), level: pokemon.level, shiny: Boolean(pokemon.shiny), where };
};
/** Sobres que trae el juego (se crean la primera vez; luego se editan en el panel). */
export const DEFAULT_PACKS = [
    {
        key: 'basico', name: 'Sobre básico', tier: 'common', color: '#2a75bb', icon: 'poke-ball', order: 1,
        description: 'Balls, pociones y algo de dinero. A veces, un pokemon de tu zona.',
        money: { min: 150, max: 300 }, draws: { min: 1, max: 2 },
        prizes: [prize('poke-ball', 2, 4, 10), prize('potion', 1, 3, 10), prize('super-potion', 1, 1, 5), prize('great-ball', 1, 2, 4), prize('antidote', 1, 2, 3), prize('paralyze-heal', 1, 2, 3), prize('full-heal', 1, 1, 2)],
        pokemon: { chance: 4, source: 'zone', levelOffset: 3, shinyMultiplier: 2 },
    },
    {
        key: 'plata', name: 'Sobre de plata', tier: 'rare', color: '#64748b', icon: 'great-ball', order: 2,
        description: 'Mejores balls y curas, Elixires y alguna piedra. Más pokemon que el básico.',
        money: { min: 400, max: 700 }, draws: { min: 2, max: 3 },
        prizes: [prize('great-ball', 2, 4, 10), prize('ultra-ball', 1, 2, 6), prize('super-potion', 2, 3, 8), prize('hyper-potion', 1, 2, 5), prize('revive', 1, 2, 5), prize('elixir', 1, 2, 4), prize('full-heal', 1, 2, 5),
            prize('fire-stone', 1, 1, 1), prize('water-stone', 1, 1, 1), prize('thunder-stone', 1, 1, 1), prize('leaf-stone', 1, 1, 1), prize('moon-stone', 1, 1, 1),
            prize('heart-scale', 1, 1, 2), prize('oran-berry', 2, 3, 4), prize('sitrus-berry', 1, 1, 2), prize('tm-dig', 1, 1, 1), prize('tm-brick-break', 1, 1, 1), prize('tm-aerial-ace', 1, 1, 1), prize('tm-water-pulse', 1, 1, 1), prize('tm-bullet-seed', 1, 1, 1)],
        pokemon: { chance: 10, source: 'zone', levelOffset: 2, shinyMultiplier: 3 },
        appearance: { chance: 5 },
    },
    {
        key: 'oro', name: 'Sobre dorado', tier: 'epic', color: '#d4a106', icon: 'ultra-ball', order: 3,
        description: 'Lo mejor: Ultra Balls, Elixires máximos, piedras y objetos de intercambio. Pokemon de cualquier sitio.',
        money: { min: 1000, max: 1800 }, draws: { min: 3, max: 3 },
        prizes: [prize('ultra-ball', 2, 5, 10), prize('hyper-potion', 2, 3, 8), prize('revive', 2, 3, 6), prize('max-elixir', 1, 2, 5),
            prize('fire-stone', 1, 1, 2), prize('water-stone', 1, 1, 2), prize('thunder-stone', 1, 1, 2), prize('leaf-stone', 1, 1, 2), prize('moon-stone', 1, 1, 2), prize('sun-stone', 1, 1, 2),
            prize('link-cable', 1, 1, 2), prize('soothe-bell', 1, 1, 2), prize('kings-rock', 1, 1, 1), prize('metal-coat', 1, 1, 1), prize('dragon-scale', 1, 1, 1), prize('up-grade', 1, 1, 1),
            prize('heart-scale', 1, 2, 3), prize('sitrus-berry', 1, 2, 4), prize('leftovers', 1, 1, 1), prize('choice-scarf', 1, 1, 1), prize('life-orb', 1, 1, 1), prize('tm-thunderbolt', 1, 1, 1), prize('tm-ice-beam', 1, 1, 1), prize('tm-flamethrower', 1, 1, 1), prize('tm-psychic', 1, 1, 1),
            prize('tm-earthquake', 1, 1, 1), prize('tm-shadow-ball', 1, 1, 1), prize('tm-sludge-bomb', 1, 1, 1)],
        pokemon: { chance: 25, source: 'any', levelOffset: 1, shinyMultiplier: 4 },
        appearance: { chance: 15 },
    },
    {
        key: 'planta', name: 'Sobre Planta', tier: 'rare', color: '#16a34a', icon: 'leaf-stone', order: 10,
        description: 'Para los entrenadores de tipo planta: Piedra hoja, antídotos y pokemon planta.',
        money: { min: 250, max: 450 }, draws: { min: 2, max: 2 },
        prizes: [prize('leaf-stone', 1, 1, 3), prize('antidote', 1, 3, 8), prize('awakening', 1, 2, 6), prize('super-potion', 1, 2, 6), prize('great-ball', 1, 3, 6)],
        pokemon: { chance: 15, source: 'types', types: ['grass'], levelOffset: 2, shinyMultiplier: 3 },
    },
    {
        key: 'electrico', name: 'Sobre Eléctrico', tier: 'rare', color: '#eab308', icon: 'thunder-stone', order: 11,
        description: 'Piedra trueno, antiparalizadores y pokemon eléctricos.',
        money: { min: 250, max: 450 }, draws: { min: 2, max: 2 },
        prizes: [prize('thunder-stone', 1, 1, 3), prize('paralyze-heal', 1, 3, 8), prize('super-potion', 1, 2, 6), prize('great-ball', 1, 3, 6), prize('elixir', 1, 1, 3)],
        pokemon: { chance: 15, source: 'types', types: ['electric'], levelOffset: 2, shinyMultiplier: 3 },
    },
    {
        key: 'fuego', name: 'Sobre Fuego', tier: 'rare', color: '#ea580c', icon: 'fire-stone', order: 12,
        description: 'Piedra fuego, antiquemar, antihielo y pokemon de fuego.',
        money: { min: 250, max: 450 }, draws: { min: 2, max: 2 },
        prizes: [prize('fire-stone', 1, 1, 3), prize('burn-heal', 1, 3, 8), prize('ice-heal', 1, 2, 5), prize('super-potion', 1, 2, 6), prize('great-ball', 1, 3, 6)],
        pokemon: { chance: 15, source: 'types', types: ['fire'], levelOffset: 2, shinyMultiplier: 3 },
    },
    {
        key: 'agua', name: 'Sobre Agua', tier: 'rare', color: '#0284c7', icon: 'water-stone', order: 13,
        description: 'Piedra agua, curas y pokemon de agua.',
        money: { min: 250, max: 450 }, draws: { min: 2, max: 2 },
        prizes: [prize('water-stone', 1, 1, 3), prize('full-heal', 1, 2, 6), prize('super-potion', 1, 2, 6), prize('great-ball', 1, 3, 6), prize('deep-sea-scale', 1, 1, 1), prize('deep-sea-tooth', 1, 1, 1)],
        pokemon: { chance: 15, source: 'types', types: ['water'], levelOffset: 2, shinyMultiplier: 3 },
    },
];

/**
 * De dónde salen los sobres (Ajustes > packSources):
 *   missions: [{ from, pack }] — sobre según cuántas misiones se han completado hoy;
 *   typedMissions: true — las misiones de un tipo dan el sobre de ese tipo si existe (uno con solo ese tipo);
 *   gym, league: al ganar (gymRematch: la revancha de un gimnasio cuya medalla ya tienes); tower: cada `every` de racha; pvp: primera victoria del día en el estadio;
 *   pokedex: al cobrar un premio de la Pokédex. '' = no da sobre.
 */
export const DEFAULT_PACK_SOURCES = Object.freeze({
    missions: [{ from: 0, pack: 'basico' }, { from: 6, pack: 'plata' }, { from: 18, pack: 'oro' }],
    typedMissions: true,
    gym: 'oro',
    // Revancha de un gimnasio que ya tienes (se puede repetir: con el dorado, las MT de élite salían a montones)
    gymRematch: 'plata',
    league: 'oro',
    tower: { every: 5, pack: 'plata' },
    pvp: 'plata',
    pokedex: 'oro',
});

/** Medallas de la región en la que está para que los sobres den MT de élite (o haber ganado alguna Liga). */
export const ELITE_TM_BADGES = 5;
export const eliteReady = (user) => championRegions(user).length > 0 || regionBadges(user, userRegion(user)) >= ELITE_TM_BADGES;

export const packSources = () => {
    const saved = getSettings().packSources || {};
    return { ...DEFAULT_PACK_SOURCES, ...saved, tower: { ...DEFAULT_PACK_SOURCES.tower, ...(saved.tower || {}) } };
};

/** Copia en memoria de los tipos de sobre (para las misiones, que se generan sin esperar a la base de datos). */
let packCache = [];
export const getPackCache = () => packCache;

/** Tipos de sobre (crea los de serie si no hay ninguno). */
/**
 * Devuelve los sobres por defecto (básico, plata, oro) a su contenido de DEFAULT_PACKS (npm run seed --
 * --update-packs). Los creados en el panel no se tocan. Con dryRun no guarda. Devuelve lo que cambia.
 */
export const updateDefaultPacks = async ({ dryRun = false } = {}) => {
    const actions = [];
    for (const pack of DEFAULT_PACKS) {
        const current = await PackType.exists({ key: pack.key });
        actions.push(current ? `Sobre devuelto a sus valores por defecto: ${pack.name} (${pack.prizes.length} premios posibles)` : `Sobre creado: ${pack.name}`);
        if (!dryRun) await PackType.updateOne({ key: pack.key }, { $set: pack }, { upsert: true });
    }
    if (!dryRun) packCache = await PackType.find().sort({ order: 1, name: 1 }).lean();
    return actions;
};

export const listPackTypes = async () => {
    if ((await PackType.estimatedDocumentCount()) === 0) {
        await PackType.insertMany(DEFAULT_PACKS).catch(() => {}); // otro proceso puede haberlos creado a la vez
    }
    packCache = await PackType.find().sort({ order: 1, name: 1 }).lean();
    return packCache;
};

/** Datos de un sobre para enseñarlo (de la copia en memoria). */
export const packSummary = (key) => {
    const p = packCache.find((x) => x.key === key);
    return p ? { key, name: p.name, tier: p.tier, color: p.color, icon: p.icon } : { key, name: key, tier: 'common', color: '#2a75bb', icon: 'poke-ball' };
};
export const findPackType = async (key) => {
    await listPackTypes();
    return PackType.findOne({ key: String(key || '') }).lean();
};

/** Sobre para una misión: el de su tipo si lo hay (y está activado); si no, según las completadas hoy. */
export const packForMission = (mission, completed, types = []) => {
    const sources = packSources();
    if (sources.typedMissions && mission.type) {
        const themed = types.find((p) => p.pokemon?.source === 'types' && p.pokemon.types?.length === 1 && p.pokemon.types[0] === mission.type);
        if (themed) return themed.key;
    }
    const steps = [...(sources.missions || [])].sort((a, b) => a.from - b.from);
    return steps.filter((s) => completed >= s.from).at(-1)?.pack || steps[0]?.pack || null;
};

/** Da sobres a un usuario (sin guardar). */
export const givePack = (user, key, count = 1) => {
    if (!key) return;
    const packs = { ...(user.packs || {}) };
    packs[key] = (packs[key] || 0) + count;
    user.packs = packs;
    user.markModified?.('packs');
};

const rand = (random, min, max) => min + Math.floor(random() * (max - min + 1));
const weighted = (list, random) => {
    const total = list.reduce((sum, e) => sum + (e.weight || 0), 0);
    if (total <= 0) return null;
    let roll = random() * total;
    for (const entry of list) {
        roll -= entry.weight || 0;
        if (roll < 0) return entry;
    }
    return list.at(-1);
};

/** Rareza de un premio para la pantalla (brillo de la carta): según el precio del objeto. */
const itemRarity = (item) => (item.price >= 2000 ? 'epic' : item.price >= 700 ? 'rare' : 'common');

/** Especies que no son legendarias ni míticas (ids), hasta MAX_POKEMON. */
const commonSpeciesIds = async () => {
    const special = await SpeciesTemplate.find({ $or: [{ is_legendary: true }, { is_mythical: true }] }, { id: 1 }).lean();
    const banned = new Set(special.map((s) => Number(s.id)));
    return (await PokemonTemplate.find({}, { id: 1, name: 1, types: 1 }).lean())
        .map((t) => ({ id: Number(t.id), name: t.name, types: (t.types || []).map((x) => x?.name ?? x) }))
        .filter((t) => t.id >= 1 && t.id <= MAX_POKEMON && !banned.has(t.id));
};

/** Elige la especie del pokemon del sobre según su origen (o null si no hay ninguna). */
export const pickPackSpecies = async (pack, user, random = Math.random) => {
    const { source, zone, types = [], species = [] } = pack.pokemon || {};
    if (source === 'zone' || source === 'fixed-zone') {
        const zoneName = source === 'zone' ? user.zone : zone;
        // Un sobre es un premio o una compra: puede traer un inicial (aunque no salgan salvajes)
        const table = (await spawnTable(zoneName, { includeStarters: true })).filter((e) => e.rarity !== 'legendary');
        return pickSpawn(table, { random })?.name || null;
    }
    if (source === 'list') {
        const names = species.filter(Boolean);
        return names.length ? names[Math.floor(random() * names.length)] : null;
    }
    // Solo de las generaciones de las zonas de la región del jugador (en Auria, nada de la 2ª ni la 3ª)
    const region = userRegion(user);
    const zones = (await Zone.find({}, { generations: 1, region: 1 }).lean()).filter((z) => regionOfZone(z) === region);
    const generations = new Set(zones.flatMap((z) => zoneGenerations(z)));
    const candidates = (await commonSpeciesIds())
        .filter((t) => generations.size === 0 || generations.has(generationOf(t.id)))
        .filter((t) => source !== 'types' || t.types.some((x) => types.includes(x)));
    return candidates.length ? candidates[Math.floor(random() * candidates.length)].name : null;
};

/** Nivel del pokemon del sobre: cerca del mejor del equipo, sin pasar del nivel máximo del entrenador. */
const packLevel = async (user, offset, random) => {
    const team = await Pokemon.find({ _id: { $in: user.pokemons } }, { level: 1 }).lean();
    const best = Math.max(5, ...team.map((p) => p.level || 1));
    const cap = Math.min(100, user.maxLevel || 100);
    return Math.max(2, Math.min(cap, best - (offset || 0) - Math.floor(random() * 3)));
};

/**
 * Sortea el contenido de un sobre. `apply`: entregarlo al usuario (si no, solo es una simulación para el panel).
 * Devuelve [{ kind: 'money', amount } | { kind: 'item', key, name, qty, icon, rarity } | { kind: 'pokemon', ... }].
 */
export const rollPack = async (pack, user, { random = Math.random, apply = true } = {}) => {
    const items = allItems();
    const contents = [];
    const money = rand(random, pack.money?.min || 0, Math.max(pack.money?.min || 0, pack.money?.max || 0));
    if (money > 0) contents.push({ kind: 'money', amount: money, rarity: 'common' });

    // Premios: se sortean de la tabla (si sale dos veces el mismo objeto, se juntan). Las MT de élite, solo ya
    // avanzada la región (si no, salían en el primer gimnasio: el sobre dorado lo da cualquier gimnasio)
    const elite = !user || eliteReady(user);
    const valid = (pack.prizes || []).filter((p) => items[p.item] && p.weight > 0 && (elite || !isEliteMachine(p.item)));
    const draws = valid.length ? rand(random, pack.draws?.min || 0, Math.max(pack.draws?.min || 0, pack.draws?.max || 0)) : 0;
    for (let i = 0; i < draws; i++) {
        const p = weighted(valid, random);
        if (!p) break;
        const qty = rand(random, Math.max(1, p.min || 1), Math.max(p.min || 1, p.max || 1));
        const same = contents.find((c) => c.kind === 'item' && c.key === p.item);
        if (same) same.qty += qty;
        else contents.push({ kind: 'item', key: p.item, name: items[p.item].name, qty, icon: items[p.item].icon || p.item, itemKind: items[p.item].kind, rarity: itemRarity(items[p.item]) });
    }

    // Pokemon (a veces)
    if (pack.pokemon?.chance > 0 && random() * 100 < pack.pokemon.chance) {
        const name = await pickPackSpecies(pack, user, random);
        if (name) contents.push({ kind: 'pokemon', name, rarity: 'epic', pending: true });
    }

    // Aspecto de entrenador (a veces): de las rarezas que tocan por el sobre
    if (pack.appearance?.chance > 0 && random() * 100 < pack.appearance.chance) {
        const pool = Object.entries(APPEARANCES).filter(([, a]) => PACK_APPEARANCE_RARITIES[pack.tier || 'common'].includes(a.rarity));
        const [key, a] = pool.length ? pool[Math.floor(random() * pool.length)] : [];
        if (key) contents.push({ kind: 'appearance', key, name: a.name, rarity: a.rarity === 'common' ? 'rare' : 'epic' });
    }

    if (!apply) return contents;

    addMoney(user, money, 'packs');
    for (const c of contents.filter((x) => x.kind === 'item')) {
        // Lo que no cabe en la mochila (máximo 99) se pierde: se avisa en la carta
        const room = Math.max(0, MAX_ITEM_STACK - countOf(user, c.key));
        if (room > 0) addItems(user, c.key, Math.min(room, c.qty));
        if (room < c.qty) c.lost = c.qty - room;
    }
    for (const c of contents.filter((x) => x.kind === 'appearance')) {
        if ((user.wardrobe || []).includes(c.key)) {
            // Ya lo tiene: la mitad de lo que cuesta en la tienda
            c.converted = Math.round((appearancePrice(c.key) ?? getSettings().style.prices[APPEARANCES[c.key].rarity] ?? 0) / 2);
            addMoney(user, c.converted, 'packs');
        } else {
            user.wardrobe = [...(user.wardrobe || []), c.key];
        }
    }
    for (const c of contents.filter((x) => x.kind === 'pokemon')) {
        delete c.pending;
        const full = storageFull(user);
        if (full) {
            // Sin sitio: se cambia por dinero
            c.converted = 800;
            addMoney(user, c.converted, 'packs');
            continue;
        }
        const level = await packLevel(user, pack.pokemon.levelOffset, random);
        const shinyChance = Math.min(1, getSettings().shinyChance * (pack.pokemon.shinyMultiplier || 1));
        const pokemon = await pokemonController.getNewPokemon(c.name, { level, save: true, canBeShiny: true, shinyChance, adjustForm: true });
        if (!pokemon?._id) {
            c.converted = 800;
            addMoney(user, c.converted, 'packs');
            continue;
        }
        await Pokemon.updateOne({ _id: pokemon._id }, { $set: { owner: user._id, xp: 0 }, $unset: { origin: 1 } });
        const where = user.pokemons.length < MAX_TEAM ? 'team' : 'pc';
        if (where === 'team') user.pokemons.push(pokemon._id); else user.savedPokemons.push(pokemon._id);
        user.capturedPokemons = [...new Set([...(user.capturedPokemons || []), Number(pokemon.id)])];
        user.seenPokemons = [...new Set([...(user.seenPokemons || []), Number(pokemon.id)])];
        Object.assign(c, { name: pokemon.name, id: Number(pokemon.id), level: pokemon.level, shiny: Boolean(pokemon.shiny), sprite: pokemon.sprites?.[pokemon.shiny ? 'front_shiny' : 'front_default'] || null, where });
    }
    return contents;
};

const packView = (p, count = 0) => ({
    key: p.key, name: p.name, description: p.description, tier: p.tier, color: p.color, icon: p.icon, count,
    hasPokemon: (p.pokemon?.chance || 0) > 0,
});

/** Sobres del jugador con sus datos (para la mochila). */
export const userPacks = async (user) => {
    const types = await listPackTypes();
    const owned = user.packs || {};
    return types.filter((p) => owned[p.key] > 0).map((p) => packView(p, owned[p.key]));
};

/** Abre un sobre del jugador: lo gasta, sortea y entrega. */
export const openPack = async (user, key, random) => {
    const owned = user.packs?.[key] || 0;
    if (owned <= 0) throw new HttpError(409, 'No tienes ese sobre');
    const pack = await findPackType(key);
    if (!pack) throw new HttpError(404, 'Ese sobre ya no existe');
    if (!user.pokemons?.length && !user.savedPokemons?.length) throw new HttpError(409, 'Necesitas un pokemon para abrir sobres');
    const contents = await rollPack(pack, user, { random });
    const packs = { ...user.packs, [key]: owned - 1 };
    if (packs[key] <= 0) delete packs[key];
    // Mongoose no guarda un objeto vacío (se quedaría el anterior): sin sobres, null
    user.packs = Object.keys(packs).length ? packs : null;
    user.markModified('packs');
    await user.save();
    return { pack: packView(pack), contents, packs: await userPacks(user), money: user.money };
};

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

const text = (value, name, max, required = true) => {
    const v = typeof value === 'string' ? value.trim() : '';
    if (required && !v) throw new HttpError(400, `${name}: no puede estar vacío`);
    if (v.length > max) throw new HttpError(400, `${name}: como mucho ${max} caracteres`);
    return v;
};
const int = (value, name, min, max) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${name}: tiene que ser un número entero entre ${min} y ${max}`);
    return n;
};
const num = (value, name, min, max) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `${name}: tiene que ser un número entre ${min} y ${max}`);
    return n;
};
const range = (value, name, min, max) => {
    const r = { min: int(value?.min ?? min, `${name} (mínimo)`, min, max), max: int(value?.max ?? value?.min ?? min, `${name} (máximo)`, min, max) };
    if (r.min > r.max) throw new HttpError(400, `${name}: el mínimo es mayor que el máximo`);
    return r;
};

/** Valida un tipo de sobre del panel. */
export const normalizePack = async (body = {}) => {
    const items = allItems();
    const prizes = (Array.isArray(body.prizes) ? body.prizes : []).map((p, i) => {
        if (!items[p?.item]) throw new HttpError(400, `Premio ${i + 1}: ese objeto no existe`);
        const r = range(p, `Premio ${i + 1}`, 1, 99);
        return { item: p.item, ...r, weight: num(p.weight ?? 1, `Premio ${i + 1}: peso`, 0, 1000) };
    });
    if (prizes.length > 40) throw new HttpError(400, 'Como mucho 40 premios distintos');
    const pk = body.pokemon || {};
    const source = POKEMON_SOURCES.includes(pk.source) ? pk.source : 'zone';
    const pokemon = {
        chance: num(pk.chance ?? 0, 'Probabilidad de pokemon', 0, 100),
        source,
        zone: source === 'fixed-zone' ? text(pk.zone, 'Zona del pokemon', 60) : '',
        types: source === 'types' ? (pk.types || []).filter((t) => TYPES.includes(t)) : [],
        species: source === 'list' ? [...new Set((pk.species || []).map(String))].slice(0, 100) : [],
        levelOffset: int(pk.levelOffset ?? 3, 'Niveles por debajo', 0, 50),
        shinyMultiplier: num(pk.shinyMultiplier ?? 1, 'Multiplicador de shiny', 1, 100),
    };
    if (pokemon.chance > 0) {
        if (source === 'fixed-zone' && !(await Zone.exists({ name: pokemon.zone }))) throw new HttpError(400, 'Esa zona no existe');
        if (source === 'types' && pokemon.types.length === 0) throw new HttpError(400, 'Elige al menos un tipo para el pokemon');
        if (source === 'list') {
            if (pokemon.species.length === 0) throw new HttpError(400, 'Elige al menos una especie para el pokemon');
            const found = await PokemonTemplate.find({ name: { $in: pokemon.species } }, { name: 1 }).lean();
            const missing = pokemon.species.filter((n) => !found.some((f) => f.name === n));
            if (missing.length) throw new HttpError(400, `Especies que no existen: ${missing.join(', ')}`);
        }
    }
    const icon = String(body.icon || 'poke-ball');
    if (!ITEM_ICONS.includes(icon) && !items[icon]) throw new HttpError(400, 'Icono no válido');
    const color = String(body.color || '#2a75bb');
    if (!/^#[0-9a-f]{6}$/i.test(color)) throw new HttpError(400, 'Color no válido');
    const draws = range(body.draws, 'Premios por sobre', 0, 10);
    if (draws.max > 0 && prizes.length === 0) throw new HttpError(400, 'Añade algún premio o pon 0 premios por sobre');
    return {
        name: text(body.name, 'Nombre', 40),
        description: text(body.description, 'Descripción', 200, false),
        tier: PACK_TIERS.includes(body.tier) ? body.tier : 'common',
        color, icon,
        money: range(body.money, 'Dinero', 0, 1000000),
        draws, prizes, pokemon,
        appearance: { chance: num(body.appearance?.chance ?? 0, 'Probabilidad de aspecto', 0, 100) },
        order: int(body.order ?? 0, 'Orden', 0, 999),
    };
};

export const packKey = async (name) => {
    const slug = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'sobre';
    let key = slug;
    for (let i = 2; await PackType.exists({ key }); i++) key = `${slug}-${i}`;
    return key;
};

/** Valida las fuentes de sobres del panel. */
export const normalizePackSources = async (body = {}) => {
    const keys = new Set((await listPackTypes()).map((p) => p.key));
    const pack = (value, name) => {
        if (!value) return '';
        if (!keys.has(value)) throw new HttpError(400, `${name}: ese sobre no existe`);
        return value;
    };
    const current = packSources();
    const missions = (Array.isArray(body.missions) ? body.missions : current.missions).map((s, i) => ({
        from: int(s.from, `Misiones (tramo ${i + 1})`, 0, 200), pack: pack(s.pack, `Misiones (tramo ${i + 1})`),
    })).sort((a, b) => a.from - b.from);
    if (!missions.length || missions[0].from !== 0) throw new HttpError(400, 'El primer tramo de las misiones tiene que empezar en 0');
    return {
        missions,
        typedMissions: body.typedMissions ?? current.typedMissions,
        gym: pack(body.gym ?? current.gym, 'Gimnasio'),
        gymRematch: pack(body.gymRematch ?? current.gymRematch, 'Revancha de gimnasio'),
        league: pack(body.league ?? current.league, 'Liga'),
        tower: { every: int(body.tower?.every ?? current.tower.every, 'Torre: cada cuántos', 1, 100), pack: pack(body.tower?.pack ?? current.tower.pack, 'Torre') },
        pvp: pack(body.pvp ?? current.pvp, 'Estadio'),
        pokedex: pack(body.pokedex ?? current.pokedex, 'Pokédex'),
    };
};

/** Probabilidad de cada premio en una tirada y lo que se espera por sobre (para el panel). */
export const packOdds = (pack) => {
    const valid = (pack.prizes || []).filter((p) => p.weight > 0);
    const total = valid.reduce((sum, p) => sum + p.weight, 0) || 1;
    return valid.map((p) => ({ item: p.item, chance: p.weight / total }));
};

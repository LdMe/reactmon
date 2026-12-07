/**
 * Mercado de pokemon (como los animales de Planet Zoo):
 *
 * - Precios sobre el valor de mercado (valor × `valueScale`, ver valuation.js), no sobre lo que paga el
 *   sistema por comprarlos.
 * - Ofertas del sistema: cada `systemPeriodHours` aparecen `systemOffers` pokemon nuevos, los mismos para
 *   todos, que duran `systemDurationHours`. Especies de cualquier zona (no legendarias), con algo más de
 *   calidad de lo normal, a su valor de mercado × `systemMarkup`. Se generan al abrir el mercado (sin tareas
 *   programadas); un índice único por hueco evita duplicados si dos jugadores entran a la vez.
 * - Ventas de jugadores: cualquiera con `minBadges` medallas pone un pokemon de su PC a la venta por el
 *   precio que quiera, entre `minPriceRate` y `maxPriceRate` veces su valoración. Como mucho `maxListings`
 *   a la vez, durante `listingDays` días; luego caduca y vuelve a estar disponible. Mientras está a la
 *   venta sigue en su PC (ocupa sitio), pero no se puede usar, mover, soltar, vender ni intercambiar
 *   (`Pokemon.listed`). Al venderse, el vendedor cobra el precio menos `commission`.
 * - Nadie puede comprar un pokemon por encima de su nivel máximo (no sirve para saltarse la progresión).
 *
 * Ajustes en settings.market.
 */
import { BOND_START } from './config/bond.js';
import mongoose, { Schema } from 'mongoose';
import Pokemon from './models/pokemon.js';
import User from './models/user.js';
import Zone from './models/templates/zone.js';
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import { getUserOr404, sameId } from './controllers/guards.js';
import { assertNoActiveBattle } from './battle/service.js';
import { Trade } from './trades.js';
import { spawnTable, rarityAt, TIMES } from './spawns.js';
import pokemonController from './controllers/pokemon/pokemonController.js';
import { marketValue, withListInfo } from './valuation.js';
import { allItems, addItems } from './items.js';
import { recordMoney } from './economy.js';
import { MAX_TEAM, storageFull } from './storage.js';
import SpeciesTemplate from './models/templates/species.js';
import { userRegion, regionOfZone, DEFAULT_REGION } from './regions.js';

const listingSchema = new Schema({
    // null = oferta del sistema
    seller: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    pokemon: { type: Schema.Types.ObjectId, ref: 'Pokemon', required: true },
    price: { type: Number, required: true },
    // Valoración al ponerlo a la venta (para el historial)
    value: Number,
    status: { type: String, enum: ['open', 'sold', 'cancelled', 'expired'], default: 'open', index: true },
    expiresAt: { type: Date, required: true, index: true },
    buyer: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    soldAt: Date,
    // Lo que cobra el vendedor (precio menos comisión)
    earned: Number,
    // Venta de un jugador que el vendedor aún no ha visto (aviso en el mapa)
    sellerNotified: { type: Boolean, default: undefined },
    // Ofertas del sistema: "región-periodo-hueco", único
    systemSlot: { type: String, default: undefined },
    // Región de las ofertas del sistema (cada región tiene las suyas, con sus especies)
    region: { type: String, default: undefined },
    // Para el historial aunque el pokemon cambie o desaparezca
    summary: { name: String, level: Number, shiny: Boolean, grade: String },
}, { timestamps: true });
listingSchema.index({ systemSlot: 1 }, { unique: true, sparse: true });

export const Listing = mongoose.model('MarketListing', listingSchema);

export const marketSettings = () => getSettings().market;

const HOUR = 3600e3;
let random = Math.random;
/** Para los tests. */
export const setMarketRandom = (fn) => { random = fn || Math.random; };
/** Para los tests: cómo se crea el pokemon de una oferta del sistema. */
let generate = (name, options) => pokemonController.getNewPokemon(name, options);
export const setMarketGenerator = (fn) => { generate = fn || ((name, options) => pokemonController.getNewPokemon(name, options)); };

// ---------------------------------------------------------------------------
// Caducidad y ofertas del sistema
// ---------------------------------------------------------------------------

/** Cierra las ofertas caducadas: las de jugadores vuelven a estar libres; las del sistema se borran. */
const expireOld = async (now = new Date()) => {
    const old = await Listing.find({ status: 'open', expiresAt: { $lte: now } }, { pokemon: 1, seller: 1 }).lean();
    if (old.length === 0) return;
    await Listing.updateMany({ _id: { $in: old.map((l) => l._id) }, status: 'open' }, { $set: { status: 'expired' } });
    const fromPlayers = old.filter((l) => l.seller).map((l) => l.pokemon);
    const fromSystem = old.filter((l) => !l.seller).map((l) => l.pokemon);
    if (fromPlayers.length) await Pokemon.updateMany({ _id: { $in: fromPlayers } }, { $set: { listed: false } });
    if (fromSystem.length) await Pokemon.deleteMany({ _id: { $in: fromSystem }, owner: null });
};

/** Especies que pueden salir en el mercado de una región: las de sus zonas, sin legendarios. */
const marketSpecies = async (region) => {
    const zones = (await Zone.find({}).lean()).filter((z) => regionOfZone(z) === region);
    const names = new Set();
    for (const zone of zones) {
        // Los iniciales no salen salvajes, pero sí se pueden comprar
        for (const entry of await spawnTable(zone, { includeStarters: true })) {
            if (entry.rarity !== 'legendary' && TIMES.some((t) => rarityAt(entry, t) !== 'none')) names.add(entry.name);
        }
    }
    return [...names];
};

/** Multiplicadores algo mejores de lo normal: cada stat, la mejor de dos tiradas (0,75–1,25). */
const goodStats = () => Array.from({ length: 6 }, () => ({
    multiplier: Math.round(Math.max(0.75 + random() * 0.5, 0.75 + random() * 0.5) * 1000) / 1000,
}));

/** Crea las ofertas del sistema del periodo actual que falten en una región. */
const ensureSystemOffers = async (region, now = new Date()) => {
    const cfg = marketSettings();
    if (cfg.systemOffers <= 0) return;
    const periodMs = cfg.systemPeriodHours * HOUR;
    const period = Math.floor(now.getTime() / periodMs);
    const slots = Array.from({ length: cfg.systemOffers }, (_, i) => `${region}-${period}-${i}`);
    const existing = new Set((await Listing.find({ systemSlot: { $in: slots } }, { systemSlot: 1 }).lean()).map((l) => l.systemSlot));
    const missing = slots.filter((s) => !existing.has(s));
    if (missing.length === 0) return;
    // El índice único por hueco es lo que evita duplicados: hay que esperar a que exista
    await Listing.init();
    const species = await marketSpecies(region);
    if (species.length === 0) return;
    const expiresAt = new Date(period * periodMs + cfg.systemDurationHours * HOUR);
    for (const slot of missing) {
        const name = species[Math.floor(random() * species.length)];
        const level = cfg.systemMinLevel + Math.floor(random() * (cfg.systemMaxLevel - cfg.systemMinLevel + 1));
        // adjustForm: la forma que toca a su nivel (un Primeape de nivel 7 sale como Mankey; un Mankey
        // de nivel 30, como Primeape), como los salvajes
        const pokemon = await generate(name, {
            level, save: true, stats: goodStats(), canBeShiny: true, shinyChance: Math.min(1, getSettings().shinyChance * 2), adjustForm: true,
        });
        if (!pokemon?._id) continue;
        const speciesDoc = await SpeciesTemplate.findOne({ id: Number(pokemon.id) }, { capture_rate: 1, is_legendary: 1, is_mythical: 1 }).lean();
        const value = marketValue(pokemon, speciesDoc);
        try {
            await Listing.create({
                seller: null, pokemon: pokemon._id, price: Math.round(value * cfg.systemMarkup), value, expiresAt, systemSlot: slot, region,
                summary: { name: pokemon.name, level: pokemon.level, shiny: Boolean(pokemon.shiny), grade: pokemon.grade },
            });
        } catch (error) {
            // Otro jugador ha creado este hueco a la vez: sobra el pokemon
            await Pokemon.deleteOne({ _id: pokemon._id, owner: null });
            if (error?.code !== 11000) throw error;
        }
    }
};

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

/** Ofertas como las ve el cliente: con el pokemon completo (para su ficha) y el vendedor. */
const present = async (listings, user) => {
    const pokemons = await Pokemon.find({ _id: { $in: listings.map((l) => l.pokemon) } });
    const info = await withListInfo(pokemons, { light: true });
    const byId = new Map(info.map((p) => [String(p._id), p]));
    const sellerIds = [...new Set(listings.filter((l) => l.seller).map((l) => String(l.seller)))];
    const sellers = new Map((await User.find({ _id: { $in: sellerIds } }, { username: 1, appearance: 1 }).lean()).map((u) => [String(u._id), u]));
    return listings.map((l) => ({
        _id: l._id,
        price: l.price,
        status: l.status,
        expiresAt: l.expiresAt,
        soldAt: l.soldAt,
        earned: l.earned,
        system: !l.seller,
        seller: l.seller ? sellers.get(String(l.seller))?.username || '?' : null,
        sellerAppearance: l.seller ? sellers.get(String(l.seller))?.appearance || null : null,
        mine: Boolean(user && l.seller && sameId(l.seller, user._id)),
        pokemon: byId.get(String(l.pokemon)) || null,
        summary: l.summary,
    }));
};

/** El mercado: ofertas abiertas (del sistema y de otros jugadores) y lo que necesita el cliente. */
export const marketView = async (username, now = new Date()) => {
    const user = await getUserOr404(username);
    await expireOld(now);
    // Las ofertas del sistema son las de su región; las de otros jugadores, de cualquiera (se pueden comerciar)
    const region = userRegion(user);
    await ensureSystemOffers(region, now);
    const cfg = marketSettings();
    const open = await Listing.find({
        status: 'open', expiresAt: { $gt: now },
        $or: [{ seller: { $ne: null } }, { region }, ...(region === DEFAULT_REGION ? [{ seller: null, region: { $in: [null, undefined] } }] : [])],
    }).sort({ createdAt: -1 }).limit(200).lean();
    const mine = await Listing.find({ seller: user._id }).sort({ updatedAt: -1 }).limit(30).lean();
    return {
        offers: (await present(open.filter((l) => !l.seller || !sameId(l.seller, user._id)), user)).filter((o) => o.pokemon),
        mine: await present(mine, user),
        rules: {
            commission: cfg.commission, minPriceRate: cfg.minPriceRate, maxPriceRate: cfg.maxPriceRate,
            maxListings: cfg.maxListings, listingDays: cfg.listingDays, minBadges: cfg.minBadges,
            canSell: (user.badges || []).length >= cfg.minBadges,
            nextSystemOffers: new Date((Math.floor(now.getTime() / (cfg.systemPeriodHours * HOUR)) + 1) * cfg.systemPeriodHours * HOUR),
        },
        money: user.money,
        maxLevel: user.maxLevel,
    };
};

/** Valoración de un pokemon propio y los límites de precio para venderlo. */
export const quote = async (username, pokemonId) => {
    const user = await getUserOr404(username);
    const pokemon = await Pokemon.findById(pokemonId).catch(() => null);
    if (!pokemon || !sameId(pokemon.owner, user._id)) throw new HttpError(404, 'Pokemon no encontrado');
    const species = await SpeciesTemplate.findOne({ id: Number(pokemon.id) }, { capture_rate: 1, is_legendary: 1, is_mythical: 1 }).lean();
    const value = marketValue(pokemon, species);
    const cfg = marketSettings();
    return { value, min: Math.max(1, Math.ceil(value * cfg.minPriceRate)), max: Math.floor(value * cfg.maxPriceRate), commission: cfg.commission };
};

// ---------------------------------------------------------------------------
// Vender, retirar y comprar
// ---------------------------------------------------------------------------

/** Pone un pokemon del PC a la venta. El objeto equipado vuelve a la mochila. */
export const createListing = async (username, pokemonId, price, now = new Date()) => {
    const user = await getUserOr404(username);
    const cfg = marketSettings();
    if ((user.badges || []).length < cfg.minBadges) {
        throw new HttpError(403, `Para vender en el mercado necesitas ${cfg.minBadges} medalla${cfg.minBadges === 1 ? '' : 's'}`);
    }
    if (!user.savedPokemons.some((p) => sameId(p, pokemonId))) throw new HttpError(409, 'Solo se pueden vender pokemon del PC');
    await assertNoActiveBattle(username);
    const pokemon = await Pokemon.findById(pokemonId);
    if (!pokemon) throw new HttpError(404, 'Pokemon no encontrado');
    if (pokemon.favorite) throw new HttpError(409, 'Es uno de tus favoritos: quítale la marca antes de venderlo');
    if (pokemon.listed) throw new HttpError(409, 'Ya está a la venta');
    if (await Trade.exists({ status: { $in: ['offered', 'answered'] }, $or: [{ fromPokemon: pokemonId }, { toPokemon: pokemonId }] })) {
        throw new HttpError(409, 'Ese pokemon está en un intercambio');
    }
    const open = await Listing.countDocuments({ seller: user._id, status: 'open', expiresAt: { $gt: now } });
    if (open >= cfg.maxListings) throw new HttpError(409, `Como mucho ${cfg.maxListings} pokemon a la venta a la vez`);
    const { value, min, max } = await quote(username, pokemonId);
    const n = Number(price);
    if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `El precio tiene que estar entre ${min} y ${max} monedas`);

    // Marca atómica: si dos peticiones llegan a la vez, solo una lo pone a la venta
    const locked = await Pokemon.findOneAndUpdate({ _id: pokemonId, listed: { $ne: true } }, { $set: { listed: true } }, { new: true });
    if (!locked) throw new HttpError(409, 'Ya está a la venta');
    if (locked.heldItem && allItems()[locked.heldItem]) {
        addItems(user, locked.heldItem, 1);
        await Pokemon.updateOne({ _id: pokemonId }, { $set: { heldItem: null } });
        await user.save();
    }
    await Listing.create({
        seller: user._id, pokemon: pokemonId, price: n, value, expiresAt: new Date(now.getTime() + cfg.listingDays * 24 * HOUR),
        summary: { name: locked.name, level: locked.level, shiny: Boolean(locked.shiny), grade: locked.grade },
    });
    return marketView(username, now);
};

/** Retira una oferta propia: el pokemon vuelve a estar libre. */
export const cancelListing = async (username, listingId) => {
    const user = await getUserOr404(username);
    const listing = await Listing.findOneAndUpdate({ _id: listingId, seller: user._id, status: 'open' }, { $set: { status: 'cancelled' } }).catch(() => null);
    if (!listing) throw new HttpError(404, 'Esa oferta no existe o ya está cerrada');
    await Pokemon.updateOne({ _id: listing.pokemon }, { $set: { listed: false } });
    return marketView(username);
};

/**
 * Compra una oferta. Primero se cobra al comprador (si le llega) y después se reserva la oferta;
 * si otro la ha comprado antes, se le devuelve el dinero.
 */
export const buyListing = async (username, listingId, now = new Date()) => {
    const user = await getUserOr404(username);
    const listing = await Listing.findById(listingId).catch(() => null);
    if (!listing || listing.status !== 'open' || listing.expiresAt <= now) throw new HttpError(409, 'Esa oferta ya no está disponible');
    if (listing.seller && sameId(listing.seller, user._id)) throw new HttpError(409, 'No puedes comprar tu propia oferta');
    if (storageFull(user)) throw new HttpError(409, 'Tienes el equipo y el PC llenos');
    await assertNoActiveBattle(username);
    const pokemon = await Pokemon.findById(listing.pokemon);
    if (!pokemon) throw new HttpError(409, 'Esa oferta ya no está disponible');
    if (pokemon.level > (user.maxLevel || 100)) throw new HttpError(409, `Es de nivel ${pokemon.level} y tu nivel máximo es ${user.maxLevel}`);

    const paid = await User.updateOne({ _id: user._id, money: { $gte: listing.price } }, { $inc: { money: -listing.price } });
    if (paid.modifiedCount === 0) throw new HttpError(409, 'No tienes dinero suficiente');
    const cfg = marketSettings();
    const earned = listing.seller ? Math.floor(listing.price * (1 - cfg.commission)) : 0;
    const claimed = await Listing.findOneAndUpdate(
        { _id: listing._id, status: 'open', expiresAt: { $gt: now } },
        { $set: { status: 'sold', buyer: user._id, soldAt: now, earned, ...(listing.seller ? { sellerNotified: false } : {}) } },
        { new: true },
    );
    if (!claimed) {
        await User.updateOne({ _id: user._id }, { $inc: { money: listing.price } });
        throw new HttpError(409, 'Alguien lo ha comprado antes que tú');
    }
    await recordMoney(user._id, -listing.price, 'market');

    // El pokemon pasa al comprador (al equipo si cabe, si no al PC)
    if (listing.seller) {
        await User.updateOne({ _id: listing.seller }, { $pull: { savedPokemons: pokemon._id, pokemons: pokemon._id }, $inc: { money: earned } });
        await recordMoney(listing.seller, earned, 'market');
    }
    await Pokemon.updateOne({ _id: pokemon._id }, { $set: { owner: user._id, listed: false, favorite: false, xp: pokemon.xp || 0, friendship: BOND_START }, $unset: { origin: 1 } });
    const fresh = await User.findById(user._id);
    const where = fresh.pokemons.length < MAX_TEAM ? 'team' : 'pc';
    if (where === 'team') fresh.pokemons.push(pokemon._id); else fresh.savedPokemons.push(pokemon._id);
    fresh.capturedPokemons = [...new Set([...(fresh.capturedPokemons || []), Number(pokemon.id)])];
    fresh.seenPokemons = [...new Set([...(fresh.seenPokemons || []), Number(pokemon.id)])];
    await fresh.save();
    return { bought: { name: pokemon.name, price: listing.price, where }, money: fresh.money };
};

/** Ventas propias que el vendedor aún no ha visto: [{ _id, name, price, earned, soldAt }]. */
export const unseenSales = async (username) => {
    const user = await getUserOr404(username);
    const sales = await Listing.find({ seller: user._id, status: 'sold', sellerNotified: false }).sort({ soldAt: -1 }).lean();
    return sales.map((l) => ({ _id: l._id, name: l.summary?.name, level: l.summary?.level, price: l.price, earned: l.earned, soldAt: l.soldAt }));
};

/** Marca como vistas las ventas propias. */
export const markSalesSeen = async (username) => {
    const user = await getUserOr404(username);
    await Listing.updateMany({ seller: user._id, status: 'sold', sellerNotified: false }, { $set: { sellerNotified: true } });
    return [];
};

/** Historial para el panel: las últimas ofertas de jugadores con vendedor, comprador y precios. */
export const marketHistory = async (limit = 100) => {
    const listings = await Listing.find({ seller: { $ne: null } }).sort({ updatedAt: -1 }).limit(limit).lean();
    const ids = [...new Set(listings.flatMap((l) => [l.seller, l.buyer]).filter(Boolean).map(String))];
    const names = new Map((await User.find({ _id: { $in: ids } }, { username: 1 }).lean()).map((u) => [String(u._id), u.username]));
    return listings.map((l) => ({
        _id: l._id, status: l.status, price: l.price, value: l.value, earned: l.earned,
        ratio: l.value ? Math.round((l.price / l.value) * 100) / 100 : null,
        seller: names.get(String(l.seller)) || '?', buyer: l.buyer ? names.get(String(l.buyer)) || '?' : null,
        pokemon: l.summary, createdAt: l.createdAt, soldAt: l.soldAt,
    }));
};

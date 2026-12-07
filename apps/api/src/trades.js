/**
 * Intercambios entre jugadores, en tres pasos:
 *   1. `offer`: A ofrece un pokemon a B.
 *   2. `answer`: B elige qué pokemon da a cambio (o rechaza).
 *   3. `confirm`: A acepta y se intercambian (o cancela).
 * Al llegar, los que evolucionan por intercambio sin objeto (Kadabra, Machoke...) evolucionan.
 */
import { BOND_START } from './config/bond.js';
import mongoose, { Schema } from 'mongoose';
import User from './models/user.js';
import Pokemon from './models/pokemon.js';
import HttpError from './utils/httpError.js';
import { getUserOr404, sameId } from './controllers/guards.js';
import { assertNoActiveBattle } from './battle/service.js';
import evolutionController from './controllers/pokemon/evolutionController.js';
import pokemonController from './controllers/pokemon/pokemonController.js';
import { trackMissions } from './missions.js';
import { MAX_TEAM, pcHasRoom } from './storage.js';

const MAX_OPEN = 5;

const tradeSchema = new Schema({
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fromPokemon: { type: Schema.Types.ObjectId, ref: 'Pokemon', required: true },
    toPokemon: { type: Schema.Types.ObjectId, ref: 'Pokemon', default: null },
    status: { type: String, enum: ['offered', 'answered', 'done', 'rejected', 'cancelled'], default: 'offered', index: true },
    // Lo que ha pasado al completarse (evoluciones)
    result: { type: Schema.Types.Mixed, default: null },
}, { timestamps: true });

export const Trade = mongoose.model('Trade', tradeSchema);

const OPEN = ['offered', 'answered'];

/** El pokemon es del usuario (equipo o PC) y puede salir de él. */
const assertTradeable = async (user, pokemonId) => {
    const inTeam = user.pokemons.some((p) => sameId(p, pokemonId));
    const inPc = user.savedPokemons.some((p) => sameId(p, pokemonId));
    if (!inTeam && !inPc) throw new HttpError(404, 'Ese pokemon no es tuyo');
    if (inTeam && user.pokemons.length === 1) throw new HttpError(409, 'No puedes quedarte sin equipo');
    if (await Pokemon.exists({ _id: pokemonId, favorite: true })) throw new HttpError(409, 'Es uno de tus favoritos: quítale la marca antes de intercambiarlo');
    if (await Pokemon.exists({ _id: pokemonId, listed: true })) throw new HttpError(409, 'Está a la venta en el mercado: retira la oferta antes');
    const busy = await Trade.exists({ status: { $in: OPEN }, $or: [{ fromPokemon: pokemonId }, { toPokemon: pokemonId }] });
    if (busy) throw new HttpError(409, 'Ese pokemon ya está en otro intercambio');
    await assertNoActiveBattle(user.username);
};

const summary = (p) => (p ? { _id: p._id, id: p.id, name: p.name, level: p.level, shiny: p.shiny, sprite: p.sprites?.front_default, types: (p.types || []).map((t) => t?.type?.name ?? t?.name ?? t) } : null);

/** Intercambios abiertos y recientes del usuario, con los pokemon y los nombres. */
export const listTrades = async (username) => {
    const user = await getUserOr404(username);
    const trades = await Trade.find({ $or: [{ from: user._id }, { to: user._id }] }).sort({ updatedAt: -1 }).limit(30).lean();
    const userIds = [...new Set(trades.flatMap((t) => [String(t.from), String(t.to)]))];
    const pokemonIds = trades.flatMap((t) => [t.fromPokemon, t.toPokemon]).filter(Boolean);
    const [users, pokemons] = await Promise.all([
        User.find({ _id: { $in: userIds } }, { username: 1 }).lean(),
        Pokemon.find({ _id: { $in: pokemonIds } }, { name: 1, level: 1, id: 1, shiny: 1, sprites: 1, types: 1 }).lean(),
    ]);
    const nameOf = (id) => users.find((u) => sameId(u._id, id))?.username || '?';
    const pokemonOf = (id) => summary(pokemons.find((p) => sameId(p._id, id)));
    return trades.map((t) => ({
        _id: t._id,
        status: t.status,
        mine: sameId(t.from, user._id),
        from: nameOf(t.from),
        to: nameOf(t.to),
        fromPokemon: pokemonOf(t.fromPokemon),
        toPokemon: pokemonOf(t.toPokemon),
        result: t.result,
        updatedAt: t.updatedAt,
    }));
};

export const offerTrade = async (username, { to, pokemonId }) => {
    const user = await getUserOr404(username);
    const target = await User.findOne({ username: String(to || '') });
    if (!target) throw new HttpError(404, 'Ese jugador no existe');
    if (sameId(target._id, user._id)) throw new HttpError(400, 'No puedes intercambiar contigo mismo');
    if (!target.pokemons.length) throw new HttpError(409, `${target.username} todavía no tiene pokemon`);
    if (await Trade.countDocuments({ from: user._id, status: { $in: OPEN } }) >= MAX_OPEN) {
        throw new HttpError(409, `Como mucho ${MAX_OPEN} ofertas abiertas a la vez`);
    }
    await assertTradeable(user, pokemonId);
    await Trade.create({ from: user._id, to: target._id, fromPokemon: pokemonId });
    return listTrades(username);
};

const findTrade = async (id, user, role) => {
    const trade = mongoose.isValidObjectId(id) ? await Trade.findById(id) : null;
    if (!trade || !(sameId(trade.from, user._id) || sameId(trade.to, user._id))) throw new HttpError(404, 'Intercambio no encontrado');
    if (role === 'to' && !sameId(trade.to, user._id)) throw new HttpError(403, 'Este intercambio no te lo han ofrecido a ti');
    if (role === 'from' && !sameId(trade.from, user._id)) throw new HttpError(403, 'Este intercambio no es tuyo');
    return trade;
};

export const answerTrade = async (username, id, { pokemonId }) => {
    const user = await getUserOr404(username);
    const trade = await findTrade(id, user, 'to');
    if (trade.status !== 'offered') throw new HttpError(409, 'Este intercambio ya no espera respuesta');
    await assertTradeable(user, pokemonId);
    trade.toPokemon = pokemonId;
    trade.status = 'answered';
    await trade.save();
    return listTrades(username);
};

export const closeTrade = async (username, id) => {
    const user = await getUserOr404(username);
    const trade = await findTrade(id, user);
    if (!OPEN.includes(trade.status)) throw new HttpError(409, 'Este intercambio ya está cerrado');
    trade.status = sameId(trade.from, user._id) ? 'cancelled' : 'rejected';
    await trade.save();
    return listTrades(username);
};

/** Mete un pokemon recibido en el equipo (o en el PC si no cabe). */
const receive = (user, pokemon) => {
    if (user.pokemons.length < MAX_TEAM) user.pokemons.push(pokemon._id);
    else if (pcHasRoom(user)) user.savedPokemons.push(pokemon._id);
    else throw new HttpError(409, `${user.username} tiene el equipo y el PC llenos`);
    user.capturedPokemons = [...new Set([...(user.capturedPokemons || []), Number(pokemon.id)])];
    user.seenPokemons = [...new Set([...(user.seenPokemons || []), Number(pokemon.id)])];
};

const remove = (user, pokemonId) => {
    user.pokemons = user.pokemons.filter((p) => !sameId(p, pokemonId));
    user.savedPokemons = user.savedPokemons.filter((p) => !sameId(p, pokemonId));
};

/** Evolución por intercambio (sin objeto) del pokemon que llega, si la tiene. */
const tradeEvolution = async (pokemon) => {
    const chain = await evolutionController.getEvolutions(pokemon).catch(() => []);
    const next = chain.find((s) => s.from === pokemon.name && s.trigger === 'trade' && !s.heldItem);
    if (!next) return null;
    const evolved = await pokemonController.evolveTo(pokemon._id, next.name);
    return evolved?.name === next.name ? { from: pokemon.name, to: next.name } : null;
};

export const confirmTrade = async (username, id) => {
    const user = await getUserOr404(username);
    const trade = await findTrade(id, user, 'from');
    if (trade.status !== 'answered') throw new HttpError(409, 'Falta que el otro jugador elija su pokemon');
    const other = await User.findById(trade.to);
    const [mine, theirs] = await Promise.all([Pokemon.findById(trade.fromPokemon), Pokemon.findById(trade.toPokemon)]);
    // Los dos siguen teniendo su pokemon y pueden darlo
    const owns = (u, p) => p && sameId(p.owner, u._id) && (u.pokemons.some((x) => sameId(x, p._id)) || u.savedPokemons.some((x) => sameId(x, p._id)));
    if (!other || !owns(user, mine) || !owns(other, theirs)) {
        trade.status = 'cancelled';
        await trade.save();
        throw new HttpError(409, 'Alguno de los pokemon ya no está disponible: intercambio cancelado');
    }
    await assertNoActiveBattle(user.username);
    await assertNoActiveBattle(other.username);

    remove(user, mine._id);
    remove(other, theirs._id);
    // Si alguien se queda sin equipo, recibe en el equipo
    receive(user, theirs);
    receive(other, mine);
    mine.owner = other._id;
    theirs.owner = user._id;
    // Con su nuevo entrenador, el vínculo empieza de cero (ver config/bond.js)
    mine.friendship = BOND_START;
    theirs.friendship = BOND_START;
    await Promise.all([mine.save(), theirs.save(), user.save(), other.save()]);

    const evolutions = (await Promise.all([tradeEvolution(theirs), tradeEvolution(mine)])).filter(Boolean);
    // Misión "hacer evolucionar": para quien recibe el pokemon que evoluciona
    const evolvedFor = async (u, pokemon) => {
        if (!evolutions.some((e) => e.from === pokemon.name)) return;
        const fresh = await User.findById(u._id);
        trackMissions(fresh, [{ what: 'evolve' }]);
        await fresh.save();
    };
    await Promise.all([evolvedFor(user, theirs), evolvedFor(other, mine)]);
    trade.status = 'done';
    trade.result = { evolutions };
    await trade.save();
    return listTrades(username);
};

/**
 * Dominio de gimnasios: rey de la colina entre jugadores, sin coincidir en el tiempo.
 *
 * - Quien tiene la medalla de un gimnasio (en la Liga, quien es campeón de esa región) puede dejar ahí
 *   hasta 3 pokemon de su equipo o su PC, de nivel ≤ el máximo del gimnasio y al menos uno de su tipo
 *   (en la Liga, cualquiera). Salen del equipo y del PC, como en la guardería: no se pueden usar, vender
 *   ni intercambiar mientras defienden. Un defensor por gimnasio; cada jugador, como mucho 3 gimnasios.
 * - Otro jugador con la medalla puede retarle (con su equipo dentro del mismo nivel máximo). Luchan copias
 *   de los defensores, con la vida llena, guiadas por la máquina con la personalidad que eligió el dueño.
 *   - Si gana el retador: cobra, sus defensores vuelven a casa (24 h sin poder defender) y tiene un rato
 *     para elegir los suyos (nadie más puede ocuparlo mientras).
 *   - Si pierde: el defensor cobra la defensa y el retador espera antes de repetir.
 * - Retos apostados (opcionales): el defensor marca qué pokemon acepta apostar; el retador se juega uno de
 *   su equipo por uno de esos, de al menos el 80 % de su valor (ver valuation.js). Quien gana se lleva el del
 *   otro. Los favoritos no se apuestan. Cada pokemon apostado sube lo que cobra el defensor.
 * - Dinero solo al combatir (con pocos jugadores, cobrar por tiempo haría rico a uno solo): como mucho
 *   `maxPaidDefenses` defensas cobradas al día, y cada pareja de jugadores cobra una vez al día.
 * - Abandonar un reto (dejarlo caducar) cuenta como perderlo, apuesta incluida.
 */
import { BOND_START } from './config/bond.js';
import Gym from './models/gym.js';
import GymDomain from './models/gymDomain.js';
import Pokemon from './models/pokemon.js';
import User from './models/user.js';
import Battle from './models/battle.js';
import Zone from './models/templates/zone.js';
import HttpError from './utils/httpError.js';
import { addMoney, recordMoney, dayKey } from './economy.js';
import { moneyForGym } from './items.js';
import { pokemonValue, speciesFor } from './valuation.js';
import { MAX_TEAM } from './storage.js';
import { DEFAULT_REGION, isChampionOf, userRegion, actLevel } from './regions.js';
import { publicStyle, trainerSprite } from './style.js';
import { PERSONALITIES } from './battle/engine.js';

export const DOMAIN = {
    maxPokemons: 3,
    maxGyms: 3,
    /** Quien gana un gimnasio tiene este rato para elegir defensores */
    reserveMs: 30 * 60 * 1000,
    /** Los defensores derrotados descansan esto antes de poder defender otra vez */
    restMs: 24 * 60 * 60 * 1000,
    /** Espera del retador tras perder, en ese gimnasio */
    cooldownMs: 30 * 60 * 1000,
    /** Dinero: fracción del premio del gimnasio (moneyForGym) */
    defenseRate: 0.15,
    winRate: 0.4,
    /** Cada pokemon apostado: +50 % por defensa; todos del tipo del gimnasio: ×1,25; reto apostado: ×2 */
    stakeBonus: 0.5,
    typeBonus: 1.25,
    stakedMultiplier: 2,
    maxPaidDefenses: 5,
    /** El pokemon del retador tiene que valer al menos esto del que pide */
    stakeRatio: 0.8,
    personalities: ['agresivo', 'cauto', 'astuto', 'estratega'],
    skill: 0.85,
    news: 20,
};

/** Lo que dice el defensor (lo pone la máquina en su nombre). */
export const DOMAIN_LINES = {
    intro: 'Este gimnasio es mío. Si lo quieres, tendrás que ganármelo.',
    win: '¡El gimnasio sigue siendo mío!',
    lose: 'Me has ganado... El gimnasio es tuyo.',
};

const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const has = (list, id) => (list || []).some((x) => sameId(x, id));
const typesOf = (p) => (p.types || []).map((t) => t?.type?.name ?? t?.name ?? t);
const gymTypes = (gym) => (gym.types || []).map((t) => t?.name ?? t).filter((t) => typeof t === 'string');
const regionOfGym = (gym) => gym.region || DEFAULT_REGION;
/** Nivel máximo de los pokemon en el dominio de un gimnasio: el de su combate en el acto I (ver regions.js). */
const capOf = (gym) => (gym.maxLevel ? actLevel(gym.maxLevel) : 100);
/** Para el dinero, lo escrito (como en los combates de gimnasio). */
const moneyLevelOf = (gym) => gym.maxLevel || 100;
const minutes = (ms) => Math.max(1, Math.ceil(ms / 60000));

// ---------------------------------------------------------------------------
// Reglas
// ---------------------------------------------------------------------------

/** Por qué no puede defender (ni retar) este gimnasio, o null. */
export const holdBlockedReason = (user, gym) => {
    if (gym.league) {
        return isChampionOf(user, regionOfGym(gym)) ? null : 'Solo los campeones de esta región pueden defender la Liga o retar a quien la defiende';
    }
    return has((user.badges || []).map((b) => b.gym), gym._id) ? null : 'Necesitas la medalla de este gimnasio';
};

/** ¿Está en el gimnasio? (en su zona; la Liga, en su región) */
const isAtGym = async (user, gym) => {
    if (gym.league) return userRegion(user) === regionOfGym(gym);
    const zone = await Zone.findOne({ gym: gym._id }, { name: 1 }).lean();
    return Boolean(zone) && zone.name === user.zone;
};

/** Premio por cada reto defendido (antes del límite diario). */
export const defenseReward = (gym, { stakes = 0, allType = false, staked = false } = {}) =>
    Math.round(moneyForGym(moneyLevelOf(gym)) * DOMAIN.defenseRate * (1 + DOMAIN.stakeBonus * stakes)
        * (allType ? DOMAIN.typeBonus : 1) * (staked ? DOMAIN.stakedMultiplier : 1));

/** Premio del retador que gana. */
export const winReward = (gym, { staked = false } = {}) =>
    Math.round(moneyForGym(moneyLevelOf(gym)) * DOMAIN.winRate * (staked ? DOMAIN.stakedMultiplier : 1));

/** ¿Son todos del tipo del gimnasio? (la Liga no tiene tipo) */
const allOfType = (gym, pokemons) => {
    const types = gymTypes(gym);
    return !gym.league && types.length > 0 && pokemons.length > 0 && pokemons.every((p) => typesOf(p).some((t) => types.includes(t)));
};

/** Valor de cada pokemon: Map(_id -> valor). */
const valuesOf = async (pokemons) => {
    const species = await speciesFor(pokemons);
    return new Map(pokemons.map((p) => [String(p._id), pokemonValue(p, species.get(Number(p.id)))]));
};

// ---------------------------------------------------------------------------
// Estado del jugador (user.domain)
// ---------------------------------------------------------------------------

const stateOf = (user) => user.domain || {};
/** Cambia partes de user.domain sin pisar el resto (las noticias llegan con updates directos). */
const setState = (user, patch) => {
    if (!user.domain) {
        user.domain = { ...patch };
        user.markModified('domain');
        return;
    }
    for (const [key, value] of Object.entries(patch)) {
        user.domain[key] = value;
        user.markModified(`domain.${key}`);
    }
};

/** Cobros de hoy { day, defenses, pairs } (los de otro día no cuentan). */
const paidToday = (state, now = new Date()) => {
    const paid = state?.paid;
    return paid?.day === dayKey(now) ? { defenses: paid.defenses || 0, pairs: paid.pairs || [] } : { defenses: 0, pairs: [] };
};

const cooldownUntil = (user, gymId, now = new Date()) => {
    const until = stateOf(user).cooldowns?.[String(gymId)];
    return until && new Date(until) > now ? new Date(until) : null;
};

/** Gimnasios que tiene (o tiene reservados) el jugador, sin contar `except`. */
const heldCount = async (userId, except = null, now = new Date()) => GymDomain.countDocuments({
    owner: userId,
    ...(except ? { gym: { $ne: except } } : {}),
    $or: [{ 'pokemons.0': { $exists: true } }, { reservedUntil: { $gt: now } }],
});

// ---------------------------------------------------------------------------
// Pokemon que van y vienen
// ---------------------------------------------------------------------------

/** Pokemon a la lista de su dueño (al equipo si cabe, si no al PC), sin cargar el documento del dueño. */
const sendHome = async (userId, ids, { rest = false, now = new Date() } = {}) => {
    if (!ids.length) return;
    const owner = await User.findById(userId, { pokemons: 1 }).lean();
    if (!owner) return;
    const room = Math.max(0, MAX_TEAM - (owner.pokemons?.length || 0));
    const team = ids.slice(0, room);
    const pc = ids.slice(room);
    await User.updateOne({ _id: userId }, { $push: { pokemons: { $each: team }, savedPokemons: { $each: pc } } });
    await Pokemon.updateMany({ _id: { $in: ids } }, { $set: { gymRestUntil: rest ? new Date(now.getTime() + DOMAIN.restMs) : null } });
};

/** Un pokemon cambia de dueño (apuesta ganada): curado, sin marca de favorito y con el vínculo de cero. */
const changeOwner = (pokemonId, userId) => Pokemon.updateOne({ _id: pokemonId }, {
    $set: { owner: userId, favorite: false, listed: false, gymRestUntil: null, status: null, sleepTurns: 0, movePp: {}, friendship: BOND_START },
});
const healFully = async (pokemonId) => {
    const p = await Pokemon.findById(pokemonId, { maxHp: 1 }).lean();
    if (p) await Pokemon.updateOne({ _id: pokemonId }, { $set: { hp: p.maxHp } });
};

/** Noticia para un jugador (lo que ha pasado en sus gimnasios mientras no estaba). */
const newsFor = (item, now = new Date()) => ({ ...item, date: now });
const pushNews = (userId, item, extra = {}) => User.updateOne({ _id: userId }, {
    ...extra,
    $push: { ...(extra.$push || {}), 'domain.news': { $each: [newsFor(item)], $slice: -DOMAIN.news } },
});

/** Copia de un defensor para el combate (sin dueño: se borra al acabar, como los rivales de la máquina). */
const battleCopy = async (pokemon) => {
    const data = pokemon.toObject({ depopulate: true, virtuals: false });
    for (const key of ['_id', '__v', 'createdAt', 'updatedAt']) delete data[key];
    Object.assign(data, {
        owner: null, origin: 'trainer', hp: data.maxHp, status: null, sleepTurns: 0, movePp: {}, pendingMoves: [],
        favorite: false, listed: false, gymRestUntil: null, xp: 0,
    });
    return Pokemon.create(data);
};

/**
 * Título de guardián al día: el gimnasio que defiende desde hace más tiempo (o ninguno). Se guarda en el
 * usuario (user.guardian) para no consultar los gimnasios cada vez que se enseña su título.
 */
export const refreshGuardian = async (userId) => {
    const domains = await GymDomain.find({ owner: userId, 'pokemons.0': { $exists: true } }, { gym: 1, since: 1 }).sort({ since: 1 }).lean();
    const gym = domains.length ? await Gym.findById(domains[0].gym, { name: 1, league: 1 }).lean() : null;
    await User.updateOne({ _id: userId }, { $set: { guardian: gym ? { name: gym.name, league: Boolean(gym.league) } : null } });
};

// ---------------------------------------------------------------------------
// Cargar un dominio
// ---------------------------------------------------------------------------

/** Pokemon que defienden, en orden (los que ya no existen o han cambiado de dueño no cuentan). */
const defendersOf = async (domain) => {
    if (!domain?.owner || !domain.pokemons?.length) return [];
    const docs = await Pokemon.find({ _id: { $in: domain.pokemons }, owner: domain.owner });
    return domain.pokemons.map((id) => docs.find((d) => sameId(d._id, id))).filter(Boolean);
};

/** ¿Está libre? (sin dueño, o sin defensores y sin reserva, o reservado para `userId`) */
const isFree = (domain, defenders, { userId = null, now = new Date() } = {}) => {
    if (!domain?.owner) return true;
    if (defenders.length > 0) return false;
    if (domain.reservedUntil && domain.reservedUntil > now) return Boolean(userId) && sameId(domain.owner, userId);
    return true;
};

/**
 * Dominio de un gimnasio, con el reto en curso al día: si el combate ya no sigue (caducado o perdido sin
 * resolver), se resuelve como abandonado.
 */
export const loadDomain = async (gymId) => {
    let domain = await GymDomain.findOne({ gym: gymId });
    if (domain?.challenge?.battle) {
        const battle = await Battle.findById(domain.challenge.battle);
        if (!battle || battle.status !== 'active' || battle.expiresAt < new Date()) {
            if (battle?.status === 'active') await forfeitChallenge(battle);
            await GymDomain.updateOne({ _id: domain._id, 'challenge.battle': domain.challenge.battle }, { $set: { challenge: null } });
            domain = await GymDomain.findOne({ gym: gymId });
        }
    }
    return domain;
};

// ---------------------------------------------------------------------------
// Defender
// ---------------------------------------------------------------------------

/**
 * Deja (o cambia) los defensores de un gimnasio. Para ocupar uno libre hay que estar en él; quien ya lo
 * tiene puede cambiarlos desde cualquier sitio (los que quita vuelven sin descanso).
 * body: { pokemonIds: [...], stakes: [...], personality }
 */
export const placeDefenders = async (user, gymId, { pokemonIds = [], stakes = [], personality } = {}, now = new Date()) => {
    const gym = await Gym.findById(gymId).catch(() => null);
    if (!gym) throw new HttpError(404, 'Gimnasio no encontrado');
    const blocked = holdBlockedReason(user, gym);
    if (blocked) throw new HttpError(403, blocked);
    const domain = await loadDomain(gym._id);
    if (domain?.challenge) throw new HttpError(409, 'Alguien está retando este gimnasio ahora mismo');
    const current = await defendersOf(domain);
    const mine = Boolean(domain?.owner) && sameId(domain.owner, user._id);
    if (!mine && !isFree(domain, current, { now })) {
        throw new HttpError(409, current.length ? 'Este gimnasio ya tiene defensor: rétale para quedártelo' : `${domain.username} acaba de ganar este gimnasio y está eligiendo defensores`);
    }
    if (!mine || current.length === 0) {
        if (!(await isAtGym(user, gym))) throw new HttpError(403, gym.league ? 'Tienes que estar en la región de esta Liga' : 'Tienes que estar en la zona del gimnasio');
        if (await heldCount(user._id, gym._id, now) >= DOMAIN.maxGyms) {
            throw new HttpError(409, `Ya defiendes ${DOMAIN.maxGyms} gimnasios: deja alguno para ocupar otro`);
        }
    }

    const ids = [...new Set((pokemonIds || []).map(String))];
    if (ids.length < 1 || ids.length > DOMAIN.maxPokemons) throw new HttpError(400, `Elige entre 1 y ${DOMAIN.maxPokemons} pokemon`);
    const defending = mine ? current.map((p) => p._id) : [];
    const own = [...user.pokemons, ...user.savedPokemons, ...defending];
    if (!ids.every((id) => has(own, id))) throw new HttpError(400, 'Alguno de esos pokemon no es tuyo');
    const docs = await Pokemon.find({ _id: { $in: ids }, owner: user._id });
    if (docs.length !== ids.length) throw new HttpError(400, 'Alguno de esos pokemon no es tuyo');
    const chosen = ids.map((id) => docs.find((d) => sameId(d._id, id)));
    for (const p of chosen) {
        if ((p.level || 1) > capOf(gym)) throw new HttpError(400, `${p.name} pasa del nivel máximo del gimnasio (${capOf(gym)})`);
        if (p.listed) throw new HttpError(409, `${p.name} está a la venta en el mercado`);
        if (p.gymRestUntil && p.gymRestUntil > now && !has(defending, p._id)) {
            throw new HttpError(409, `${p.name} está descansando tras perder un gimnasio (${minutes(p.gymRestUntil - now)} min)`);
        }
    }
    if (user.pokemons.filter((id) => !ids.includes(String(id))).length < 1) {
        throw new HttpError(409, 'Tienes que quedarte al menos un pokemon en el equipo');
    }
    const types = gymTypes(gym);
    if (!gym.league && types.length > 0 && !chosen.some((p) => typesOf(p).some((t) => types.includes(t)))) {
        throw new HttpError(400, `Al menos uno tiene que ser de tipo ${types.join(' o ')}`);
    }
    const staked = [...new Set((stakes || []).map(String))];
    if (!staked.every((id) => ids.includes(id))) throw new HttpError(400, 'Solo puedes apostar pokemon que defienden el gimnasio');
    const favorite = chosen.find((p) => staked.includes(String(p._id)) && p.favorite);
    if (favorite) throw new HttpError(400, `${favorite.name} es favorito: los favoritos no se pueden apostar`);
    const style = DOMAIN.personalities.includes(personality) ? personality : (mine ? domain.personality : 'estratega');

    // Primero el gimnasio (así, si otro se adelanta, no se mueve ningún pokemon)
    const data = {
        owner: user._id, username: user.username, pokemons: chosen.map((p) => p._id), stakes: staked, personality: style,
        since: mine && current.length > 0 && domain.since ? domain.since : now, reservedUntil: null,
        defenses: mine && current.length > 0 ? domain.defenses : 0,
    };
    if (domain) {
        const updated = await GymDomain.findOneAndUpdate({ _id: domain._id, updatedAt: domain.updatedAt, challenge: null }, { $set: data }, { new: true });
        if (!updated) throw new HttpError(409, 'El gimnasio acaba de cambiar: vuelve a intentarlo');
    } else {
        try {
            await GymDomain.create({ gym: gym._id, ...data });
        } catch (e) {
            if (e.code === 11000) throw new HttpError(409, 'El gimnasio acaba de cambiar: vuelve a intentarlo');
            throw e;
        }
    }
    // Los que dejan de defender vuelven; los nuevos salen del equipo y del PC
    const back = defending.filter((id) => !ids.includes(String(id)));
    user.pokemons = user.pokemons.filter((id) => !ids.includes(String(id)));
    user.savedPokemons = user.savedPokemons.filter((id) => !ids.includes(String(id)));
    for (const id of back) {
        if (user.pokemons.length < MAX_TEAM) user.pokemons.push(id); else user.savedPokemons.push(id);
    }
    await user.save();
    if (back.length) await Pokemon.updateMany({ _id: { $in: back } }, { $set: { gymRestUntil: null } });
    await refreshGuardian(user._id);
    return domainDetail(user, gym._id);
};

/** El dueño retira a sus defensores (vuelven sin descanso) y el gimnasio queda libre. */
export const withdrawDefenders = async (user, gymId, now = new Date()) => {
    const domain = await loadDomain(gymId);
    if (!domain?.owner || !sameId(domain.owner, user._id)) throw new HttpError(403, 'No defiendes este gimnasio');
    if (domain.challenge) throw new HttpError(409, 'Alguien está retando este gimnasio ahora mismo');
    const defenders = await defendersOf(domain);
    const updated = await GymDomain.findOneAndUpdate({ _id: domain._id, challenge: null, updatedAt: domain.updatedAt },
        { $set: { owner: null, username: null, pokemons: [], stakes: [], since: null, reservedUntil: null, defenses: 0 } });
    if (!updated) throw new HttpError(409, 'El gimnasio acaba de cambiar: vuelve a intentarlo');
    for (const p of defenders) {
        if (user.pokemons.length < MAX_TEAM) user.pokemons.push(p._id); else user.savedPokemons.push(p._id);
    }
    if (domain.since && defenders.length) setState(user, { stats: longestOf(stateOf(user).stats, now - domain.since) });
    await user.save();
    await refreshGuardian(user._id);
    return domainDetail(user, gymId);
};

const daysOf = (ms) => Math.floor(ms / (24 * 60 * 60 * 1000));
const longestOf = (stats = {}, heldMs = 0) => ({ ...stats, longest: Math.max(stats.longest || 0, daysOf(heldMs)) });

// ---------------------------------------------------------------------------
// Retar
// ---------------------------------------------------------------------------

/**
 * Prepara un reto (lo llama startBattle en battle/service.js con el combate aún sin guardar): comprueba las
 * reglas, bloquea el gimnasio para este combate y crea las copias de los defensores.
 * stake: { mine, theirs } (opcional): el pokemon del retador y el del defensor que se juegan.
 */
export const prepareChallenge = async (user, gymId, stake, battle, team, now = new Date()) => {
    const gym = await Gym.findById(gymId).catch(() => null);
    if (!gym) throw new HttpError(404, 'Gimnasio no encontrado');
    const blocked = holdBlockedReason(user, gym);
    if (blocked) throw new HttpError(403, blocked);
    if (!(await isAtGym(user, gym))) throw new HttpError(403, gym.league ? 'Tienes que estar en la región de esta Liga' : 'Tienes que estar en la zona del gimnasio');
    const domain = await loadDomain(gym._id);
    const defenders = await defendersOf(domain);
    if (isFree(domain, defenders, { now }) || defenders.length === 0) throw new HttpError(409, 'Este gimnasio no tiene defensor');
    if (sameId(domain.owner, user._id)) throw new HttpError(409, 'Ya defiendes este gimnasio');
    if (domain.challenge) throw new HttpError(409, 'Alguien está retando este gimnasio ahora mismo');
    const wait = cooldownUntil(user, gym._id, now);
    if (wait) throw new HttpError(409, `Tienes que esperar ${minutes(wait - now)} min para volver a retar este gimnasio`);
    const over = team.find((p) => (p.level || 1) > capOf(gym));
    if (over) throw new HttpError(409, `Para retar aquí ningún pokemon de tu equipo puede pasar del nivel ${capOf(gym)} (${over.name} es nivel ${over.level})`);

    let staked = null;
    if (stake?.mine || stake?.theirs) {
        const theirs = defenders.find((p) => sameId(p._id, stake.theirs));
        if (!theirs || !has(domain.stakes, theirs._id)) throw new HttpError(400, 'El defensor no apuesta ese pokemon');
        const mine = team.find((p) => sameId(p._id, stake.mine));
        if (!mine) throw new HttpError(400, 'El pokemon que apuestas tiene que estar en tu equipo (y luchar)');
        if (mine.favorite) throw new HttpError(400, `${mine.name} es favorito: los favoritos no se pueden apostar`);
        if (team.length < 2) throw new HttpError(409, 'Para apostar necesitas al menos dos pokemon en el equipo');
        const values = await valuesOf([mine, theirs]);
        const need = Math.ceil(values.get(String(theirs._id)) * DOMAIN.stakeRatio);
        if (values.get(String(mine._id)) < need) {
            throw new HttpError(409, `${mine.name} vale ${values.get(String(mine._id))} y para jugarte ${theirs.name} necesitas uno que valga al menos ${need}`);
        }
        staked = { mine: mine._id, theirs: theirs._id, mineName: mine.name, theirsName: theirs.name };
    }

    const locked = await GymDomain.findOneAndUpdate({ _id: domain._id, challenge: null },
        { $set: { challenge: { battle: battle._id, user: user._id, since: now } } }, { new: true });
    if (!locked) throw new HttpError(409, 'Alguien está retando este gimnasio ahora mismo');
    try {
        const enemies = [];
        for (const p of defenders) enemies.push(await battleCopy(p));
        const defender = await User.findById(domain.owner, { appearance: 1 }).lean();
        return {
            gym,
            enemies,
            trainerName: domain.username,
            ai: { personality: domain.personality || 'estratega', skill: DOMAIN.skill },
            info: {
                defender: domain.owner, defenderName: domain.username, gymName: gym.name, league: Boolean(gym.league),
                sprite: publicStyle(defender).appearance || trainerSprite('Entrenador'),
                stakes: domain.stakes.length, allType: allOfType(gym, defenders), stake: staked,
            },
        };
    } catch (e) {
        await GymDomain.updateOne({ _id: domain._id, 'challenge.battle': battle._id }, { $set: { challenge: null } });
        throw e;
    }
};

/**
 * Resuelve un reto: outcome 'won' (gana el retador) o 'lost'. Cambia `challenger` en memoria (lo guarda
 * quien llama) y al defensor directamente en la base de datos. Solo lo resuelve una vez.
 */
export const resolveChallenge = async (battle, challenger, outcome, events = [], now = new Date()) => {
    const info = battle.domain || {};
    const domain = await GymDomain.findOneAndUpdate({ gym: battle.gym, 'challenge.battle': battle._id }, { $set: { challenge: null } }, { new: true });
    if (!domain) return;
    const gym = await Gym.findById(battle.gym);
    if (!gym) return;
    const stake = info.stake || null;
    const defenderId = info.defender;
    const today = dayKey(now);

    if (outcome === 'won') {
        // Dinero para el retador (una vez al día contra el mismo defensor)
        const paid = paidToday(stateOf(challenger), now);
        let money = 0;
        if (!paid.pairs.some((id) => sameId(id, defenderId))) {
            money = addMoney(challenger, winReward(gym, { staked: Boolean(stake) }), 'domain');
            setState(challenger, { paid: { day: today, defenses: paid.defenses, pairs: [...paid.pairs, String(defenderId)] } });
            events.push({ type: 'money', amount: money, total: challenger.money, domain: true });
        }
        // Apuesta: el pokemon del defensor es suyo
        const defenders = await defendersOf(domain);
        const won = stake ? defenders.find((p) => sameId(p._id, stake.theirs)) : null;
        if (won) {
            await changeOwner(won._id, challenger._id);
            await healFully(won._id);
            const toPc = challenger.pokemons.length >= MAX_TEAM;
            if (toPc) challenger.savedPokemons.push(won._id); else challenger.pokemons.push(won._id);
            events.push({ type: 'domain-stake-won', pokemon: won.name, ...(toPc ? { where: 'pc' } : {}) });
        }
        // Los demás vuelven a casa a descansar
        const home = defenders.filter((p) => !won || !sameId(p._id, won._id)).map((p) => p._id);
        if (defenderId) {
            await sendHome(defenderId, home, { rest: true, now });
            const held = domain.since ? now - domain.since : 0;
            const defender = await User.findById(defenderId, { domain: 1 }).lean();
            await pushNews(defenderId, { type: 'lost', gym: String(gym._id), gymName: gym.name, by: challenger.username, ...(won ? { pokemon: won.name } : {}) },
                { $set: { 'domain.stats': longestOf(defender?.domain?.stats, held) } });
        }
        // El gimnasio, reservado para el ganador mientras elige defensores (si puede tener otro)
        const stats = stateOf(challenger).stats || {};
        setState(challenger, { stats: { ...stats, conquests: (stats.conquests || 0) + 1 } });
        const room = await heldCount(challenger._id, gym._id, now) < DOMAIN.maxGyms;
        await GymDomain.updateOne({ _id: domain._id }, { $set: room
            ? { owner: challenger._id, username: challenger.username, pokemons: [], stakes: [], since: now, reservedUntil: new Date(now.getTime() + DOMAIN.reserveMs), defenses: 0, personality: 'estratega' }
            : { owner: null, username: null, pokemons: [], stakes: [], since: null, reservedUntil: null, defenses: 0 } });
        if (defenderId) await refreshGuardian(defenderId);
        events.push({ type: 'domain-won', gym: gym.name, gymId: String(gym._id), defender: info.defenderName, money, reserved: room, minutes: minutes(DOMAIN.reserveMs) });
        return;
    }

    // Pierde el retador: espera para repetir y, si apostó, su pokemon es del defensor
    setState(challenger, { cooldowns: { ...(stateOf(challenger).cooldowns || {}), [String(gym._id)]: new Date(now.getTime() + DOMAIN.cooldownMs) } });
    let lostName = null;
    if (stake && defenderId) {
        const lost = await Pokemon.findOne({ _id: stake.mine, owner: challenger._id }, { name: 1 }).lean();
        if (lost) {
            challenger.pokemons = challenger.pokemons.filter((id) => !sameId(id, lost._id));
            challenger.savedPokemons = challenger.savedPokemons.filter((id) => !sameId(id, lost._id));
            await changeOwner(lost._id, defenderId);
            await healFully(lost._id);
            await sendHome(defenderId, [lost._id], { now });
            lostName = lost.name;
            events.push({ type: 'domain-stake-lost', pokemon: lost.name, defender: info.defenderName });
        }
    }
    await GymDomain.updateOne({ _id: domain._id }, { $inc: { defenses: 1 } });
    let money = 0;
    if (defenderId) {
        const defender = await User.findById(defenderId, { domain: 1 }).lean();
        if (defender) {
            const paid = paidToday(defender.domain, now);
            const set = {};
            if (paid.defenses < DOMAIN.maxPaidDefenses && !paid.pairs.some((id) => sameId(id, challenger._id))) {
                money = defenseReward(gym, { stakes: info.stakes || 0, allType: Boolean(info.allType), staked: Boolean(stake) });
                set['domain.paid'] = { day: today, defenses: paid.defenses + 1, pairs: [...paid.pairs, String(challenger._id)] };
            }
            const stats = defender.domain?.stats || {};
            set['domain.stats'] = { ...stats, defenses: (stats.defenses || 0) + 1 };
            await pushNews(defenderId, { type: 'defended', gym: String(gym._id), gymName: gym.name, by: challenger.username, money, ...(lostName ? { pokemon: lostName } : {}) },
                { $set: set, ...(money ? { $inc: { money } } : {}) });
            if (money) await recordMoney(defenderId, money, 'domain', now);
        }
    }
    events.push({ type: 'domain-defended', gym: gym.name, defender: info.defenderName, minutes: minutes(DOMAIN.cooldownMs) });
};

/**
 * Reto abandonado (caducado): cuenta como perdido, apuesta incluida. Con `challenger` (documento cargado
 * por quien llama) lo cambia y lo guarda; si no, lo carga.
 */
export const forfeitChallenge = async (battle, challenger = null) => {
    const user = challenger || await User.findById(battle.user);
    if (!user) return;
    await resolveChallenge(battle, user, 'lost', []);
    if (battle.status === 'active') {
        battle.status = 'abandoned';
        await Pokemon.deleteMany({ _id: { $in: battle.enemyTeam }, owner: null });
        await battle.save();
    }
    await user.save();
};

// ---------------------------------------------------------------------------
// Lo que ve el cliente
// ---------------------------------------------------------------------------

const pokemonView = (p, values, stakes = []) => ({
    _id: p._id, name: p.name, id: p.id, level: p.level, shiny: Boolean(p.shiny), sprites: p.sprites, types: typesOf(p),
    gender: p.gender ?? null, grade: p.grade, value: values.get(String(p._id)) ?? 0, staked: has(stakes, p._id),
    favorite: Boolean(p.favorite),
});

/** Todos los gimnasios con quién los defiende (para el mapa) y lo del jugador: sus gimnasios y noticias. */
export const domainsOverview = async (user, now = new Date()) => {
    const [gyms, domains, zones] = await Promise.all([
        Gym.find({}, { name: 1, league: 1, region: 1, maxLevel: 1, types: 1 }),
        GymDomain.find({}).lean(),
        Zone.find({ gym: { $ne: null } }, { name: 1, gym: 1 }).lean(),
    ]);
    const state = stateOf(user);
    const seenAt = state.newsSeenAt ? new Date(state.newsSeenAt) : null;
    const news = [...(state.news || [])].reverse();
    const list = gyms.map((gym) => {
        const domain = domains.find((d) => sameId(d.gym, gym._id));
        const count = domain?.owner ? domain.pokemons?.length || 0 : 0;
        const reserved = Boolean(domain?.owner) && count === 0 && domain.reservedUntil && new Date(domain.reservedUntil) > now;
        const mine = Boolean(domain?.owner) && sameId(domain.owner, user._id) && (count > 0 || reserved);
        const status = mine ? 'mine' : count > 0 ? 'held' : reserved ? 'reserved' : 'free';
        return {
            gym: gym._id, name: gym.name, league: Boolean(gym.league), region: regionOfGym(gym), maxLevel: capOf(gym), types: gymTypes(gym),
            zone: zones.find((z) => sameId(z.gym, gym._id))?.name || null,
            status, holder: status === 'free' ? null : domain.username, defenders: count, stakes: count ? domain.stakes?.length || 0 : 0,
            defenses: count ? domain.defenses || 0 : 0, since: count ? domain.since : null,
            eligible: !holdBlockedReason(user, gym),
        };
    });
    return {
        gyms: list,
        mine: list.filter((g) => g.status === 'mine'),
        news,
        unread: news.filter((n) => !seenAt || new Date(n.date) > seenAt).length,
        stats: { defenses: 0, conquests: 0, longest: 0, ...(state.stats || {}) },
        maxGyms: DOMAIN.maxGyms,
    };
};

/** Detalle de un gimnasio: defensores, premios y lo que puede hacer el jugador (ocupar, retar, apostar). */
export const domainDetail = async (user, gymId, now = new Date()) => {
    const gym = await Gym.findById(gymId).catch(() => null);
    if (!gym) throw new HttpError(404, 'Gimnasio no encontrado');
    const fresh = await User.findById(user._id);
    const domain = await loadDomain(gym._id);
    const defenders = await defendersOf(domain);
    const mine = Boolean(domain?.owner) && sameId(domain.owner, fresh._id);
    const free = isFree(domain, defenders, { now });
    const reserved = Boolean(domain?.owner) && defenders.length === 0 && domain.reservedUntil > now;
    const reservedForMe = mine && reserved;
    const status = mine && (defenders.length > 0 || reserved) ? 'mine' : reserved ? 'reserved' : defenders.length > 0 ? 'held' : 'free';

    // Pokemon del jugador: candidatos a defender (equipo, PC y los que ya defienden aquí) y a apostar (equipo)
    const own = await Pokemon.find({ _id: { $in: [...fresh.pokemons, ...fresh.savedPokemons] } });
    const team = fresh.pokemons.map((id) => own.find((p) => sameId(p._id, id))).filter(Boolean);
    const values = await valuesOf([...own, ...defenders]);
    const types = gymTypes(gym);
    const candidate = (p, where) => ({
        ...pokemonView(p, values, mine ? domain.stakes : []), where,
        ofType: types.length > 0 && typesOf(p).some((t) => types.includes(t)),
        blocked: (p.level || 1) > capOf(gym) ? `Pasa del nivel ${capOf(gym)}`
            : p.listed ? 'A la venta'
                : p.gymRestUntil && p.gymRestUntil > now && !(mine && has(domain.pokemons, p._id)) ? `Descansa ${minutes(p.gymRestUntil - now)} min` : null,
    });
    const blocked = holdBlockedReason(fresh, gym);
    const atGym = await isAtGym(fresh, gym);
    const wait = cooldownUntil(fresh, gym._id, now);
    const overCap = team.filter((p) => (p.level || 1) > capOf(gym)).map((p) => ({ name: p.name, level: p.level }));
    const stakes = defenders.filter((p) => has(domain?.stakes, p._id));
    const allType = allOfType(gym, defenders);
    return {
        gym: { _id: gym._id, name: gym.name, league: Boolean(gym.league), region: regionOfGym(gym), maxLevel: capOf(gym), types },
        status,
        holder: status !== 'free' ? {
            username: domain.username, since: domain.since, defenses: domain.defenses || 0,
            personality: domain.personality, personalityLabel: PERSONALITIES[domain.personality]?.label || null,
            reservedUntil: defenders.length === 0 ? domain.reservedUntil : null,
        } : null,
        defenders: defenders.map((p) => pokemonView(p, values, domain.stakes)),
        challenge: Boolean(domain?.challenge),
        rewards: {
            defense: defenseReward(gym, { stakes: stakes.length, allType }),
            defenseStaked: defenseReward(gym, { stakes: stakes.length, allType, staked: true }),
            perStake: DOMAIN.stakeBonus, typeBonus: DOMAIN.typeBonus, allType,
            win: winReward(gym), winStaked: winReward(gym, { staked: true }),
            maxPaidDefenses: DOMAIN.maxPaidDefenses,
            base: defenseReward(gym),
        },
        me: {
            eligible: !blocked, reason: blocked, atGym, cooldownUntil: wait, overCap,
            held: await heldCount(fresh._id, gym._id, now), maxGyms: DOMAIN.maxGyms,
            canClaim: !blocked && atGym && (free || reservedForMe) && !domain?.challenge,
            canChallenge: !blocked && atGym && status === 'held' && !domain?.challenge && !wait && overCap.length === 0,
            candidates: [
                ...(mine ? defenders.map((p) => candidate(p, 'gym')) : []),
                ...team.map((p) => candidate(p, 'team')),
                ...fresh.savedPokemons.map((id) => own.find((p) => sameId(p._id, id))).filter(Boolean).map((p) => candidate(p, 'pc')),
            ],
            stakeCandidates: team.filter((p) => !p.favorite).map((p) => pokemonView(p, values)),
        },
        rules: {
            maxPokemons: DOMAIN.maxPokemons, stakeRatio: DOMAIN.stakeRatio, restHours: DOMAIN.restMs / 3600000,
            cooldownMinutes: DOMAIN.cooldownMs / 60000, reserveMinutes: DOMAIN.reserveMs / 60000,
            personalities: DOMAIN.personalities.map((key) => ({ key, label: PERSONALITIES[key]?.label || key })),
        },
    };
};

/** Reinicio de partida: sus defensores desaparecen con el resto de sus pokemon y sus gimnasios quedan libres. */
export const releaseDomainsOf = async (userId) => {
    const domains = await GymDomain.find({ owner: userId }, { pokemons: 1 }).lean();
    const ids = domains.flatMap((d) => d.pokemons || []);
    if (ids.length) await Pokemon.deleteMany({ _id: { $in: ids }, owner: userId });
    await GymDomain.updateMany({ owner: userId }, { $set: { owner: null, username: null, pokemons: [], stakes: [], since: null, reservedUntil: null, defenses: 0 } });
    await User.updateOne({ _id: userId }, { $set: { guardian: null } });
};

/**
 * Clasificación de guardianes: gimnasios que defiende ahora, retos defendidos, gimnasios conquistados y
 * récord de días defendiendo uno (el reinado en curso también cuenta). Solo quien ha hecho algo.
 */
export const guardiansBoard = async (now = new Date()) => {
    const [domains, gyms] = await Promise.all([
        GymDomain.find({ owner: { $ne: null }, 'pokemons.0': { $exists: true } }, { gym: 1, owner: 1, since: 1, defenses: 1 }).lean(),
        Gym.find({}, { name: 1, league: 1 }).lean(),
    ]);
    const ownerIds = [...new Set(domains.map((d) => String(d.owner)))];
    const users = await User.find({ $or: [{ _id: { $in: ownerIds } }, { 'domain.stats': { $exists: true } }] },
        { username: 1, appearance: 1, title: 1, guardian: 1, domain: 1 }).lean();
    const rows = users.map((u) => {
        const mine = domains.filter((d) => sameId(d.owner, u._id));
        const stats = u.domain?.stats || {};
        const current = Math.max(0, ...mine.map((d) => (d.since ? daysOf(now - new Date(d.since)) : 0)));
        return {
            username: u.username,
            ...publicStyle(u),
            held: mine.length,
            gyms: mine.map((d) => gyms.find((g) => sameId(g._id, d.gym))?.name).filter(Boolean),
            defenses: stats.defenses || 0,
            conquests: stats.conquests || 0,
            longest: Math.max(stats.longest || 0, current),
        };
    }).filter((r) => r.held || r.defenses || r.conquests || r.longest);
    rows.sort((a, b) => b.held - a.held || b.defenses - a.defenses || b.longest - a.longest || b.conquests - a.conquests
        || a.username.localeCompare(b.username));
    return rows.slice(0, 50).map((row, i) => ({ position: i + 1, ...row }));
};

/** Marca las noticias como vistas. */
export const markNewsSeen = async (user, now = new Date()) => {
    await User.updateOne({ _id: user._id }, { $set: { 'domain.newsSeenAt': now } });
};

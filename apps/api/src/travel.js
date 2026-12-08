/**
 * Viajes entre regiones (contenido en content/travel.js).
 *   user.travel = {
 *     visited:  [regiones]            a las que ya has ido (la de inicio, de entrada)
 *     hubs:     [zonas]               estaciones y puertos a los que has llegado
 *     passes:   [líneas]              pases: viajes gratis en esa línea
 *     offers:   [{ key, from, to }]   ganchos que te ofrecen ahora
 *     declined: [{ key, from, to }]   ganchos que no aceptaste (se recuerdan al llegar a esa región)
 *     trips:    [{ key, from, to, date }]  primeros viajes a cada región
 *   }
 *
 * - Toca elegir región nueva cuando eres campeón de todas las que has visitado y quedan otras: se te ofrecen
 *   ganchos (uno hacia cada región que falta o, si solo falta una, dos distintos hacia ella). Al aceptar uno
 *   viajas al momento, estés donde estés, y llegas a la primera zona de la región.
 * - Las líneas solo van a regiones visitadas, y se cogen en su parada. Se llega a la parada de la otra región
 *   si ya la has alcanzado o eres campeón de esa región (si no, a su primera zona: solo pasa en partidas de
 *   antes de los viajes). El primer viaje en cada línea se paga y da su pase.
 * - Partidas de antes de los viajes con alguna Liga ganada: podían ir a todas, y siguen pudiendo (en línea).
 */
import HttpError from './utils/httpError.js';
import { LINES, MODES, TICKET_PRICE, WORKERS, CONTRASTS, HOOKS } from '../content/travel.js';
import { REGIONS, startRegion, userRegion, championRegions, isChampionOf, regionBadges } from './regions.js';
import { giverOf } from './errands.js';
import { RIVALS } from '../content/rivals.js';
import { RIVAL_SPRITES } from '../content/appearances.js';
import { addMoney } from './economy.js';

const uniq = (list) => [...new Set(list.filter(Boolean))];
const regionName = (key) => REGIONS[key]?.name || key;

/** Prepara user.travel (partidas nuevas y de antes). Devuelve true si ha cambiado. No guarda. */
export const ensureTravel = (user) => {
    if (Array.isArray(user.travel?.visited)) return false;
    const champions = championRegions(user);
    const visited = champions.length > 0
        ? Object.keys(REGIONS)
        : uniq([user.startRegion && startRegion(user), user.region && userRegion(user),
            ...Object.keys(REGIONS).filter((r) => regionBadges(user, r) > 0)]);
    user.travel = { visited: visited.length ? visited : [startRegion(user)], hubs: [], passes: [], offers: [], declined: [], trips: [] };
    user.markModified?.('travel');
    return true;
};

const travelOf = (user) => {
    ensureTravel(user);
    return user.travel;
};
const save = (user, patch) => {
    user.travel = { ...travelOf(user), ...patch };
    user.markModified?.('travel');
};

export const visitedRegions = (user) => travelOf(user).visited.filter((r) => REGIONS[r]);
export const hasVisited = (user, region) => visitedRegions(user).includes(region);

// --- Líneas ---------------------------------------------------------------------------------------------

/** La línea entre dos regiones (o null). */
export const lineBetween = (a, b) => LINES.find((l) => l.stops[a] && l.stops[b]) || null;
/** Medio con el que se va de una región a otra (para la animación del primer viaje). */
export const modeBetween = (a, b) => lineBetween(a, b)?.mode || 'ferry';

/** Paradas que hay en esa zona: [{ line, region, to }] (region: la de la zona; to: la otra). */
export const stopsAt = (zoneName) => LINES.flatMap((line) => Object.entries(line.stops)
    .filter(([, zone]) => zone === zoneName)
    .map(([region]) => ({ line, region, to: Object.keys(line.stops).find((r) => r !== region) })));

/** ¿Es la zona una estación o un puerto? */
export const isHub = (zoneName) => stopsAt(zoneName).length > 0;

/** Al entrar en una zona: si tiene parada, la apunta. Devuelve true si es nueva. No guarda. */
export const reachZone = (user, zoneName) => {
    if (!isHub(zoneName) || travelOf(user).hubs.includes(zoneName)) return false;
    save(user, { hubs: [...travelOf(user).hubs, zoneName] });
    return true;
};

/** Parada de llegada de una línea, si se puede llegar a ella (o null: a la primera zona de la región). */
export const arrivalStop = (user, line, to) => {
    const stop = line.stops[to];
    return isChampionOf(user, to) || travelOf(user).hubs.includes(stop) ? stop : null;
};

/** Quién te ofrece un gancho: { name, sprite }. */
const speakerOf = (user, hook, from) => {
    if (hook.speaker === 'giver') return giverOf(user, from) || { name: 'Un vecino', sprite: 'pokefan' };
    if (hook.speaker === 'rival') {
        const data = RIVALS[user.rival?.key];
        return data ? { name: data.name, sprite: RIVAL_SPRITES[data.name] || null } : null;
    }
    return hook.speaker;
};

/**
 * Las líneas de la zona en la que está: [{ key, name, mode, place, to, toName, open, price, pass, worker, lines }].
 * `ready`: regiones que tienen zonas. Cerrada: la región de destino aún no la has visitado (o no está lista);
 * entonces `lines` es lo que dice quien trabaja allí (y la pista, si tienes un gancho hacia esa región).
 */
export const linesHere = (user, ready = new Set(Object.keys(REGIONS))) => {
    const here = userRegion(user);
    return stopsAt(user.zone).filter((s) => s.region === here).map(({ line, to }) => {
        const open = hasVisited(user, to) && ready.has(to);
        const pass = travelOf(user).passes.includes(line.key);
        const worker = WORKERS[line.mode];
        const base = {
            key: line.key, name: line.name, mode: line.mode, place: MODES[line.mode].place, to, toName: regionName(to),
            open, pass, price: pass ? 0 : TICKET_PRICE[line.mode], worker: { name: worker.name, sprite: worker.sprite },
        };
        if (open) return { ...base, lines: [] };
        const offer = travelOf(user).offers.find((o) => o.to === to);
        const hook = offer && HOOKS.find((h) => h.key === offer.key);
        const giver = hook && speakerOf(user, hook, offer.from);
        const say = (text) => ({ speaker: worker.name, sprite: worker.sprite,
            text: text.replaceAll('{to}', regionName(to)).replaceAll('{giver}', giver?.name || '') });
        return { ...base, lines: [say(worker.closed), ...(giver ? [say(worker.hint)] : [])] };
    });
};

/**
 * Comprueba y cobra un viaje en línea. Devuelve { line, to, stop, mode, paid } (stop: zona de llegada o null =
 * la primera de la región). No cambia de zona ni guarda: eso lo hace la ruta, que sabe las zonas.
 */
export const takeLine = (user, key, ready = new Set(Object.keys(REGIONS))) => {
    const view = linesHere(user, ready).find((l) => l.key === key);
    if (!view) throw new HttpError(409, 'Esa línea no sale de aquí');
    if (!view.open) throw new HttpError(409, `La línea a ${view.toName} está cortada`);
    if ((user.money || 0) < view.price) throw new HttpError(409, `El billete cuesta ${view.price} monedas y no te llega`);
    const line = LINES.find((l) => l.key === key);
    if (view.price > 0) {
        addMoney(user, -view.price, 'travel');
        save(user, { passes: uniq([...travelOf(user).passes, key]) });
    }
    return { line, to: view.to, stop: arrivalStop(user, line, view.to), mode: line.mode, paid: view.price };
};

/** Tras llegar en línea: la región actual y la parada (si se llegó a ella). No guarda. */
export const arrive = (user, to, zoneName) => {
    user.region = to;
    user.zone = zoneName;
    save(user, { visited: uniq([...travelOf(user).visited, to]) });
    reachZone(user, zoneName);
};

// --- Ganchos --------------------------------------------------------------------------------------------

/** ¿Toca elegir región nueva? Eres campeón de todas las visitadas y quedan otras. */
export const choosingRegion = (user) => {
    const visited = visitedRegions(user);
    const left = Object.keys(REGIONS).filter((r) => !visited.includes(r));
    return left.length > 0 && visited.every((r) => isChampionOf(user, r)) ? left : [];
};

const pick = (list, random) => list.splice(Math.floor(random() * list.length), 1)[0];

/**
 * Reparte los ganchos si toca elegir y aún no los tiene (sin repetir los que ya usó ni el del rival si no
 * tiene). Devuelve true si ha cambiado. No guarda.
 */
export const ensureOffers = (user, random = Math.random) => {
    const left = choosingRegion(user);
    const travel = travelOf(user);
    if (left.length === 0) {
        if (travel.offers.length === 0) return false;
        save(user, { offers: [] });
        return true;
    }
    if (travel.offers.some((o) => left.includes(o.to))) return false;
    const used = new Set(travel.trips.map((t) => t.key));
    const pool = HOOKS.filter((h) => !used.has(h.key) && (h.speaker !== 'rival' || RIVALS[user.rival?.key]));
    const from = championRegions(user).at(-1) || userRegion(user);
    const targets = left.length === 1 ? [left[0], left[0]] : left;
    const offers = targets.map((to) => ({ key: pick(pool.length ? pool : [...HOOKS], random).key, from, to }));
    save(user, { offers });
    return true;
};

const fill = (text, { user, from, to, speaker, ride }) => String(text || '')
    .replaceAll('{player}', user.username || '')
    .replaceAll('{from}', regionName(from))
    .replaceAll('{to}', regionName(to))
    .replaceAll('{speaker}', speaker?.name || '')
    .replaceAll('{ride}', ride || '');

const hookContext = (user, offer) => {
    const hook = HOOKS.find((h) => h.key === offer.key);
    if (!hook) return null;
    const mode = modeBetween(offer.from, offer.to);
    return { hook, mode, user, from: offer.from, to: offer.to, speaker: speakerOf(user, hook, offer.from), ride: hook.ride?.[mode] };
};

const linesOf = (pairs, ctx) => pairs.map(([who, text]) => (who === 'speaker' && ctx.speaker
    ? { speaker: ctx.speaker.name, sprite: ctx.speaker.sprite, text: fill(text, ctx) }
    : { speaker: null, text: fill(text, ctx) }));

/** Lo que ve el cliente: los ganchos que te ofrecen [{ id, key, to, toName, title, from, sprite, mode, lines }]. */
export const hooksView = (user) => travelOf(user).offers.map((offer, index) => {
    const ctx = hookContext(user, offer);
    if (!ctx) return null;
    return {
        id: `${offer.key}-${offer.to}-${index}`, key: offer.key, to: offer.to, toName: regionName(offer.to),
        title: fill(ctx.hook.title, ctx), from: ctx.speaker?.name || '', sprite: ctx.speaker?.sprite || null,
        mode: ctx.mode, lines: linesOf(ctx.hook.offer, ctx),
    };
}).filter(Boolean);

/**
 * Aceptar un gancho: viajas a la primera zona (`firstZone`) de su región. Devuelve el viaje
 * { mode, from, to, fromName, toName, title, lines }. No guarda.
 */
export const acceptHook = (user, key, to, firstZone) => {
    const travel = travelOf(user);
    const offer = travel.offers.find((o) => o.key === key && o.to === to);
    if (!offer) throw new HttpError(409, 'Nadie te ha propuesto ese viaje');
    if (!firstZone) throw new HttpError(409, 'Esa región todavía no está preparada');
    const ctx = hookContext(user, offer);
    const from = userRegion(user);
    // Los que no aceptas hacia otras regiones se recuerdan al llegar a ellas; los de esta, se olvidan
    const declined = [...(travel.declined || []).filter((d) => d.to !== to),
        ...travel.offers.filter((o) => o !== offer && o.to !== to)];
    const echoes = (travel.declined || []).filter((d) => d.to === to).map((d) => hookContext(user, d)).filter(Boolean);
    save(user, {
        offers: [], declined,
        trips: [...travel.trips, { key, from: offer.from, to, date: new Date() }],
    });
    arrive(user, to, firstZone);
    const contrast = CONTRASTS[to]?.[offer.from];
    return {
        mode: ctx.mode, from: offer.from, to, fromName: regionName(from), toName: regionName(to), title: fill(ctx.hook.title, ctx),
        lines: [
            ...(contrast ? [{ speaker: null, text: contrast }] : []),
            ...linesOf(ctx.hook.arrival, ctx),
            ...echoes.map((e) => ({ speaker: null, text: fill(e.hook.echo, e) })),
        ],
    };
};

/** Lo que el trabajador o la llegada en línea cuentan: un par de frases. */
export const lineArrivalLines = (from, to, mode) => [
    { speaker: null, text: `El ${MODES[mode].name} llega a ${regionName(to)}. ${CONTRASTS[to]?.[from] || ''}`.trim() },
];

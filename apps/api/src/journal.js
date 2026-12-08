/**
 * Diario del jugador: rumores y correo.
 *
 * Rumores: al explorar, alguien te cuenta que ha visto un pokemon poco común (o que solo sale de día o de
 * noche) en la zona. Queda apuntado en el Diario y en la Pokédex; mientras no lo veas, en esa zona (y a esa
 * hora, si la dijo) sale bastante más (RUMOR_BOOST). Al verlo en estado salvaje ahí, el rumor se confirma.
 *   user.rumors = [{ id, species, speciesId, sprite, zone, time: 'day' | 'night' | null, from, fromSprite, text, date, found }]
 *
 * Correo: cartas que llegan cuando pasa algo (medallas, Ligas, leyendas...; contenido en content/mail.js).
 * Se comprueban al consultar el Diario (syncMail): las que ya tocan y no tenías, llegan. Al abrir una se
 * marca como leída y se recogen sus adjuntos.
 *   user.mail = [{ id, from, sprite, subject, body, items, date, read, claimed }]
 */
import { randomUUID } from 'node:crypto';
import HttpError from './utils/httpError.js';
import { spawnTable, rarityAt, TIMES, RUMOR_BOOST } from './spawns.js';
import { getItem, addItems, countOf, MAX_ITEM_STACK } from './items.js';
import { MAIL, RIVAL_LETTERS } from '../content/mail.js';
import { RIVALS } from '../content/rivals.js';
import { LEGENDARIES } from '../content/legendaries.js';
import { REGIONS } from '../content/regions.js';
import { RIVAL_SPRITES } from '../content/appearances.js';
import { startRegion, regionBadges, isChampionOf, championRegions } from './regions.js';
import { errandsView } from './errands.js';
import { diaryView, diaryComplete, finaleDone } from './explorer.js';

// ---------------------------------------------------------------------------
// Rumores
// ---------------------------------------------------------------------------

export { RUMOR_BOOST };
/** Rumores sin confirmar como mucho en una misma zona. */
export const MAX_ZONE_RUMORS = 2;
/** Rumores que se guardan (los confirmados más viejos se borran antes). */
const MAX_RUMORS = 40;

const UNCOMMON = new Set(['uncommon', 'rare', 'very-rare']);
const WEIGHT = { common: 1, uncommon: 2, rare: 3, 'very-rare': 3 };

export const pendingRumors = (user) => (user.rumors || []).filter((r) => !r.found);

/** Hora de la que habla el rumor: si solo sale entonces, o sale bastante más entonces. */
const rumorTime = (entry, times) => {
    if (times.length === 1) return times[0];
    if (entry.timeProfile === 'more-day') return 'day';
    if (entry.timeProfile === 'more-night') return 'night';
    return null;
};

/**
 * Especies de la tabla de la zona de las que merece la pena un rumor: [{ entry, time, weight }].
 * Las poco comunes o que solo salen de día o de noche, que no hayas visto ahí (a esa hora) y sin rumor pendiente.
 */
export const rumorCandidates = (user, zone, table) => {
    const pending = new Set(pendingRumors(user).map((r) => `${r.speciesId}|${r.zone}`));
    const seen = new Set((user.seenPokemons || []).map(Number));
    return table
        .filter((e) => !e.event && e.rarity !== 'legendary' && !pending.has(`${e.id}|${zone}`))
        .map((entry) => {
            const times = TIMES.filter((t) => rarityAt(entry, t) !== 'none');
            if (times.length === 0) return null;
            const tiers = times.map((t) => rarityAt(entry, t));
            const rare = tiers.some((t) => UNCOMMON.has(t));
            if (!rare && times.length > 1) return null;
            const time = rumorTime(entry, times);
            const seenHere = user.seenAt?.[String(entry.id)]?.[zone] || [];
            if (time ? seenHere.includes(time) : seenHere.length > 0) return null;
            const weight = Math.max(...tiers.map((t) => WEIGHT[t] ?? 1)) * (seen.has(entry.id) ? 1 : 2);
            return { entry, time, weight };
        })
        .filter(Boolean);
};

const cap = (name) => String(name || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const pickOne = (list, random) => list[Math.floor(random() * list.length)];

/** Lo que te cuentan, según la hora de la que hablan. */
const RUMOR_LINES = {
    day: [
        'Esta mañana he visto un {species} por aquí. Creo que solo sale de día.',
        '¿Te lo puedes creer? He visto un {species} a plena luz del día, aquí mismo.',
        'Si vienes de día, busca bien: yo he visto un {species} rondando por la zona.',
    ],
    night: [
        'Anoche vi un {species} por esta zona. Parece que solo sale de noche.',
        'De noche, por aquí, se ve a veces un {species}. Yo lo vi ayer, cuando ya no había nadie.',
        'No te lo vas a creer, pero anoche un {species} me miraba desde la oscuridad. Aquí mismo.',
    ],
    any: [
        'He visto un {species} por aquí. ¡No se ve todos los días!',
        '¿Sabías que por esta zona hay {species}? Yo vi uno, pero se me escapó.',
        'Llevo días buscando un {species} por aquí. Lo vi una vez y desde entonces nada. ¡A ver si tienes más suerte!',
    ],
};

/**
 * Inventa un rumor en la zona del jugador (o null si no hay de qué). `person`: quién lo cuenta
 * ({ name, sprite }, ver personFor en explore.js). Lo apunta en el usuario (no guarda).
 */
export const makeRumor = async (user, person, random = Math.random, { table = null } = {}) => {
    const zone = user.zone;
    if (!zone) return null;
    if (pendingRumors(user).filter((r) => r.zone === zone).length >= MAX_ZONE_RUMORS) return null;
    const candidates = rumorCandidates(user, zone, table || await spawnTable(zone));
    if (candidates.length === 0) return null;
    const total = candidates.reduce((sum, c) => sum + c.weight, 0);
    let roll = random() * total;
    const chosen = candidates.find((c) => (roll -= c.weight) < 0) || candidates.at(-1);
    const { entry, time } = chosen;
    const rumor = {
        id: randomUUID(), species: entry.name, speciesId: entry.id, sprite: entry.sprite || null, zone, time,
        from: person.name, fromSprite: person.sprite || null,
        text: pickOne(RUMOR_LINES[time || 'any'], random).replace('{species}', cap(entry.name)),
        date: new Date(), found: null,
    };
    return addRumor(user, rumor);
};

/** Apunta un rumor en el Diario (los confirmados más viejos dejan sitio). No guarda. */
export const addRumor = (user, rumor) => {
    let list = [...(user.rumors || []), rumor];
    while (list.length > MAX_RUMORS) {
        const oldest = list.findIndex((r) => r.found);
        list.splice(oldest >= 0 ? oldest : 0, 1);
    }
    user.rumors = list;
    user.markModified?.('rumors');
    return rumor;
};

/** Especies con rumor pendiente en la zona del jugador a esta hora (salen RUMOR_BOOST veces más). */
export const rumorSpeciesHere = (user, time) => pendingRumors(user)
    .filter((r) => r.zone === user.zone && (!r.time || r.time === time))
    .map((r) => r.species);

/** Al ver una especie en estado salvaje en una zona: confirma sus rumores de ahí. Devuelve los confirmados. */
export const confirmRumors = (user, speciesId, zone, now = new Date()) => {
    const id = Number(speciesId);
    const confirmed = [];
    const list = (user.rumors || []).map((r) => {
        if (r.found || Number(r.speciesId) !== id || r.zone !== zone) return r;
        const done = { ...r, found: now };
        confirmed.push(done);
        return done;
    });
    if (confirmed.length > 0) {
        user.rumors = list;
        user.markModified?.('rumors');
    }
    return confirmed;
};

// ---------------------------------------------------------------------------
// Correo
// ---------------------------------------------------------------------------

const legendIds = new Set(LEGENDARIES.map((l) => Number(l.speciesId)));

/** Lo que las cartas pueden consultar del jugador. */
const helpers = {
    // La región en la que está (user.region; sin valor, nunca ha viajado), la de inicio, o donde ya tiene medallas o la Liga
    visited: (user, region) => region === startRegion(user) || region === user.region
        || regionBadges(user, region) > 0 || isChampionOf(user, region),
    regionBadges,
    isChampionOf,
    championCount: (user) => championRegions(user).length,
    diaryComplete,
    finaleDone,
    legendsCaught: (user) => (user.capturedPokemons || []).map(Number).filter((id) => legendIds.has(id)).length,
    rival: (user) => {
        const data = RIVALS[user.rival?.key];
        return data ? { name: data.name, sprite: RIVAL_SPRITES[data.name] || null } : null;
    },
    rivalLetter: (user, n) => RIVAL_LETTERS[user.rival?.key]?.[n] || { subject: '', body: '' },
};

const fill = (text, user, region) => String(text || '')
    .replaceAll('{player}', user.username || '')
    .replaceAll('{rival}', helpers.rival(user)?.name || 'tu rival')
    .replaceAll('{region}', REGIONS[region]?.name || '');

/** Cartas que le tocan ahora: [{ id, from, sprite, subject, body, items }] (las de cada región, por separado). */
export const dueLetters = (user) => {
    const letters = [];
    for (const def of MAIL) {
        const regions = def.perRegion ? Object.keys(REGIONS) : [null];
        for (const region of regions) {
            if (!def.when(user, helpers, region)) continue;
            const first = region ? region === startRegion(user) : false;
            const from = def.from(region, user, helpers) || {};
            const subject = typeof def.subject === 'function' ? def.subject(user, helpers) : def.subject;
            letters.push({
                id: region ? `${def.id}-${region}` : def.id,
                from: from.name || '', sprite: from.sprite || null,
                subject: fill(subject, user, region),
                body: fill(def.body(region, first, helpers, user), user, region),
                items: def.items(region, first) || [],
            });
        }
    }
    return letters.filter((l) => l.subject && l.body);
};

/** Entrega las cartas que ya tocan y no tenía. Devuelve las nuevas (no guarda). */
export const syncMail = (user, now = new Date()) => {
    const have = new Set((user.mail || []).map((m) => m.id));
    const fresh = dueLetters(user).filter((l) => !have.has(l.id))
        .map((l, i) => ({ ...l, date: new Date(now.getTime() + i), read: false, claimed: l.items.length === 0 }));
    if (fresh.length > 0) {
        user.mail = [...(user.mail || []), ...fresh];
        user.markModified?.('mail');
    }
    return fresh;
};

/** Abre una carta: queda leída y se recogen sus adjuntos (lo que no cabe en la mochila se pierde). No guarda. */
export const openMail = (user, id) => {
    const letter = (user.mail || []).find((m) => m.id === id);
    if (!letter) throw new HttpError(404, 'Esa carta no existe');
    const received = [];
    if (!letter.claimed) {
        for (const { item, quantity } of letter.items || []) {
            let catalog;
            try { catalog = getItem(item); } catch { continue; }
            const room = Math.max(0, MAX_ITEM_STACK - countOf(user, item));
            if (room > 0) addItems(user, item, Math.min(room, quantity));
            received.push({ item, name: catalog.name, quantity });
        }
    }
    user.mail = user.mail.map((m) => (m.id === id ? { ...m, read: true, claimed: true } : m));
    user.markModified?.('mail');
    return { letter: { ...letter, read: true, claimed: true }, received };
};

/** Lo que ve el cliente: rumores (los pendientes primero), cartas (las nuevas primero), las sin leer, los encargos y el diario del explorador. */
export const journalView = (user) => {
    const byDate = (a, b) => new Date(b.date) - new Date(a.date);
    const rumors = [...(user.rumors || [])].sort((a, b) => Boolean(a.found) - Boolean(b.found) || byDate(a, b));
    const mail = [...(user.mail || [])].sort(byDate);
    const story = diaryView(user);
    return { rumors, mail, errands: errandsView(user), story, unread: mail.filter((m) => !m.read).length, newPages: story.unseen, pendingRumors: rumors.filter((r) => !r.found).length };
};

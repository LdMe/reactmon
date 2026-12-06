/**
 * Explorar la zona: casi siempre sale un pokemon salvaje, pero a veces pasa otra cosa.
 *   find-item  encuentras objetos (según tu nivel máximo, mejores cuanto más avanzas)
 *   find-money encuentras dinero
 *   healer     alguien cura a tu equipo (solo si lo necesita)
 *   gift       un entrenador te regala algo mejor
 *   trail      un rastro: los siguientes encuentros en esta zona son más raros (y algo más shiny)
 * Los hallazgos (objetos, dinero y regalos) tienen un máximo al día para que no compense
 * explorar sin parar en vez de jugar. Probabilidad y máximo en Ajustes (explore).
 */
import Pokemon from './models/pokemon.js';
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import { getItem, addItems, countOf, MAX_ITEM_STACK } from './items.js';
import { addMoney } from './economy.js';

export const TRAIL_ENCOUNTERS = 3;

/** [objeto, mínimo, máximo, peso] por tramo de nivel máximo del jugador. */
const FINDS = {
    low: [['potion', 1, 2, 10], ['poke-ball', 1, 3, 10], ['antidote', 1, 1, 4], ['paralyze-heal', 1, 1, 4], ['awakening', 1, 1, 3], ['super-potion', 1, 1, 3], ['great-ball', 1, 1, 2], ['oran-berry', 1, 2, 5]],
    mid: [['super-potion', 1, 2, 10], ['great-ball', 1, 2, 10], ['full-heal', 1, 1, 5], ['revive', 1, 1, 4], ['elixir', 1, 1, 3], ['hyper-potion', 1, 1, 2], ['ultra-ball', 1, 1, 2], ['heart-scale', 1, 1, 1], ['sitrus-berry', 1, 1, 4], ['lum-berry', 1, 1, 2]],
    high: [['hyper-potion', 1, 2, 10], ['ultra-ball', 1, 2, 10], ['revive', 1, 2, 6], ['full-heal', 1, 2, 4], ['max-elixir', 1, 1, 3], ['heart-scale', 1, 1, 2], ['tm-rock-slide', 1, 1, 1], ['tm-brick-break', 1, 1, 1], ['sitrus-berry', 1, 2, 4], ['leftovers', 1, 1, 1]],
};
/** Regalos de entrenadores: un tramo por encima, y alguna MT. */
const GIFTS = {
    low: [['super-potion', 2, 3, 10], ['great-ball', 2, 3, 10], ['heart-scale', 1, 1, 2], ['tm-water-pulse', 1, 1, 1], ['tm-bullet-seed', 1, 1, 1]],
    mid: [['hyper-potion', 1, 2, 10], ['ultra-ball', 2, 3, 10], ['revive', 2, 2, 5], ['heart-scale', 1, 1, 3], ['tm-dig', 1, 1, 1], ['tm-aerial-ace', 1, 1, 1]],
    high: [['ultra-ball', 3, 5, 10], ['max-elixir', 1, 2, 6], ['revive', 2, 3, 6], ['heart-scale', 1, 2, 4], ['tm-iron-tail', 1, 1, 1], ['tm-body-slam', 1, 1, 1]],
};
const GIVERS = [
    ['Excursionista', 'Llevo demasiado peso en la mochila. ¡Toma, para ti!'],
    ['Abuela', 'Ay, qué pokemon tan bien cuidados. Toma esto, que a mí ya no me hace falta.'],
    ['Investigador', 'Estoy estudiando a los entrenadores de la zona. Gracias por tu ayuda, acepta esto.'],
    ['Niña', '¡Tus pokemon son chulísimos! ¡Te regalo esto!'],
    ['Entrenador veterano', 'Me recuerdas a mí cuando empezaba. Te servirá más a ti que a mí.'],
];
const HEALERS = [
    'Una enfermera de paso cura a tus pokemon. «¡Cuídalos mucho!»',
    'Encuentras un manantial de agua clara. Tus pokemon beben y se recuperan del todo.',
    'Un criador te invita a descansar en su cabaña. Tu equipo se recupera por completo.',
];

const tierFor = (user) => ((user.maxLevel || 10) < 25 ? 'low' : (user.maxLevel || 10) < 45 ? 'mid' : 'high');
const today = () => new Date().toISOString().slice(0, 10);
const weighted = (list, random, weightOf = (x) => x.at(-1)) => {
    const total = list.reduce((sum, x) => sum + weightOf(x), 0);
    let roll = random() * total;
    for (const x of list) {
        roll -= weightOf(x);
        if (roll < 0) return x;
    }
    return list.at(-1);
};

/** Ajustes de explorar (Ajustes > explore): probabilidad de evento y hallazgos máximos al día. */
export const exploreSettings = () => ({ chance: 0.25, dailyFinds: 15, ...(getSettings().explore || {}) });

/** Hallazgos que lleva hoy (se reinician cada día). */
const findsToday = (user) => (user.explore?.date === today() ? user.explore.finds || 0 : 0);
const countFind = (user) => {
    user.explore = { date: today(), finds: findsToday(user) + 1 };
    user.markModified?.('explore');
};

/** Da `quantity` de `item` (lo que no cabe se pierde). Devuelve el evento. */
const giveItem = (user, [item, min, max], random, type) => {
    const quantity = min + Math.floor(random() * (max - min + 1));
    const room = Math.max(0, MAX_ITEM_STACK - countOf(user, item));
    if (room > 0) addItems(user, item, Math.min(room, quantity));
    return { type, item, name: getItem(item).name, quantity };
};

/**
 * Un paso de exploración. Devuelve { kind: 'battle' } (el cliente empieza el combate salvaje)
 * o { kind: 'event', event }. No guarda el usuario (lo hace quien llama).
 */
export const exploreStep = async (user, team, random = Math.random) => {
    if (!team.some((p) => p.hp > 0)) throw new HttpError(409, 'Tus pokemons están debilitados');
    const { chance, dailyFinds } = exploreSettings();
    if (random() >= chance) return { kind: 'battle' };

    const canFind = findsToday(user) < dailyFinds;
    const hurt = team.some((p) => p.hp < p.maxHp || p.status);
    const trailHere = user.trail?.zone === user.zone && user.trail?.left > 0;
    const options = [
        canFind && ['find-item', 40],
        canFind && ['find-money', 15],
        canFind && ['gift', 10],
        hurt && ['healer', 15],
        !trailHere && ['trail', 20],
    ].filter(Boolean);
    if (options.length === 0) return { kind: 'battle' };
    const [type] = weighted(options, random);
    const tier = tierFor(user);

    let event;
    if (type === 'find-item') {
        event = giveItem(user, weighted(FINDS[tier], random), random, 'find-item');
        countFind(user);
    } else if (type === 'find-money') {
        const amount = Math.round((user.maxLevel || 10) * 15 * (1 + random()));
        addMoney(user, amount, 'explore');
        event = { type: 'find-money', amount, total: user.money };
        countFind(user);
    } else if (type === 'gift') {
        const [giver, text] = GIVERS[Math.floor(random() * GIVERS.length)];
        event = { ...giveItem(user, weighted(GIFTS[tier], random), random, 'gift'), giver, text };
        countFind(user);
    } else if (type === 'healer') {
        await Pokemon.updateMany({ _id: { $in: team.map((p) => p._id) } }, { $set: { status: null, sleepTurns: 0, movePp: {} } });
        await Promise.all(team.map((p) => Pokemon.updateOne({ _id: p._id }, { $set: { hp: p.maxHp } })));
        event = { type: 'healer', text: HEALERS[Math.floor(random() * HEALERS.length)] };
    } else {
        user.trail = { zone: user.zone, left: TRAIL_ENCOUNTERS };
        user.markModified?.('trail');
        event = { type: 'trail', left: TRAIL_ENCOUNTERS };
    }
    return { kind: 'event', event };
};

/**
 * Al empezar un combate salvaje: si hay un Cebo activo en esta zona, gasta un encuentro y devuelve
 * su tipo (salen muchos más de ese tipo); si no, null. No guarda el usuario.
 */
export const useLure = (user) => {
    if (user.lure?.zone !== user.zone || !(user.lure?.left > 0)) return null;
    const { type } = user.lure;
    const left = user.lure.left - 1;
    user.lure = left > 0 ? { ...user.lure, left } : null;
    user.markModified?.('lure');
    return type;
};

/**
 * Al empezar un combate salvaje: si hay un rastro activo en esta zona, gasta un encuentro
 * y devuelve true (ese salvaje sale con más rareza). No guarda el usuario.
 */
export const useTrail = (user) => {
    if (user.trail?.zone !== user.zone || !(user.trail?.left > 0)) return false;
    const left = user.trail.left - 1;
    user.trail = left > 0 ? { zone: user.zone, left } : null;
    user.markModified?.('trail');
    return true;
};

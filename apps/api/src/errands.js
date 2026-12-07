/**
 * Encargos (contenido en content/errands.js): alguien te pide algo en una zona y lo vas haciendo paso a paso.
 *   user.errands = { [id]: { step, since, done } }  (step: paso en el que vas; done: fecha al terminar)
 *
 * - Te lo ofrecen al estar en su zona, si ya hiciste el anterior del personaje (`after`) y tienes las
 *   medallas de esa región (`minBadges`). Lo aceptas o no.
 * - Cada paso se hace en su zona: hablar con alguien o enseñarle un pokemon de un tipo (needs.types).
 * - Al acabar, premios según el acto de la región (actRewards).
 * Ver también secrets.js (secretos de las zonas), que comparte helperFor y giveRewards.
 */
import HttpError from './utils/httpError.js';
import { ERRANDS } from '../content/errands.js';
import { regionOfZoneName, regionBadges, regionAct, actRewards } from './regions.js';
import { getItem, addItems, countOf, MAX_ITEM_STACK } from './items.js';
import { addMoney } from './economy.js';
import { TYPE_LABELS } from './missions.js';

const cap = (name) => String(name || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const typesOf = (pokemon) => (pokemon.types || []).map((t) => t?.name ?? t);

/** «de tipo Agua» / «de tipo Bicho o Planta». */
export const typesLabel = (types = []) => {
    const names = types.map((t) => cap(TYPE_LABELS[t] || t));
    return `de tipo ${names.length > 1 ? `${names.slice(0, -1).join(', ')} o ${names.at(-1)}` : names[0]}`;
};

/** El primero del equipo que tiene alguno de esos tipos (o null). */
export const helperFor = (team, types = []) => team.find((p) => typesOf(p).some((t) => types.includes(t))) || null;

/** Da dinero y objetos de un premio (lo que no cabe en la mochila se pierde). Devuelve lo dado. */
export const giveRewards = (user, { money = 0, items = [] }, source) => {
    if (money > 0) addMoney(user, money, source);
    const given = [];
    for (const { item, quantity } of items) {
        let catalog;
        try { catalog = getItem(item); } catch { continue; }
        const room = Math.max(0, MAX_ITEM_STACK - countOf(user, item));
        if (room > 0) addItems(user, item, Math.min(room, quantity));
        given.push({ item, name: catalog.name, quantity });
    }
    return { money, items: given };
};

export const errandById = (id) => ERRANDS.find((e) => e.id === id) || null;
const stateOf = (user, errand) => user.errands?.[errand.id] || null;
const isDone = (user, id) => Boolean(user.errands?.[id]?.done);
const regionOf = (errand) => regionOfZoneName(errand.zone);

const fill = (text, user, pokemon = null) => String(text || '')
    .replaceAll('{player}', user.username || '')
    .replaceAll('{pokemon}', pokemon ? cap(pokemon.name) : 'tu pokemon');

/** Encargos que te pueden pedir aquí ahora. */
export const offersHere = (user) => ERRANDS.filter((e) => e.zone === user.zone && !stateOf(user, e)
    && (!e.after || isDone(user, e.after)) && regionBadges(user, regionOf(e)) >= (e.minBadges || 0));

/** Encargos en marcha cuyo paso toca hacer en esta zona. */
export const stepsHere = (user) => ERRANDS.filter((e) => {
    const state = stateOf(user, e);
    return state && !state.done && e.steps[state.step]?.zone === user.zone;
});

const offerText = (user, errand) => {
    const again = errand.series && errand.offerAgain
        && ERRANDS.some((e) => e.series === errand.series && e.id !== errand.id && isDone(user, e.id));
    return fill(again ? errand.offerAgain : errand.offer, user);
};

/** Lo que ve el cliente en la zona: lo que te ofrecen y los pasos que puedes hacer aquí (y si puedes). */
export const errandsHere = (user, team) => ({
    offers: offersHere(user).map((e) => ({ id: e.id, title: e.title, from: e.giver.name, sprite: e.giver.sprite, text: offerText(user, e) })),
    steps: stepsHere(user).map((e) => {
        const step = e.steps[stateOf(user, e).step];
        const npc = step.npc || e.giver;
        const helper = step.needs?.types ? helperFor(team, step.needs.types) : null;
        return {
            id: e.id, title: e.title, from: npc.name, sprite: npc.sprite, hint: step.hint,
            needs: step.needs?.types ? { types: step.needs.types, label: typesLabel(step.needs.types) } : null,
            helper: helper ? { _id: String(helper._id), name: helper.name } : null,
            ready: !step.needs?.types || Boolean(helper),
        };
    }),
});

/** Aceptar un encargo que te ofrecen aquí. No guarda. */
export const acceptErrand = (user, id) => {
    const errand = offersHere(user).find((e) => e.id === id);
    if (!errand) throw new HttpError(409, 'Aquí nadie te ha pedido eso');
    user.errands = { ...(user.errands || {}), [id]: { step: 0, since: new Date(), done: null } };
    user.markModified?.('errands');
    return errand;
};

/**
 * Hacer el paso que toca aquí. Devuelve { text, done, outro, rewards }. No guarda.
 * Si pide un tipo y no lo llevas en el equipo, error.
 */
export const advanceErrand = (user, id, team) => {
    const errand = stepsHere(user).find((e) => e.id === id);
    if (!errand) throw new HttpError(409, 'Ese encargo no tiene nada que hacer aquí');
    const state = stateOf(user, errand);
    const step = errand.steps[state.step];
    const helper = step.needs?.types ? helperFor(team, step.needs.types) : null;
    if (step.needs?.types && !helper) throw new HttpError(409, `Necesitas un pokemon ${typesLabel(step.needs.types)} en el equipo`);
    const next = state.step + 1;
    const done = next >= errand.steps.length;
    user.errands = { ...user.errands, [id]: { ...state, step: next, done: done ? new Date() : null, ...(helper ? { helper: helper.name } : {}) } };
    user.markModified?.('errands');
    const npc = step.npc || errand.giver;
    const result = { id, title: errand.title, from: npc.name, sprite: npc.sprite, text: fill(step.text, user, helper), done };
    if (!done) return { ...result, next: errand.steps[next].hint };
    const lastHelper = helper || (state.helper ? { name: state.helper } : null);
    const rewards = giveRewards(user, actRewards(errand.rewards, regionAct(user, regionOf(errand))), 'story');
    return { ...result, outro: fill(errand.outro, user, lastHelper), rewards };
};

/** Para el Diario: los encargos en marcha (con lo que toca y dónde) y los terminados. */
export const errandsView = (user) => {
    const active = [];
    const done = [];
    for (const e of ERRANDS) {
        const state = stateOf(user, e);
        if (!state) continue;
        const base = { id: e.id, title: e.title, from: e.giver.name, sprite: e.giver.sprite };
        if (state.done) {
            done.push({ ...base, date: state.done });
            continue;
        }
        const step = e.steps[state.step];
        active.push({ ...base, zone: step.zone, hint: step.hint, step: state.step + 1, steps: e.steps.length,
            needs: step.needs?.types ? typesLabel(step.needs.types) : null, since: state.since });
    }
    done.sort((a, b) => new Date(b.date) - new Date(a.date));
    return { active, done };
};

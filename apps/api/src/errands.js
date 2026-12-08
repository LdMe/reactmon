/**
 * Encargos: alguien te pide algo en una zona y lo vas haciendo paso a paso.
 *   user.errandPlan = { [región]: { arc, giver, n1, n2, zones: { home, a, b, c }, t, chapters: [{ u, v, items }], lia } }
 *   user.errands = { [id]: { step, since, done, helper } }  (step: paso en el que vas; done: fecha al terminar)
 *
 * Las historias no son fijas: al empezar la partida (o la primera vez que hace falta) se reparte a cada jugador
 * una por región, con personajes, zonas, tipos y premios al azar (plantillas en content/errands.js). Ids:
 * `${región}-1..3` (los capítulos de su historia) y `lia-${región}` (el reportaje de Lía).
 *
 * - Te lo ofrecen al estar en su zona, si ya hiciste el capítulo anterior (`after`) y tienes las medallas de
 *   esa región (`minBadges`). Lo aceptas o no.
 * - Cada paso se hace en su zona: hablar con alguien o enseñarle un pokemon de un tipo (needs.types).
 * - Al acabar, premios según el acto de la región (actRewards).
 * Lo que se dice va en `lines` ({ speaker, sprite, text }; sin speaker, se cuenta): el cliente lo muestra
 * como una conversación. Ver también secrets.js (secretos de las zonas), que comparte helperFor y giveRewards.
 */
import HttpError from './utils/httpError.js';
import {
    CHAPTER_BADGES, TYPE_POOLS, CHAPTER_MONEY, CHAPTER_ITEMS, FINAL_EXTRA, TYPE_ITEMS, REPORTAGE,
} from '../content/errands.js';
import { allCharacters, allNpcs, activeCharacters, activeNpcs, arcChapters, activeArcKeys } from './story.js';
import { REGION_CONTENT } from '../content/index.js';
import { REGIONS, regionBadges, regionAct, actRewards } from './regions.js';
import { getItem, addItems, countOf, MAX_ITEM_STACK } from './items.js';
import { addMoney } from './economy.js';
import { TYPE_LABELS } from './missions.js';

const cap = (name) => String(name || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const typesOf = (pokemon) => (pokemon.types || []).map((t) => t?.name ?? t);
const typeName = (t) => cap(TYPE_LABELS[t] || t);

/** «de tipo Agua» / «de tipo Bicho o Planta». */
export const typesLabel = (types = []) => {
    const names = types.map(typeName);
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
        given.push({ item, name: catalog.name, quantity, lost: Math.max(0, quantity - room) });
    }
    return { money, items: given };
};

// --- El plan de cada jugador ------------------------------------------------------------------------

const pick = (list, random) => list[Math.floor(random() * list.length)];
/** n distintos al azar. */
const pickSome = (list, n, random) => {
    const pool = [...list];
    const out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    return out;
};

/** Zonas de la región a las que se llega con esas medallas (sin las de campeones). */
const zonesUpTo = (region, badges) => (REGION_CONTENT[region]?.zones || [])
    .filter((z) => !z.requiredChampion && (z.requiredBadges || 0) <= badges);

/** Una zona que no esté en `used`; mejor de las nuevas (las que piden más de `newer` medallas), si hay. */
const pickZone = (region, badges, used, random, newer = -1) => {
    const free = zonesUpTo(region, badges).filter((z) => !used.includes(z.name));
    const fresh = free.filter((z) => (z.requiredBadges || 0) > newer);
    return pick(fresh.length ? fresh : free, random)?.name;
};

const itemsOf = (list) => list.map(([item, quantity]) => ({ item, quantity }));

/** La historia de una región para un jugador. `taken`: protagonistas y secundarios ya usados en otras regiones. */
const regionPlan = (region, arc, taken, random) => {
    // Los del panel incluidos; los quitados, no (ver story.js)
    const people = activeCharacters();
    const giver = pick(people.filter((c) => !taken.has(c.key)), random) || pick(people, random) || allCharacters()[0];
    taken.add(giver.key);
    const npcs = activeNpcs().length >= 2 ? activeNpcs() : allNpcs();
    const free = npcs.filter((n) => !taken.has(n.key));
    const [n1, n2] = pickSome(free.length >= 2 ? free : npcs, 2, random);
    taken.add(n1.key);
    taken.add(n2.key);
    const home = pickZone(region, 1, [], random);
    const a = pickZone(region, 1, [home], random);
    const b = pickZone(region, CHAPTER_BADGES[1], [home, a], random, 1);
    const c = pickZone(region, CHAPTER_BADGES[2], [home, a, b], random, CHAPTER_BADGES[1]);
    const t = pick(TYPE_POOLS[0], random);
    const chapters = CHAPTER_BADGES.map((_, k) => {
        const [u, v] = pickSome(TYPE_POOLS[k].filter((x) => x !== t), 2, random);
        const items = k === 0 ? pick(CHAPTER_ITEMS[0], random)
            : k === 1 ? [[TYPE_ITEMS[t], 1]]
                : [...pick(CHAPTER_ITEMS[2], random), ...FINAL_EXTRA];
        return { u, v, items };
    });
    // Lía: tres zonas y tres tipos al azar (de lo que se ve con pocas medallas)
    const liaZones = pickSome(zonesUpTo(region, 3).map((z) => z.name), 4, random);
    const [lt, lu, lv] = pickSome(TYPE_POOLS[1], 3, random);
    const lia = { zones: { home: liaZones[0], a: liaZones[1], b: liaZones[2], c: liaZones[3] ?? liaZones[0] }, t: lt, u: lu, v: lv };
    return { arc, giver: giver.key, n1: n1.key, n2: n2.key, zones: { home, a, b, c }, t, chapters, lia };
};

/** Un plan nuevo: una historia distinta en cada región. */
export const generateErrandPlan = (random = Math.random) => {
    const regions = Object.keys(REGION_CONTENT);
    // Una historia distinta en cada región (si en el panel hay menos activas que regiones, alguna se repite)
    const active = activeArcKeys();
    const arcs = pickSome(active, regions.length, random);
    while (arcs.length < regions.length) arcs.push(pick(active, random));
    const taken = new Set();
    return Object.fromEntries(regions.map((region, i) => [region, regionPlan(region, arcs[i], taken, random)]));
};

/** Le reparte sus historias si aún no tiene (cuentas de antes). Devuelve true si lo ha hecho. No guarda. */
export const ensureErrandPlan = (user, random = Math.random) => {
    const plan = user.errandPlan;
    if (plan && Object.keys(REGION_CONTENT).every((r) => plan[r]?.arc && arcChapters(plan[r].arc))) return false;
    user.errandPlan = generateErrandPlan(random);
    user.markModified?.('errandPlan');
    return true;
};

// --- De plan a encargos -----------------------------------------------------------------------------

const byKey = (list, key) => list.find((x) => x.key === key) || list[0];
const characterOf = (key) => byKey(allCharacters(), key);
const npcOf = (key) => byKey(allNpcs(), key);
/** «el pescador Anselmo» → «Pescador Anselmo» (para el nombre de quien habla). */
const speakerName = (name) => cap(String(name).replace(/^(el|la) /, ''));
/** Mayúscula al empezar una frase (los secundarios van en minúscula: «el pescador Anselmo»). */
const sentences = (text) => text.replace(/(^|[.!?»]\s+|\n)(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase());

const fillWith = (vars) => (text) => text == null ? text
    : sentences(String(text).replace(/\{(\w+)\}/g, (all, key) => (key in vars ? vars[key] : all)));

const varsOf = (region, plan, chapter = null) => {
    const giver = characterOf(plan.giver);
    const n1 = npcOf(plan.n1);
    const n2 = npcOf(plan.n2);
    return {
        giver: giver.name, o: giver.f ? 'a' : 'o', n1: n1.name, n2: n2.name, region: REGIONS[region]?.name || cap(region),
        at: plan.zones.home, home: plan.zones.home, a: plan.zones.a, b: plan.zones.b, c: plan.zones.c,
        t: typeName(plan.t), u: chapter ? typeName(chapter.u) : '', v: chapter ? typeName(chapter.v) : '',
    };
};

const regionErrands = (region, plan) => {
    const giver = characterOf(plan.giver);
    const people = { n1: npcOf(plan.n1), n2: npcOf(plan.n2) };
    const chapters = arcChapters(plan.arc).map((tpl, k) => {
        const chapter = plan.chapters[k];
        const vars = varsOf(region, plan, chapter);
        const fill = fillWith(vars);
        const types = { t: plan.t, u: chapter.u, v: chapter.v };
        return {
            id: `${region}-${k + 1}`, region, zone: plan.zones.home, minBadges: CHAPTER_BADGES[k],
            after: k > 0 ? `${region}-${k}` : null, giver: { name: giver.name, sprite: giver.sprite },
            title: fill(tpl.title), offer: fill(tpl.offer), thanks: fill(tpl.thanks), outro: fill(tpl.outro),
            steps: tpl.steps.map((s) => ({
                zone: plan.zones[s.zone === 'at' ? 'home' : s.zone],
                npc: s.npc === 'none' ? 'none' : s.npc ? { name: speakerName(people[s.npc].name), sprite: people[s.npc].sprite } : null,
                needs: s.needs ? { types: [types[s.needs]] } : null,
                hint: fill(s.hint), text: fill(s.text),
            })),
            rewards: { money: CHAPTER_MONEY[k], items: itemsOf(chapter.items) },
        };
    });
    const lia = plan.lia;
    const liaVars = { region: REGIONS[region]?.name || cap(region), a: lia.zones.a, b: lia.zones.b, c: lia.zones.c,
        t: typeName(lia.t), u: typeName(lia.u), v: typeName(lia.v) };
    const fill = fillWith(liaVars);
    const liaTypes = { t: lia.t, u: lia.u, v: lia.v };
    const reportage = {
        id: `lia-${region}`, region, series: 'lia', zone: lia.zones.home, minBadges: REPORTAGE.minBadges, after: null,
        giver: REPORTAGE.giver, title: fill(REPORTAGE.title), offer: fill(REPORTAGE.offer), offerAgain: fill(REPORTAGE.offerAgain),
        outro: fill(REPORTAGE.outro), thanks: null,
        steps: REPORTAGE.steps.map((s) => ({ zone: lia.zones[s.zone], npc: null, needs: { types: [liaTypes[s.needs]] }, hint: fill(s.hint), text: fill(s.text) })),
        rewards: { money: REPORTAGE.money, items: itemsOf([...REPORTAGE.items, [TYPE_ITEMS[lia.t], 1]]) },
    };
    return [...chapters, reportage];
};

/** Los encargos de este jugador (de su plan; si no tiene, se le reparte). */
export const errandsOf = (user) => {
    ensureErrandPlan(user);
    return Object.keys(REGION_CONTENT).flatMap((region) => regionErrands(region, user.errandPlan[region]));
};

/** Quién te pide los encargos de esa región (para las pistas del diario de A.). */
export const giverOf = (user, region) => {
    ensureErrandPlan(user);
    const plan = user.errandPlan[region];
    return plan ? characterOf(plan.giver) : null;
};

export const errandById = (user, id) => errandsOf(user).find((e) => e.id === id) || null;
const stateOf = (user, errand) => user.errands?.[errand.id] || null;
const isDone = (user, id) => Boolean(user.errands?.[id]?.done);
/** Paso en el que va (si en el panel le quitaron pasos al capítulo, el último). */
const stepIndex = (errand, state) => Math.min(state.step, errand.steps.length - 1);

const personal = (text, user, pokemon = null) => (text == null ? text : String(text)
    .replaceAll('{player}', user.username || '')
    .replaceAll('{pokemon}', pokemon ? cap(pokemon.name) : 'tu pokemon'));

/** Una frase de la conversación (sin speaker: se cuenta). */
const line = (who, text) => ({ speaker: who?.name || null, sprite: who?.sprite || null, text });
/** Un texto largo en varias frases (una por párrafo). */
const linesOf = (who, text) => String(text || '').split(/\n\n+/).filter(Boolean).map((t) => line(who, t));

/** Encargos que te pueden pedir aquí ahora. */
export const offersHere = (user) => errandsOf(user).filter((e) => e.zone === user.zone && !stateOf(user, e)
    && (!e.after || isDone(user, e.after)) && regionBadges(user, e.region) >= (e.minBadges || 0));

/** Encargos en marcha cuyo paso toca hacer en esta zona. */
export const stepsHere = (user) => errandsOf(user).filter((e) => {
    const state = stateOf(user, e);
    return state && !state.done && e.steps[stepIndex(e, state)]?.zone === user.zone;
});

const offerText = (user, errand, all) => {
    const again = errand.series && errand.offerAgain
        && all.some((e) => e.series === errand.series && e.id !== errand.id && isDone(user, e.id));
    return personal(again ? errand.offerAgain : errand.offer, user);
};

const stepSpeaker = (errand, step) => (step.npc === 'none' ? null : step.npc || errand.giver);

/** Lo que ve el cliente en la zona: lo que te ofrecen y los pasos que puedes hacer aquí (y si puedes). */
export const errandsHere = (user, team) => {
    const all = errandsOf(user);
    return {
        offers: offersHere(user).map((e) => ({
            id: e.id, title: e.title, from: e.giver.name, sprite: e.giver.sprite,
            lines: linesOf(e.giver, offerText(user, e, all)),
        })),
        steps: stepsHere(user).map((e) => {
            const step = e.steps[stepIndex(e, stateOf(user, e))];
            const who = stepSpeaker(e, step);
            const helper = step.needs?.types ? helperFor(team, step.needs.types) : null;
            return {
                id: e.id, title: e.title, from: who?.name || null, sprite: (who || e.giver).sprite, hint: personal(step.hint, user),
                needs: step.needs?.types ? { types: step.needs.types, label: typesLabel(step.needs.types) } : null,
                helper: helper ? { _id: String(helper._id), name: helper.name } : null,
                ready: !step.needs?.types || Boolean(helper),
            };
        }),
    };
};

/** Aceptar un encargo que te ofrecen aquí. No guarda. Devuelve el encargo y lo primero que hay que hacer. */
export const acceptErrand = (user, id) => {
    const errand = offersHere(user).find((e) => e.id === id);
    if (!errand) throw new HttpError(409, 'Aquí nadie te ha pedido eso');
    user.errands = { ...(user.errands || {}), [id]: { step: 0, since: new Date(), done: null } };
    user.markModified?.('errands');
    return { ...errand, next: personal(errand.steps[0].hint, user) };
};

/**
 * Hacer el paso que toca aquí. Devuelve { id, title, lines, done, next | rewards }. No guarda.
 * Si pide un tipo y no lo llevas en el equipo, error.
 */
export const advanceErrand = (user, id, team) => {
    const errand = stepsHere(user).find((e) => e.id === id);
    if (!errand) throw new HttpError(409, 'Ese encargo no tiene nada que hacer aquí');
    const state = stateOf(user, errand);
    const step = errand.steps[stepIndex(errand, state)];
    const helper = step.needs?.types ? helperFor(team, step.needs.types) : null;
    if (step.needs?.types && !helper) throw new HttpError(409, `Necesitas un pokemon ${typesLabel(step.needs.types)} en el equipo`);
    const next = stepIndex(errand, state) + 1;
    const done = next >= errand.steps.length;
    user.errands = { ...user.errands, [id]: { ...state, step: next, done: done ? new Date() : null, ...(helper ? { helper: helper.name } : {}) } };
    user.markModified?.('errands');
    const lines = linesOf(stepSpeaker(errand, step), personal(step.text, user, helper));
    const result = { id, title: errand.title, giver: errand.giver, lines, done };
    if (!done) return { ...result, next: personal(errand.steps[next].hint, user) };
    const lastHelper = helper || (state.helper ? { name: state.helper } : null);
    if (errand.thanks) lines.push(...linesOf(errand.giver, personal(errand.thanks, user, lastHelper)));
    if (errand.outro) lines.push(...linesOf(null, personal(errand.outro, user, lastHelper)));
    const rewards = giveRewards(user, actRewards(errand.rewards, regionAct(user, errand.region)), 'story');
    return { ...result, rewards };
};

/** Para el Diario: los encargos en marcha (con lo que toca y dónde) y los terminados. */
export const errandsView = (user) => {
    const active = [];
    const done = [];
    for (const e of errandsOf(user)) {
        const state = stateOf(user, e);
        if (!state) continue;
        const base = { id: e.id, title: e.title, from: e.giver.name, sprite: e.giver.sprite };
        if (state.done) {
            done.push({ ...base, date: state.done });
            continue;
        }
        const index = stepIndex(e, state);
        const step = e.steps[index];
        active.push({ ...base, zone: step.zone, hint: personal(step.hint, user), step: index + 1, steps: e.steps.length,
            needs: step.needs?.types ? typesLabel(step.needs.types) : null, since: state.since });
    }
    done.sort((a, b) => new Date(b.date) - new Date(a.date));
    return { active, done };
};

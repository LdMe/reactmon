/**
 * Rival del jugador (contenido en content/rivals.js).
 * user.rival = { key, starter, beaten: [ids de encuentros ganados], firstPending }.
 * Se asigna al elegir el inicial; a las cuentas anteriores, la primera vez que se consulta.
 * Al elegir el inicial (firstPending) te reta al momento con su inicial (el encuentro `first` de la región
 * en la que empiezas), estés en la zona que estés; ganes o pierdas, cuenta como hecho.
 */
import { RIVALS, STARTER_COUNTER, STARTER_LINES, RIVAL_ENCOUNTERS } from '../content/rivals.js';
import { regionOfZoneName, regionBadges, regionAct, actLevel, championRegions, startRegion } from './regions.js';

const STARTER_IDS = Object.keys(STARTER_COUNTER).map(Number);
const pick = (list, random = Math.random) => list[Math.floor(random() * list.length)];

/** Le asigna un rival si no tiene (sin guardar). `starterId`: el inicial que ha elegido, si se sabe. */
export const ensureRival = (user, starterId = null, random = Math.random) => {
    if (user.rival?.key && RIVALS[user.rival.key]) return user.rival;
    // Cuentas antiguas: el inicial es el primero de los tres que haya capturado
    const own = Number(starterId) || STARTER_IDS.find((id) => (user.capturedPokemons || []).map(Number).includes(id));
    user.rival = {
        key: pick(Object.keys(RIVALS), random),
        starter: STARTER_COUNTER[own] || pick(Object.values(STARTER_COUNTER), random),
        beaten: [],
    };
    user.markModified?.('rival');
    return user.rival;
};

/** Región de un encuentro: la suya (el primero) o la de su zona. */
export const encounterRegion = (encounter) => encounter.region || regionOfZoneName(encounter.zone);

/** Primer combate pendiente: justo después de elegir el inicial. */
export const firstEncounter = (user) => {
    if (!user.rival?.firstPending) return null;
    const encounter = RIVAL_ENCOUNTERS.find((e) => e.first && e.region === startRegion(user));
    return encounter && !(user.rival.beaten || []).includes(encounter.id) ? encounter : null;
};

/** Fase de una línea evolutiva a un nivel: la última cuya entrada no pasa de ese nivel. */
const stageAt = (line, level) => line.filter(([, from]) => from <= level).at(-1)[0];

/** Compañeros de una región: los suyos o, si no tiene para esa región, los de siempre (Auria). */
const linesOf = (data, region) => data.companionsByRegion?.[region] || data.companions;

/** Nivel al que lucha el rival en un encuentro (trasladado al acto de su región). */
export const encounterLevel = (encounter, user = null) =>
    user ? actLevel(encounter.level, regionAct(user, encounterRegion(encounter))) : encounter.level;

/**
 * Equipo del rival en un encuentro: [{ name, level }] (su inicial el último, con dos niveles más).
 * Sus compañeros son los de la región del encuentro. Si esa región no es tu primer acto, el rival ha
 * viajado como tú: alterna compañeros nuevos con los veteranos de las regiones donde ya ganaste la Liga.
 */
export const rivalTeam = (rival, encounter, user = null) => {
    const data = RIVALS[rival.key];
    const region = encounterRegion(encounter);
    const act = user ? regionAct(user, region) : 0;
    const level = Math.min(100, encounterLevel(encounter, user));
    const fresh = linesOf(data, region);
    const veterans = user ? championRegions(user).filter((r) => r !== region).slice(0, act).flatMap((r) => linesOf(data, r)) : [];
    const pool = veterans.length ? fresh.flatMap((line, i) => [line, veterans[i]].filter(Boolean)) : fresh;
    const companions = pool.slice(0, encounter.companions)
        .map((line, i) => ({ name: stageAt(line, level), level: Math.max(1, level - (i % 3)) }));
    const starterLevel = Math.min(100, level + (encounter.starterBonus ?? 2));
    return [...companions, { name: stageAt(STARTER_LINES[rival.starter], starterLevel), level: starterLevel }];
};

const fill = (text, user) => String(text || '').replaceAll('{player}', user.username);

/** Encuentro que le espera ahora en su zona (o null): el primero sin ganar cuyos requisitos cumple. */
export const pendingEncounter = (user) => {
    if (!user.rival?.key) return null;
    const first = firstEncounter(user);
    if (first) return first;
    const beaten = new Set(user.rival.beaten || []);
    return RIVAL_ENCOUNTERS.find((e) => !e.first && !beaten.has(e.id) && e.zone === user.zone
        && regionBadges(user, regionOfZoneName(e.zone)) >= e.minBadges) || null;
};

export const encounterById = (id) => RIVAL_ENCOUNTERS.find((e) => e.id === id) || null;
/** Posición del encuentro dentro de su región (las frases van por encuentro: 1º, 2º...). */
const indexOf = (encounter) => {
    const region = encounterRegion(encounter);
    return RIVAL_ENCOUNTERS.filter((e) => !e.first && encounterRegion(e) === region).indexOf(encounter);
};

/** Frases del rival para un encuentro. */
export const rivalLines = (user, encounter) => {
    const data = RIVALS[user.rival.key];
    if (encounter.first && data.first) {
        return { intro: fill(data.first.intro, user), defeated: fill(data.first.defeated, user), victory: fill(data.first.victory, user) };
    }
    const i = Math.max(0, indexOf(encounter));
    return {
        intro: fill(data.intro[i] ?? data.intro.at(-1), user),
        defeated: fill(data.defeated[i] ?? data.defeated.at(-1), user),
        victory: fill(data.victory, user),
    };
};

/** Lo que ve el cliente: quién es, cuántas veces le has ganado y si te espera en esta zona. */
export const rivalView = (user) => {
    if (!user.rival?.key) return null;
    const data = RIVALS[user.rival.key];
    const pending = pendingEncounter(user);
    return {
        name: data.name,
        personality: data.personality,
        starter: user.rival.starter,
        beaten: (user.rival.beaten || []).filter((id) => !encounterById(id)?.first).length,
        total: RIVAL_ENCOUNTERS.filter((e) => !e.first).length,
        // Nivel al que lucha (en los actos II y III, trasladado a su franja)
        pending: pending ? { id: pending.id, level: Math.min(100, encounterLevel(pending, user)), size: pending.companions + 1, intro: rivalLines(user, pending).intro } : null,
    };
};

export const rivalName = (user) => RIVALS[user.rival?.key]?.name || 'Rival';
export const rivalPersonality = (user) => RIVALS[user.rival?.key]?.personality || null;

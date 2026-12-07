/**
 * Regiones (ver content/regions.js).
 *
 * - user.region: la región en la que está; user.startRegion: en la que empezó; user.champions: regiones
 *   cuya Liga ha ganado. Cuentas de antes de las regiones: Auria, y campeones de Auria si ganaron la Liga.
 * - Medallas: cada una apunta su región (badge.region); las de antes, de Auria.
 * - Se puede viajar a otra región tras ganar la Liga de alguna (la de la región en la que se empezó, al
 *   principio). Cada región es un acto según las Ligas que ya hayas ganado, y sus niveles se trasladan a
 *   la franja de ese acto (ver regionAct).
 */
import { REGIONS, DEFAULT_REGION } from '../content/regions.js';
import { zoneGenerations } from './config/zones.js';
import { CONTENT_ZONE_REGIONS } from '../content/index.js';

export { REGIONS, DEFAULT_REGION };

/** Región de la generación (la primera región que la tiene). */
export const regionOfGeneration = (generation) =>
    Object.entries(REGIONS).find(([, r]) => r.generations.includes(Number(generation)))?.[0] || DEFAULT_REGION;

/** Región de una zona: la suya o, en las de antes de las regiones, la de su generación. */
export const regionOfZone = (zone) => (zone?.region && REGIONS[zone.region] ? zone.region : regionOfGeneration(zoneGenerations(zone)[0]));

/** Región de una zona por su nombre, para el contenido (rival, Equipo Ocaso, leyendas). */
export const regionOfZoneName = (name) => CONTENT_ZONE_REGIONS[name] || DEFAULT_REGION;

export const userRegion = (user) => (REGIONS[user?.region] ? user.region : DEFAULT_REGION);
export const startRegion = (user) => (REGIONS[user?.startRegion] ? user.startRegion : DEFAULT_REGION);

/** Regiones cuya Liga ha ganado (las cuentas de antes: Auria, si ganaron la Liga). */
export const championRegions = (user) => {
    const list = (user?.champions || []).filter((r) => REGIONS[r]);
    if (list.length === 0 && (user?.championships || 0) > 0) return [DEFAULT_REGION];
    return list;
};
export const isChampionOf = (user, region) => championRegions(user).includes(region);

/** Regiones a las que puede ir: la de inicio y, tras ganar una Liga, todas. */
export const availableRegions = (user) => (championRegions(user).length > 0 ? Object.keys(REGIONS) : [startRegion(user)]);

/** Medallas de una región (las de antes de las regiones, de Auria). */
export const regionBadges = (user, region = userRegion(user)) =>
    (user?.badges || []).filter((b) => (b.region || DEFAULT_REGION) === region).length;

/**
 * Actos: el contenido de cada región está escrito con niveles de 5 a 60 (primer gimnasio → Liga). Según
 * cuántas Ligas hayas ganado antes, esa región es tu acto I, II o III y todo en ella (gimnasios, Liga, rival,
 * Equipo Ocaso, leyendas, salvajes y entrenadores con rango) se traslada a la franja de su acto conservando
 * la curva: el primer gimnasio sigue siendo más fácil que el octavo. Da igual por qué región se empiece.
 *
 * Acto de una región: si ya eres su campeón, el número de Ligas que habías ganado antes (queda fijo); si
 * no, las que has ganado en otras regiones (sube si ganas otra Liga antes de terminarla). Como mucho, III.
 */
export const ACT_BANDS = [null, [60, 80], [80, 100]];
const WRITTEN = [5, 60];

export const regionAct = (user, region) => {
    const champions = championRegions(user);
    const i = champions.indexOf(region);
    return Math.min(ACT_BANDS.length - 1, i >= 0 ? i : champions.length);
};

/** Nivel escrito en el contenido → nivel en ese acto (en el acto I, el mismo). */
export const actLevel = (level, act) => {
    const band = ACT_BANDS[act];
    if (!band) return level;
    const [from, to] = WRITTEN;
    const [low, high] = band;
    return Math.min(100, Math.max(1, Math.round(low + (Math.max(from, level) - from) * (high - low) / (to - from))));
};

/** Nivel escrito → nivel para este jugador en esa región. */
export const regionLevel = (user, region, level) => actLevel(level, regionAct(user, region));

/** Rango { min, max } de una zona (salvajes, entrenadores) en un acto. */
export const actRange = (range, act) => {
    if (!range || !ACT_BANDS[act]) return range;
    return { min: range.min ? actLevel(range.min, act) : range.min, max: range.max ? actLevel(range.max, act) : range.max };
};

/**
 * Niveles de un gimnasio (o la Liga) para este jugador: `level`, al que lucha la primera vez, y `levelCap`,
 * el nivel máximo que da al ganarlo (null si no sube). `defaultBonus`: niveles por gimnasio de Ajustes.
 */
export const gymLevels = (user, gym, defaultBonus = 0) => {
    const act = regionAct(user, gym.region || userRegion(user));
    const bonus = gym.rewards?.levelBonus ?? (gym.league ? 0 : defaultBonus);
    return { level: actLevel(gym.maxLevel || 0, act), levelCap: bonus > 0 ? actLevel((gym.maxLevel || 0) + bonus, act) : null };
};

/** Mejor versión de cada objeto de premio en los actos II y III. */
const UPGRADES = {
    'poke-ball': 'great-ball', 'great-ball': 'ultra-ball', 'potion': 'super-potion', 'super-potion': 'hyper-potion', 'elixir': 'max-elixir',
};
/** Premios (dinero y objetos) de un combate de historia en un acto: más dinero y objetos mejores. */
export const actRewards = ({ money = 0, items = [] } = {}, act = 0) => ({
    money: Math.round(money * (1 + act)),
    items: items.map(({ item, quantity }) => {
        let next = item;
        for (let i = 0; i < act; i++) next = UPGRADES[next] || next;
        return { item: next, quantity };
    }),
});

/** Lo que ve el cliente: las regiones, la actual y a cuáles puede ir. */
export const regionsView = (user) => {
    const available = new Set(availableRegions(user));
    const champions = new Set(championRegions(user));
    return {
        current: userRegion(user),
        start: startRegion(user),
        regions: Object.entries(REGIONS)
            .sort(([, a], [, b]) => a.order - b.order)
            .map(([key, r]) => ({ key, name: r.name, description: r.description, starters: r.starters, available: available.has(key), champion: champions.has(key) })),
    };
};

/**
 * Regiones (ver content/regions.js).
 *
 * - user.region: la región en la que está; user.startRegion: en la que empezó; user.champions: regiones
 *   cuya Liga ha ganado. Cuentas de antes de las regiones: Auria, y campeones de Auria si ganaron la Liga.
 * - Medallas: cada una apunta su región (badge.region); las de antes, de Auria.
 * - Se viaja a otra región tras ganar la Liga de las que has visitado (ver travel.js). Cada región es un acto según las Ligas que ya hayas ganado, y sus niveles se trasladan a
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

/**
 * Regiones a las que puede ir: las que ya ha visitado (ver travel.js). Partidas sin viajes apuntados: la de
 * inicio y, tras ganar una Liga, todas (como antes de los viajes).
 */
export const availableRegions = (user) => {
    if (Array.isArray(user?.travel?.visited)) return user.travel.visited.filter((r) => REGIONS[r]);
    return championRegions(user).length > 0 ? Object.keys(REGIONS) : [startRegion(user)];
};

/** Medallas de una región (las de antes de las regiones, de Auria). */
export const regionBadges = (user, region = userRegion(user)) =>
    (user?.badges || []).filter((b) => (b.region || DEFAULT_REGION) === region).length;

/**
 * Niveles. El contenido (gimnasios, Liga, rival, Equipo Ocaso, leyendas, rangos de las zonas) está escrito en
 * la escala de siempre, de 5 (primer gimnasio, 10) a 60 (Liga), y CURVE lo convierte a la progresión del
 * juego. Cada región es un acto según las Ligas que ya hayas ganado:
 *   acto I: de 15 a 50 · acto II: de 50 a 75 · acto III: de 75 a 100.
 *
 * En el acto I, el nivel máximo con el que se lucha en cada gimnasio → el que da al ganarlo
 * (escrito: maxLevel → maxLevel + levelBonus):
 *   inicio 15 · G1 15→20 · G2 20→25 · G3 25→30 · G4 30→30 · G5 30→35 · G6 35→40 · G7 40→40 · G8 40→45 · Liga 45→50
 * El 4.º y el 7.º gimnasio no suben el máximo: hay que ganarlos con lo que se tiene.
 * Los actos II y III trasladan esa curva a su franja conservando la forma (el primer gimnasio sigue siendo
 * más fácil que el octavo). Da igual por qué región se empiece.
 *
 * Acto de una región: si ya eres su campeón, el número de Ligas que habías ganado antes (queda fijo); si
 * no, las que has ganado en otras regiones (sube si ganas otra Liga antes de terminarla). Como mucho, III.
 */
/** [escrito, acto I]: entre dos puntos, en línea recta; por encima del último, medio nivel por nivel. */
export const CURVE = [[5, 5], [10, 15], [15, 20], [20, 25], [25, 30], [30, 30], [35, 35], [40, 40], [45, 40], [60, 45], [70, 50]];
/**
 * Franja de cada acto. El acto I es la curva tal cual (de 15 a 50); su franja se toma desde 20 para trasladarla
 * a los demás: lo de antes del 2.º gimnasio sale al principio de la franja (en los actos II y III ya llegas con
 * el máximo de la Liga, así que el 1.º gimnasio no lo sube).
 */
export const ACT_BANDS = [[20, 50], [50, 75], [75, 100]];

/** Nivel escrito → nivel en el acto I (sin redondear). */
const curveLevel = (level) => {
    if (level <= CURVE[0][0]) return level;
    const last = CURVE.at(-1);
    if (level >= last[0]) return last[1] + (level - last[0]) / 2;
    const i = CURVE.findIndex(([w]) => w >= level);
    const [w0, l0] = CURVE[i - 1];
    const [w1, l1] = CURVE[i];
    return l0 + (level - w0) * (l1 - l0) / (w1 - w0);
};

export const regionAct = (user, region) => {
    const champions = championRegions(user);
    const i = champions.indexOf(region);
    return Math.min(ACT_BANDS.length - 1, i >= 0 ? i : champions.length);
};

/** Nivel escrito en el contenido → nivel en ese acto. */
export const actLevel = (level, act = 0) => {
    const first = curveLevel(Number(level) || 0);
    if (!act) return Math.min(100, Math.max(1, Math.round(first)));
    // Lo de antes del primer gimnasio sale al principio de la franja (no por debajo)
    const [from, to] = ACT_BANDS[0];
    const [low, high] = ACT_BANDS[Math.min(act, ACT_BANDS.length - 1)];
    return Math.min(100, Math.max(1, Math.round(low + (Math.max(from, first) - from) * (high - low) / (to - from))));
};

/** Nivel escrito → nivel para este jugador en esa región. */
export const regionLevel = (user, region, level) => actLevel(level, regionAct(user, region));

/** Rango { min, max } de una zona (salvajes, entrenadores) en un acto. */
export const actRange = (range, act) => {
    if (!range) return range;
    return { min: range.min ? actLevel(range.min, act) : range.min, max: range.max ? actLevel(range.max, act) : range.max };
};

/**
 * Niveles de un gimnasio (o la Liga) para este jugador: `level`, al que lucha la primera vez, y `levelCap`,
 * el nivel máximo que da al ganarlo (null si no sube: sin levelBonus o en una meseta de la curva). `defaultBonus`: niveles por gimnasio de Ajustes.
 */
export const gymLevels = (user, gym, defaultBonus = 0) => {
    const act = regionAct(user, gym.region || userRegion(user));
    const bonus = gym.rewards?.levelBonus ?? (gym.league ? 0 : defaultBonus);
    const level = actLevel(gym.maxLevel || 0, act);
    const levelCap = bonus > 0 ? actLevel((gym.maxLevel || 0) + bonus, act) : null;
    // En las mesetas de la curva no sube
    return { level, levelCap: levelCap > level ? levelCap : null };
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

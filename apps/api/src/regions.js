/**
 * Regiones (ver content/regions.js).
 *
 * - user.region: la región en la que está; user.startRegion: en la que empezó; user.champions: regiones
 *   cuya Liga ha ganado. Cuentas de antes de las regiones: Auria, y campeones de Auria si ganaron la Liga.
 * - Medallas: cada una apunta su región (badge.region); las de antes, de Auria.
 * - Se puede viajar a otra región tras ganar la Liga de alguna (la de la región en la que se empezó, al
 *   principio). En las regiones que no son la de inicio, gimnasios, rival y Equipo Ocaso se adaptan al
 *   nivel del jugador (si no, serían un paseo).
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
 * Niveles que se suben los rivales (rival, Equipo Ocaso) en una región que no es la de inicio:
 * lo que el jugador pasa del nivel de la Liga (60). En la de inicio, 0.
 */
export const regionBoost = (user, region) => (region === startRegion(user) ? 0 : Math.max(0, (user?.maxLevel || 0) - 60));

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

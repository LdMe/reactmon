import fetchData from "./fetch";

/**
 * Viajes entre regiones (ver travel.js en la API). Las líneas de la zona y los ganchos llegan con getHere:
 * travel: [{ key, name, mode, place, to, toName, open, price, pass, worker, lines }], hooks: [{ id, key, to, toName, title, from, sprite, mode, lines }].
 * Ambas devuelven { trip: { mode, from, to, fromName, toName, title, lines, zone? }, travel, hooks }.
 */
export const acceptHook = (key, to) => fetchData("/api/game/travel/hooks/accept", "post", { key, to });
export const takeLine = (key) => fetchData(`/api/game/travel/lines/${encodeURIComponent(key)}`, "post");

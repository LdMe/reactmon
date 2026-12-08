import fetchData from "./fetch";

/** Regiones: { current, start, regions: [{ key, name, description, starters, available, champion, ready }] } */
export const getRegions = () => fetchData("/api/game/regions", "get");
/** Iniciales de una región */
export const getRegionStarters = (region) => fetchData("/api/pokemon/starter", "get", { region });

import fetchData from "./fetch";

/** Regiones: { current, start, regions: [{ key, name, description, starters, available, champion, ready }] } */
export const getRegions = () => fetchData("/api/game/regions", "get");
/** Viajar a otra región (de las disponibles): se llega a su primera zona */
export const travelToRegion = (region) => fetchData("/api/user/region", "put", { region });
/** Iniciales de una región */
export const getRegionStarters = (region) => fetchData("/api/pokemon/starter", "get", { region });

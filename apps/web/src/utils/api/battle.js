import fetchData from "./fetch";

/** Empieza (o retoma) un combate. kind: "wild" | "trainer" | "gym" | "league" | "tower" | "rival" | "villain" | "legendary" */
export const startBattle = (kind, gymId = null) =>
    fetchData(kind === "gym" ? `/api/battle/gym/${gymId}` : `/api/battle/${kind}`, "post");

/** action: { type: "move", moveIndex } | { type: "swap", pokemonId } | { type: "capture" } | { type: "run" } */
export const sendAction = (battleId, action) =>
    fetchData(`/api/battle/${battleId}/action`, "post", action);

export const getCurrentBattle = () => fetchData("/api/battle/current", "get");

/** Explorar: { kind: "battle" } (salvaje) o { kind: "event", event }; trail = encuentros de rastro que quedan. */
export const explore = () => fetchData("/api/battle/explore", "post");

/** Tu rival: { name, personality, starter, beaten, total, pending } */
export const getRival = () => fetchData("/api/battle/rival", "get");

/** Equipo Ocaso: { team, chapters: { done, total }, active } */
export const getVillain = () => fetchData("/api/battle/villain", "get");

/** Leyendas: { here, clues, caught, total } */
export const getLegends = () => fetchData("/api/battle/legends", "get");

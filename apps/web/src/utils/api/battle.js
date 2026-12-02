import fetchData from "./fetch";

/** Empieza (o retoma) un combate. kind: "wild" | "trainer" | "gym" | "league" | "tower" */
export const startBattle = (kind, gymId = null) =>
    fetchData(kind === "gym" ? `/api/battle/gym/${gymId}` : `/api/battle/${kind}`, "post");

/** action: { type: "move", moveIndex } | { type: "swap", pokemonId } | { type: "capture" } | { type: "run" } */
export const sendAction = (battleId, action) =>
    fetchData(`/api/battle/${battleId}/action`, "post", action);

export const getCurrentBattle = () => fetchData("/api/battle/current", "get");

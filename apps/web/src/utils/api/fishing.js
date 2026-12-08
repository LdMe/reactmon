import fetchData from "./fetch";

/** Pesca (ver fishing.js en la API). El pescador te da la caña que te toca: { rod, text, fishing }. */
export const claimRod = () => fetchData("/api/game/fishing/rod", "post");
/** Lanzar: { wait, window } (ms hasta que pica y para tirar). */
export const castRod = () => fetchData("/api/game/fishing/cast", "post");
/** Tirar: { result: "early" | "late" | "item" | "hooked", item, name, quantity, bag }. Con "hooked", el combate es "fish". */
export const reelIn = () => fetchData("/api/game/fishing/reel", "post");

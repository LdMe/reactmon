import fetchData from "./fetch";

/** Capacidad del PC: { used, capacity, free, perBadge, boxes, maxBoxes, boxSize, nextBoxPrice, maxTeam } */
export const getPcInfo = () => fetchData("/api/user/pc", "get");
/** Comprar una caja más: { pc, money } */
export const buyPcBox = () => fetchData("/api/user/pc/boxes", "post");
/** Soltar varios del PC (los favoritos se saltan): { released, skipped, items, pc } */
export const releaseMany = (ids) => fetchData("/api/user/pokemons/pc/release", "post", { ids });
/** Marcar o desmarcar como favorito: { _id, favorite } */
export const setFavorite = (id, favorite) => fetchData(`/api/user/pokemons/${id}/favorite`, "put", { favorite });

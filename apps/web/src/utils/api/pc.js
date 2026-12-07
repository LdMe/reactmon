import fetchData from "./fetch";

/** Capacidad del PC: { used, capacity, free, perBadge, boxes, maxBoxes, boxSize, nextBoxPrice, maxTeam } */
export const getPcInfo = () => fetchData("/api/user/pc", "get");
/** Comprar una caja más: { pc, money } */
export const buyPcBox = () => fetchData("/api/user/pc/boxes", "post");
/** Soltar varios del PC (los favoritos se saltan): { released, skipped, items, pc } */
export const releaseMany = (ids) => fetchData("/api/user/pokemons/pc/release", "post", { ids });
/** Marcar o desmarcar como favorito: { _id, favorite } */
export const setFavorite = (id, favorite) => fetchData(`/api/user/pokemons/${id}/favorite`, "put", { favorite });
/** Vender un pokemon del equipo o del PC: { sold, earned, money, items, pc } */
export const sellPokemon = (id) => fetchData(`/api/user/pokemons/${id}/sell`, "post");
/** Vender varios del PC (los favoritos se saltan): { sold, skipped, earned, money, items, pc } */
export const sellMany = (ids) => fetchData("/api/user/pokemons/pc/sell", "post", { ids });
/** Elegir compañero (uno del equipo) o dejar de llevarlo (null): { companion } */
export const setCompanion = (pokemonId) => fetchData("/api/user/companion", "put", { pokemonId });
/** Compañero y lo que comenta de la zona: { pokemon: { _id, name, id, shiny, sprites, level, bond } | null, line } */
export const getCompanion = () => fetchData("/api/game/companion", "get");

import fetchData from "./fetch";

/** Ofertas abiertas, las mías y las reglas: { offers, mine, rules, money, maxLevel } */
export const getMarket = () => fetchData("/api/market", "get");
/** Valoración de un pokemon propio y entre qué precios se puede vender: { value, min, max, commission } */
export const getQuote = (pokemonId) => fetchData(`/api/market/quote/${pokemonId}`, "get");
export const createListing = (pokemonId, price) => fetchData("/api/market/listings", "post", { pokemonId, price });
export const cancelListing = (id) => fetchData(`/api/market/listings/${id}`, "delete");
/** { bought: { name, price, where }, money } */
export const buyListing = (id) => fetchData(`/api/market/listings/${id}/buy`, "post");

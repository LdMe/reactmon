import fetchData from "./fetch";

export const getShop = () => fetchData("/api/shop", "get");
export const buyItem = (item, quantity) => fetchData("/api/shop/buy", "post", { item, quantity });
export const getBag = () => fetchData("/api/bag", "get");
export const applyItem = (item, pokemonId) => fetchData("/api/bag/use", "post", { item, pokemonId });
export const getLeaderboard = () => fetchData("/api/leaderboard", "get");

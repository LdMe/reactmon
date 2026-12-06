import fetchData from "./fetch";

export const getShop = () => fetchData("/api/shop", "get");
/** Todos los objetos, también los que no están a la venta (mochila y combate). */
export const getItems = () => fetchData("/api/shop/items", "get");
/** offer: id del producto estrella (oferta del día o de un evento); sin él, se compra de lo de siempre. */
export const buyItem = (item, quantity, offer = null) => fetchData("/api/shop/buy", "post", { item, quantity, ...(offer ? { offer } : {}) });
export const getBag = () => fetchData("/api/bag", "get");
export const applyItem = (item, pokemonId, extra = {}) => fetchData("/api/bag/use", "post", { item, pokemonId, ...extra });
/** Vender objetos de la mochila: { earned, money, bag } */
export const sellItem = (item, quantity) => fetchData("/api/bag/sell", "post", { item, quantity });
/** Tipos que salen en la zona (para el Cebo) y el Cebo o rastro activos: { zone, types, lure, trail } */
export const getLureTypes = () => fetchData("/api/bag/lure-types", "get");
export const getRelearnMoves = (pokemonId) => fetchData(`/api/bag/relearn/${pokemonId}`, "get");
export const getLeaderboard = () => fetchData("/api/leaderboard", "get");
/** Clasificación de guardianes del dominio de gimnasios */
export const getGuardians = () => fetchData("/api/leaderboard/guardians", "get");

// Misiones diarias
export const getMissions = () => fetchData("/api/missions", "get");
export const claimMission = (id) => fetchData(`/api/missions/${id}/claim`, "post");
export const rerollMission = (id) => fetchData(`/api/missions/${id}/reroll`, "post");

// Premios de la Pokédex y eventos
export const getGameConfig = () => fetchData("/api/game/config", "get");
export const getPokedexRewards = () => fetchData("/api/game/pokedex-rewards", "get");
/** Zonas donde el jugador ha visto una especie: [{ zone, seen, available, times }] */
export const getSeenLocations = (id) => fetchData(`/api/game/pokedex/${id}/locations`, "get");
export const claimPokedexReward = (count) => fetchData(`/api/game/pokedex-rewards/${count}/claim`, "post");
export const getEvents = () => fetchData("/api/game/events", "get");

// Liga y Torre
export const getLeague = () => fetchData("/api/battle/league", "get");

// Intercambios
export const getTrades = () => fetchData("/api/trades", "get");
export const offerTrade = (to, pokemonId) => fetchData("/api/trades", "post", { to, pokemonId });
export const answerTrade = (id, pokemonId) => fetchData(`/api/trades/${id}/answer`, "post", { pokemonId });
export const confirmTrade = (id) => fetchData(`/api/trades/${id}/confirm`, "post");
export const closeTrade = (id) => fetchData(`/api/trades/${id}/close`, "post");

// Guardería
export const getDaycare = () => fetchData("/api/daycare", "get");
export const depositDaycare = (pokemonId) => fetchData("/api/daycare/deposit", "post", { pokemonId });
export const withdrawDaycare = (pokemonId) => fetchData("/api/daycare/withdraw", "post", { pokemonId });
export const collectEgg = () => fetchData("/api/daycare/egg", "post");
/** Con un pokemon dentro: con cuáles podría criar { partner, candidates: { [id]: { ok, reason?, mother? } } } */
export const getDaycareCompatibility = () => fetchData("/api/daycare/compatibility", "get");
export const getMoveInfo = (name) => fetchData(`/api/game/moves/${encodeURIComponent(name)}`, "get");
export const getPacks = () => fetchData("/api/packs", "get");
export const openPack = (key) => fetchData(`/api/packs/${encodeURIComponent(key)}/open`, "post");
export const getEvolveTargets = (item) => fetchData(`/api/bag/evolve-targets/${encodeURIComponent(item)}`, "get");

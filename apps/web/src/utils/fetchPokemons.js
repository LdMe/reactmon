
import fetchData from "./api/fetch";
/** Elegir pokemon inicial (pokemon.id es el número de especie). */
const addPokemon = async (pokemon) => {
    const data = await fetchData("/api/user/pokemons", "post", { pokemon: pokemon.id });
    return data;
}

const getPokemons = async () => {
    const data = await fetchData("/api/user/pokemons", "get");
    return data;
}

const getStarters = async () => {
    const data = await fetchData("/api/pokemon/starter", "get");

    return data;
}


const getPokemonById = async (id) => {
    const data = await fetchData(`/api/pokemon/fetch/${id}`, "get");
    return data;
}

const removePokemon = async (pokemonToRemove) => {
    const data = await fetchData(`/api/user/pokemons/${pokemonToRemove._id}`, "delete");
    return data;
}


const healPokemons = async () => {
    const data = await fetchData("/api/user/pokemons/heal", "put");
    return data;
}


const swapPokemons = async (id1, id2) => {
    const data = await fetchData("/api/user/pokemons/swap", "put", { id1, id2 });
    return data;
}

const attack = async (pokemon1, pokemon2) => {
    if (!pokemon1 || !pokemon2) throw new Error("No se puede atacar");
    if (pokemon1.hp <= 0 || pokemon2.hp <= 0) throw new Error("No se puede atacar");
    const data = await fetchData("/api/pokemon/attack", "post", { pokemon1: pokemon1._id, pokemon2: pokemon2._id });
    return data;
}

const getUserData = async (username) => {
    const data = await fetchData("/api/user/data/" + username, "get");
    return data;
}


const saveToPc = async (pokemon) => {
    const data = await fetchData("/api/user/pokemons/pc", "post", { pokemon: pokemon._id });
    return data;
}

const getPc = async () => {
    const data = await fetchData("/api/user/pokemons/pc", "get");
    return data;
}


const removeFromPc = async (pokemon) => {
    const data = await fetchData(`/api/user/pokemons/pc/${pokemon._id}`, "delete");
    return data;
}

const getUsers = async () => {
    const data = await fetchData("/api/admin/users", "get");
    return data;
}

const getTemplatePokemons = async (idList = null) => {
    const data = await fetchData("/api/pokemon/templates", "get", {ids:idList });
    return data;
}


const getGyms = async () => {
    const data = await fetchData("/api/gyms/", "get");
    return data;
}
const getGymByZone = async () => {
    const data = await fetchData("/api/gyms/zone", "get");
    return data;
}

const createGym = async (gym) => {
    const data = await fetchData("/api/gyms/", "post", gym);
    return data;
}

const updateGym = async (gym) => {
    const data = await fetchData("/api/gyms/" + gym._id, "put", gym);
    return data;
}

const getTypes = async () => {
    const data = await fetchData("/api/pokemon/types", "get");
    return data;
}
const getZones = async () => {
    const data = await fetchData("/api/zone", "get");
    return data;
}
const getZone = async (id) => {
    const data = await fetchData("/api/zone/" + id, "get");
    return data;
}
const setZone = async (zone) => {
    const data = await fetchData("/api/user/zone", "put", { zone:zone.name });
    return data;
}
const resetUser = async () => {
    const data = await fetchData("/api/user/reset", "put");
    return data;
}
export {
    getPokemons,
    getStarters,
    getPokemonById,
    addPokemon,
    removePokemon,
    healPokemons,
    swapPokemons,
    attack,
    getUserData,
    saveToPc,
    getPc,
    removeFromPc,
    getUsers,
    getTemplatePokemons,
    getGyms,
    getGymByZone,
    createGym,
    updateGym,
    getTypes,
    getZones,
    getZone,
    setZone,
    resetUser
}
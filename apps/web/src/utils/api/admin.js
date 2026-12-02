import fetchData from "./fetch";

/** Llamadas del panel de administración (/api/admin). Devuelven { error } si algo falla. */
const get = (path) => fetchData("/api/admin" + path, "get");
const send = (method) => (path, body) => fetchData("/api/admin" + path, method, body ?? {});
const post = send("post");
const put = send("put");
const patch = send("patch");
const del = (path) => fetchData("/api/admin" + path, "delete");

const adminApi = {
    stats: () => get("/stats"),
    maintenance: () => get("/maintenance"),
    cleanup: () => post("/maintenance/cleanup"),

    species: () => get("/species"),
    habitats: () => get("/habitats"),
    types: () => get("/types"),
    catalog: () => get("/catalog"),
    items: () => get("/items"),
    itemOptions: () => get("/items/options"),
    createItem: (data) => post("/items", data),
    updateItem: (key, data) => put(`/items/${key}`, data),
    deleteItem: (key) => del(`/items/${key}`),

    users: () => get("/users"),
    user: (id) => get(`/users/${id}`),
    updateUser: (id, data) => patch(`/users/${id}`, data),
    healUser: (id) => post(`/users/${id}/heal`),
    endBattle: (id) => post(`/users/${id}/end-battle`),
    resetUser: (id) => post(`/users/${id}/reset`),
    deleteUser: (id) => del(`/users/${id}`),
    giftPokemon: (id, species, level) => post(`/users/${id}/pokemons`, { species, level }),
    releasePokemon: (id, pokemonId) => del(`/users/${id}/pokemons/${pokemonId}`),

    zones: () => get("/zones"),
    createZone: (data) => post("/zones", data),
    previewZone: (data) => post("/zones/preview", data),
    updateZone: (id, data) => put(`/zones/${id}`, data),
    reorderZones: (ids) => put("/zones/order", { ids }),
    deleteZone: (id) => del(`/zones/${id}`),

    gyms: () => get("/gyms"),
    createGym: (data) => post("/gyms", data),
    updateGym: (id, data) => put(`/gyms/${id}`, data),
    deleteGym: (id) => del(`/gyms/${id}`),

    events: () => get("/events"),
    createEvent: (data) => post("/events", data),
    updateEvent: (id, data) => put(`/events/${id}`, data),
    deleteEvent: (id) => del(`/events/${id}`),

    settings: () => get("/settings"),
    saveSettings: (data) => put("/settings", data),
};

export default adminApi;

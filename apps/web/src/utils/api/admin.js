import fetchData from "./fetch";

/** Llamadas del panel de administración (/api/admin). Devuelven { error } si algo falla. */
const get = (path) => fetchData("/api/admin" + path, "get");
const send = (method) => (path, body) => fetchData("/api/admin" + path, method, body ?? {});
const post = send("post");
const put = send("put");
const patch = send("patch");
const del = (path) => fetchData("/api/admin" + path, "delete");

/** Sube una imagen (Blob) tal cual; devuelve { url } o { error }. */
const uploadImage = async (blob) => {
    try {
        const res = await fetch(`${import.meta.env.VITE_BACKEND_HOST || ""}/api/admin/uploads`, {
            method: "POST", credentials: "include", headers: { "Content-Type": blob.type }, body: blob,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { error: data.error || (res.status === 413 ? "La imagen es demasiado grande" : "No se ha podido subir la imagen"), status: res.status };
        return data;
    } catch {
        return { error: "No se ha podido subir la imagen" };
    }
};

const adminApi = {
    uploadImage,
    // Modo prueba (sobre la propia cuenta)
    testing: {
        get: () => get("/testing"),
        time: (time) => put("/testing/time", { time }),
        nextWild: (species, shiny) => put("/testing/next-wild", { species, shiny }),
        weaken: () => post("/testing/weaken"),
        hatch: () => post("/testing/hatch"),
        region: (champion) => post("/testing/region", { champion }),
        missions: () => post("/testing/missions"),
        styles: () => post("/testing/styles"),
        resources: (money, items) => post("/testing/resources", { money, items }),
        moves: () => get("/testing/moves"),
        team: () => get("/testing/team"),
        addPokemon: (data) => post("/testing/pokemon", data),
        editPokemon: (id, data) => patch(`/testing/pokemon/${id}`, data),
        heal: () => post("/testing/heal"),
        nextWildCustom: (data) => put("/testing/next-wild", data),
    },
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

    packs: () => get("/packs"),
    createPack: (data) => post("/packs", data),
    updatePack: (key, data) => put(`/packs/${key}`, data),
    deletePack: (key) => del(`/packs/${key}`),
    simulatePack: (key) => post(`/packs/${key}/simulate`),
    savePackSources: (data) => put("/packs/sources", data),
    giftPack: (userId, pack, count) => post(`/users/${userId}/packs`, { pack, count }),
    missions: () => get("/missions"),
    saveMissions: (data) => put("/missions", data),
    settings: () => get("/settings"),
    market: () => get("/market"),
    economy: (days = 30) => get(`/economy?days=${days}`),
    appearances: () => get("/appearances"),
    trainerTypes: () => get("/trainer-types"),
    createTrainerType: (data) => post("/trainer-types", data),
    updateTrainerType: (key, data) => put(`/trainer-types/${key}`, data),
    deleteTrainerType: (key) => del(`/trainer-types/${key}`),
    saveSettings: (data) => put("/settings", data),
    // Historia: encargos, personajes, cartas y rumores (section: characters, npcs, arcs, mail, letters)
    levels: () => get("/levels"),
    story: () => get("/story"),
    createStory: (section, data) => post(`/story/${section}`, data),
    updateStory: (section, key, data) => put(`/story/${section}/${key}`, data),
    deleteStory: (section, key) => del(`/story/${section}/${key}`),
    saveRumors: (data) => put("/story/rumors", data),
    resetRumors: () => del("/story/rumors"),
};

export default adminApi;

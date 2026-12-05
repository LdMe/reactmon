/**
 * Eventos programados desde el panel: entre `start` y `end` multiplican la experiencia, el dinero,
 * la captura o los shiny, pueden hacer que salgan (más) ciertas especies en algunas zonas y pueden
 * poner productos estrella en la tienda.
 */
import mongoose, { Schema } from "mongoose";

const eventSchema = new Schema({
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    multipliers: {
        xp: { type: Number, default: 1 },
        money: { type: Number, default: 1 },
        capture: { type: Number, default: 1 },
        shiny: { type: Number, default: 1 },
    },
    // Zonas donde salen las especies del evento (vacío = todas)
    zones: { type: [String], default: [] },
    species: { type: [String], default: [] },
    // Cuánto más salen las especies del evento (sobre su rareza)
    speciesBoost: { type: Number, default: 3 },
    // Productos estrella: se venden en la tienda mientras dura el evento (limit 0 = sin límite por jugador)
    shopItems: {
        type: [{ _id: false, item: { type: String, required: true }, price: { type: Number, required: true }, limit: { type: Number, default: 1 } }],
        default: [],
    },
}, { timestamps: true });

export const GameEvent = mongoose.model("GameEvent", eventSchema);

// Los eventos activos se leen como mucho cada 30 s
let cache = { at: 0, events: [] };
const TTL = 30 * 1000;

export const clearEventCache = () => { cache = { at: 0, events: [] }; };

export const activeEvents = async (now = new Date()) => {
    if (Date.now() - cache.at >= TTL) {
        const events = await GameEvent.find({ end: { $gt: new Date(Date.now() - TTL) } }).lean();
        cache = { at: Date.now(), events };
    }
    return cache.events.filter((e) => e.start <= now && e.end > now);
};

/**
 * Multiplicador de los eventos activos según la última lectura (síncrono, para las fórmulas).
 * Las acciones de combate llaman antes a `activeEvents()` para tenerla al día.
 */
export const eventMultiplierSync = (kind, now = new Date()) => cache.events
    .filter((e) => e.start <= now && e.end > now)
    .reduce((m, e) => m * (e.multipliers?.[kind] ?? 1), 1);

/** Producto de los multiplicadores de los eventos activos (`kind`: xp, money, capture, shiny). */
export const eventMultiplier = async (kind, now = new Date()) =>
    (await activeEvents(now)).reduce((m, e) => m * (e.multipliers?.[kind] ?? 1), 1);

/** Especies extra y pesos de los eventos activos en una zona (para spawns.js). */
export const eventSpawnOptions = async (zoneName, now = new Date()) => {
    const extraNames = [];
    const boosts = {};
    for (const event of await activeEvents(now)) {
        if (event.zones?.length && !event.zones.includes(zoneName)) continue;
        for (const name of event.species || []) {
            extraNames.push(name);
            boosts[name] = (boosts[name] ?? 1) * (event.speciesBoost || 1);
        }
    }
    return { extraNames, boosts };
};

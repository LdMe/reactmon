/**
 * Eventos programados desde el panel: multiplican la experiencia, el dinero, la captura o los shiny,
 * pueden hacer que salgan (más) ciertas especies o tipos en algunas zonas y pueden poner productos
 * estrella en la tienda.
 *
 * Cuándo están activos (`recurrence.kind`):
 * - `once`: entre `start` y `end`.
 * - `weekly`: los días de la semana de `recurrence.days` (0 = domingo), el día entero en la hora del juego.
 * - `yearly`: cada año del `recurrence.from` al `recurrence.to` (MM-DD, ambos incluidos; puede cruzar el año).
 * En los recurrentes, `start` y `end` limitan cuándo valen (por defecto, siempre). `enabled: false` lo apaga.
 * Algunos vienen de serie (`preset`, ver PRESETS): se crean una vez y luego se editan como cualquier otro.
 */
import mongoose, { Schema } from "mongoose";
import { TIME_ZONE } from "./config/pokemon.js";

const eventSchema = new Schema({
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    enabled: { type: Boolean, default: true },
    recurrence: {
        kind: { type: String, enum: ["once", "weekly", "yearly"], default: "once" },
        days: { type: [Number], default: [] },
        from: { type: String, default: null },
        to: { type: String, default: null },
    },
    preset: { type: String, default: null },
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
    // Tipos que salen más (en las zonas del evento) y cuánto más
    types: { type: [String], default: [] },
    typeBoost: { type: Number, default: 2 },
    // Productos estrella: se venden en la tienda mientras dura el evento (limit 0 = sin límite por jugador)
    shopItems: {
        type: [{ _id: false, item: { type: String, required: true }, price: { type: Number, required: true }, limit: { type: Number, default: 1 } }],
        default: [],
    },
}, { timestamps: true });

export const GameEvent = mongoose.model("GameEvent", eventSchema);

/** Día (AAAA-MM-DD) en la hora del juego. */
export const dayKeyOf = (date = new Date()) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const weekdayOf = (key) => new Date(`${key}T12:00:00Z`).getUTCDay();
const shiftKey = (key, days) => new Date(Date.parse(`${key}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
/** Medianoche (en la hora del juego) del día `key`, como fecha real. */
export const midnightOf = (key) => {
    const guess = Date.parse(`${key}T00:00:00Z`);
    // Diferencia entre la hora del juego y UTC en ese momento (cambia con el horario de verano)
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
        timeZone: TIME_ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
    const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
    return new Date(guess - (local - guess));
};

const inYearlyRange = (mmdd, from, to) => (from <= to ? mmdd >= from && mmdd <= to : mmdd >= from || mmdd <= to);

/** ¿Toca el evento recurrente el día `key`? (sin mirar `start`/`end` ni si está encendido) */
export const recursOn = (event, key) => {
    const r = event.recurrence || {};
    if (r.kind === "weekly") return (r.days || []).includes(weekdayOf(key));
    if (r.kind === "yearly") return Boolean(r.from && r.to) && inYearlyRange(key.slice(5), r.from, r.to);
    return false;
};

/** ¿Está activo el evento en `now`? */
export const isActive = (event, now = new Date()) => {
    if (event.enabled === false) return false;
    if (new Date(event.start) > now || new Date(event.end) <= now) return false;
    const kind = event.recurrence?.kind || "once";
    return kind === "once" || recursOn(event, dayKeyOf(now));
};

/**
 * Próximas veces que toca el evento desde `now` hasta `days` días después (la actual incluida):
 * [{ start, end }]. Los días seguidos se juntan (un fin de semana es una sola vez).
 */
export const occurrences = (event, now = new Date(), days = 7) => {
    if (event.enabled === false) return [];
    const kind = event.recurrence?.kind || "once";
    const limit = new Date(now.getTime() + days * 86400000);
    const clip = (o) => ({ start: new Date(Math.max(o.start, new Date(event.start))), end: new Date(Math.min(o.end, new Date(event.end))) });
    if (kind === "once") return new Date(event.end) > now && new Date(event.start) < limit ? [{ start: new Date(event.start), end: new Date(event.end) }] : [];
    const today = dayKeyOf(now);
    const result = [];
    let run = null;
    for (let i = 0; i <= days; i++) {
        const key = shiftKey(today, i);
        if (recursOn(event, key)) {
            if (!run) {
                // La primera vez que toca hoy: busca hacia atrás cuándo empezó (hasta un año)
                let first = key;
                if (i === 0) while (recursOn(event, shiftKey(first, -1)) && first > shiftKey(today, -366)) first = shiftKey(first, -1);
                run = { start: midnightOf(first) };
            }
            run.end = midnightOf(shiftKey(key, 1));
        } else if (run) {
            result.push(run);
            run = null;
        }
    }
    if (run) {
        // Sigue después del horizonte: busca cuándo acaba (hasta un año)
        let last = shiftKey(today, days);
        while (recursOn(event, shiftKey(last, 1)) && last < shiftKey(today, 366)) last = shiftKey(last, 1);
        run.end = midnightOf(shiftKey(last, 1));
        result.push(run);
    }
    return result.map(clip).filter((o) => o.end > now && o.start < o.end && o.start < limit);
};

// Los eventos se leen como mucho cada 30 s
let cache = { at: 0, events: [] };
const TTL = 30 * 1000;

export const clearEventCache = () => { cache = { at: 0, events: [] }; };

export const activeEvents = async (now = new Date()) => {
    if (Date.now() - cache.at >= TTL) {
        const events = await GameEvent.find({ enabled: { $ne: false }, end: { $gt: new Date(Date.now() - TTL) } }).lean();
        cache = { at: Date.now(), events };
    }
    return cache.events.filter((e) => isActive(e, now));
};

/**
 * Multiplicador de los eventos activos según la última lectura (síncrono, para las fórmulas).
 * Las acciones de combate llaman antes a `activeEvents()` para tenerla al día.
 */
export const eventMultiplierSync = (kind, now = new Date()) => cache.events
    .filter((e) => isActive(e, now))
    .reduce((m, e) => m * (e.multipliers?.[kind] ?? 1), 1);

/** Producto de los multiplicadores de los eventos activos (`kind`: xp, money, capture, shiny). */
export const eventMultiplier = async (kind, now = new Date()) =>
    (await activeEvents(now)).reduce((m, e) => m * (e.multipliers?.[kind] ?? 1), 1);

/** Especies extra y pesos (por especie y por tipo) de los eventos activos en una zona (para spawns.js). */
export const eventSpawnOptions = async (zoneName, now = new Date()) => {
    const extraNames = [];
    const boosts = {};
    const typeBoosts = {};
    for (const event of await activeEvents(now)) {
        if (event.zones?.length && !event.zones.includes(zoneName)) continue;
        for (const name of event.species || []) {
            extraNames.push(name);
            boosts[name] = (boosts[name] ?? 1) * (event.speciesBoost || 1);
        }
        for (const type of event.types || []) typeBoosts[type] = (typeBoosts[type] ?? 1) * (event.typeBoost || 1);
    }
    return { extraNames, boosts, typeBoosts };
};

const ALWAYS = { start: new Date("2020-01-01T00:00:00Z"), end: new Date("2100-01-01T00:00:00Z") };
const weekly = (days) => ({ kind: "weekly", days });
const yearly = (from, to) => ({ kind: "yearly", from, to });

/**
 * Eventos de serie: un día distinto cada día de la semana y las temporadas del año.
 * Se crean una sola vez (si no hay ninguno de serie); el panel los puede editar o apagar.
 */
export const PRESETS = [
    { preset: "lunes", name: "Lunes de entrenamiento", description: "Empieza la semana con fuerza: más experiencia.", recurrence: weekly([1]), multipliers: { xp: 1.5 } },
    { preset: "martes", name: "Martes de fuego", description: "Los pokémon de fuego salen mucho más.", recurrence: weekly([2]), types: ["fire"], typeBoost: 3 },
    { preset: "miercoles", name: "Miércoles de captura", description: "Las pokéballs funcionan mejor.", recurrence: weekly([3]), multipliers: { capture: 1.5 } },
    { preset: "jueves", name: "Jueves eléctrico", description: "Los pokémon eléctricos y de agua salen más.", recurrence: weekly([4]), types: ["electric", "water"], typeBoost: 2.5 },
    { preset: "viernes", name: "Viernes brillante", description: "Más posibilidades de encontrar shiny.", recurrence: weekly([5]), multipliers: { shiny: 2 } },
    { preset: "finde", name: "Fin de semana de recompensas", description: "Más dinero y experiencia todo el fin de semana.", recurrence: weekly([0, 6]), multipliers: { money: 1.5, xp: 1.25 } },
    { preset: "halloween", name: "Noche de Halloween", description: "Fantasmas y siniestros por todas partes.", recurrence: yearly("10-25", "11-02"), types: ["ghost", "dark"], typeBoost: 4, multipliers: { shiny: 1.5 } },
    { preset: "navidad", name: "Navidad helada", description: "Llega el frío: pokémon de hielo y más dinero.", recurrence: yearly("12-20", "01-06"), types: ["ice"], typeBoost: 4, multipliers: { money: 1.5 } },
    { preset: "san-valentin", name: "San Valentín", description: "Luvdisc, Clefairy y compañía salen más.", recurrence: yearly("02-12", "02-15"), species: ["luvdisc", "clefairy", "jigglypuff", "chansey", "snubbull", "smoochum"], speciesBoost: 5 },
    { preset: "primavera", name: "Primavera en flor", description: "Planta y bicho despiertan con la primavera.", recurrence: yearly("03-20", "04-10"), types: ["grass", "bug"], typeBoost: 2.5 },
    { preset: "verano", name: "Verano en la playa", description: "Agua y fuego para el calor; más experiencia.", recurrence: yearly("07-15", "08-31"), types: ["water", "fire"], typeBoost: 2, multipliers: { xp: 1.25 } },
];

/** Crea los eventos de serie si todavía no hay ninguno. */
export const seedPresetEvents = async () => {
    if (await GameEvent.exists({ preset: { $ne: null } })) return 0;
    await GameEvent.insertMany(PRESETS.map((p) => ({ ...ALWAYS, ...p })));
    clearEventCache();
    return PRESETS.length;
};

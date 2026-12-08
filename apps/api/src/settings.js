import mongoose, { Schema } from 'mongoose';
import HttpError from './utils/httpError.js';

/**
 * Ajustes del juego que se cambian desde el panel de administración.
 * Se guardan en un único documento (colección `settings`) y se leen de una copia en memoria,
 * así que `getSettings()` es síncrono. Sin documento (o en los tests) valen los valores por defecto,
 * que son los que tenía el juego cuando estaban fijos en el código.
 */
export const DEFAULT_SETTINGS = Object.freeze({
    startZone: 'Llanuras Doradas',
    startingMoney: 1000,
    // Nivel máximo al empezar: el del primer gimnasio (ver la curva en regions.js)
    startingMaxLevel: 20,
    startingItems: { 'poke-ball': 5, 'potion': 3 },
    // Niveles que sube el nivel máximo del entrenador al ganar un gimnasio (sobre el nivel del gimnasio)
    gymLevelBonus: 10,
    multipliers: { xp: 1, money: 1, capture: 1 },
    // Probabilidad de que un salvaje sea shiny (0,01 = 1 %)
    shinyChance: 0.01,
    // Medallas para entrar en la Liga (0 = las de todos los gimnasios que hay en zonas)
    leagueBadges: 0,
    // Por objeto: { price, enabled } (si falta, el precio del catálogo y a la venta)
    shop: {},
    // Objetos creados en el panel (ver items.js)
    customItems: {},
    // Capacidad del PC (ver storage.js): gratis por medallas y cajas compradas
    pc: { base: 60, perBadge: 15, maxFree: 180, boxSize: 30, maxBoxes: 4, boxPrice: 2000, priceGrowth: 2 },
    // Venta (ver valuation.js): parte del valor que se cobra al vender un pokemon o un objeto
    economy: { pokemonSellRate: 0.5, itemSellRate: 0.5, qualityWeight: 4 },
    // Estética (ver style.js): precio de los aspectos por rareza, descuento del destacado y cambios por aspecto
    style: { prices: { common: 5000, rare: 25000, epic: 100000 }, featuredDiscount: 0.2, items: {} },
    // Tipos de entrenador del panel y cambios a los predefinidos (ver trainerLines.js)
    trainerTypes: {},
    // Historia editada en el panel (ver story.js)
    story: {},
    // Mercado (ver market.js)
    market: {
        valueScale: 5, systemOffers: 4, systemPeriodHours: 6, systemDurationHours: 24, systemMarkup: 1.5, systemMinLevel: 5, systemMaxLevel: 40,
        commission: 0.1, minPriceRate: 0.5, maxPriceRate: 3, maxListings: 5, listingDays: 3, minBadges: 1,
    },
});

const settingsSchema = new Schema({
    _id: { type: String, default: 'game' },
    data: { type: Schema.Types.Mixed, default: {} },
}, { minimize: false });

const SettingsModel = mongoose.model('Settings', settingsSchema);

let current = structuredClone(DEFAULT_SETTINGS);

const merge = (data = {}) => ({
    ...structuredClone(DEFAULT_SETTINGS),
    ...data,
    multipliers: { ...DEFAULT_SETTINGS.multipliers, ...(data.multipliers || {}) },
    startingItems: data.startingItems ? { ...data.startingItems } : { ...DEFAULT_SETTINGS.startingItems },
    shop: { ...(data.shop || {}) },
    customItems: { ...(data.customItems || {}) },
    pc: { ...DEFAULT_SETTINGS.pc, ...(data.pc || {}) },
    economy: { ...DEFAULT_SETTINGS.economy, ...(data.economy || {}) },
    market: { ...DEFAULT_SETTINGS.market, ...(data.market || {}) },
    trainerTypes: { ...(data.trainerTypes || {}) },
    story: { ...(data.story || {}) },
    style: {
        ...DEFAULT_SETTINGS.style, ...(data.style || {}),
        prices: { ...DEFAULT_SETTINGS.style.prices, ...(data.style?.prices || {}) },
        items: { ...(data.style?.items || {}) },
    },
});

export const getSettings = () => current;

/** Carga los ajustes guardados (al arrancar la API). */
export const loadSettings = async () => {
    const doc = await SettingsModel.findById('game').lean();
    current = merge(doc?.data);
    return current;
};

/** Vuelve a los valores por defecto en memoria (para los tests). */
export const resetSettingsCache = () => {
    current = structuredClone(DEFAULT_SETTINGS);
};

const number = (value, name, min, max, integer = true) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
        throw new HttpError(400, `${name}: tiene que ser un número entre ${min} y ${max}`);
    }
    return n;
};

/**
 * Valida y guarda un cambio parcial de los ajustes.
 * `items` es el catálogo (para validar las claves de objetos) y `zoneExists` comprueba la zona inicial.
 */
export const updateSettings = async (patch, { items, zoneExists }) => {
    const next = merge(current);
    if (patch.startZone !== undefined) {
        if (!(await zoneExists(patch.startZone))) throw new HttpError(400, 'Esa zona no existe');
        next.startZone = patch.startZone;
    }
    if (patch.startingMoney !== undefined) next.startingMoney = number(patch.startingMoney, 'Dinero inicial', 0, 999999);
    if (patch.startingMaxLevel !== undefined) next.startingMaxLevel = number(patch.startingMaxLevel, 'Nivel máximo inicial', 1, 100);
    if (patch.shinyChance !== undefined) next.shinyChance = number(patch.shinyChance, 'Probabilidad de shiny', 0, 1, false);
    if (patch.leagueBadges !== undefined) next.leagueBadges = number(patch.leagueBadges, 'Medallas para la Liga', 0, 50);
    if (patch.gymLevelBonus !== undefined) next.gymLevelBonus = number(patch.gymLevelBonus, 'Niveles por gimnasio', 0, 100);
    if (patch.startingItems !== undefined) {
        const startingItems = {};
        for (const [key, count] of Object.entries(patch.startingItems || {})) {
            if (!items[key]) throw new HttpError(400, `El objeto ${key} no existe`);
            const n = number(count, items[key].name, 0, 99);
            if (n > 0) startingItems[key] = n;
        }
        next.startingItems = startingItems;
    }
    if (patch.multipliers !== undefined) {
        for (const key of Object.keys(DEFAULT_SETTINGS.multipliers)) {
            if (patch.multipliers[key] !== undefined) {
                next.multipliers[key] = number(patch.multipliers[key], `Multiplicador de ${key}`, 0.1, 10, false);
            }
        }
    }
    if (patch.shop !== undefined) {
        const shop = {};
        for (const [key, entry] of Object.entries(patch.shop || {})) {
            if (!items[key]) throw new HttpError(400, `El objeto ${key} no existe`);
            shop[key] = {
                price: number(entry.price ?? items[key].price, `Precio de ${items[key].name}`, 0, 999999),
                enabled: entry.enabled !== false,
            };
        }
        next.shop = shop;
    }
    if (patch.pc !== undefined) {
        const limits = {
            base: ['PC: huecos iniciales', 1, 1000],
            perBadge: ['PC: huecos por medalla', 0, 500],
            maxFree: ['PC: máximo gratis', 1, 2000],
            boxSize: ['PC: huecos por caja', 1, 500],
            maxBoxes: ['PC: cajas a la venta', 0, 50],
            boxPrice: ['PC: precio de la primera caja', 0, 9999999],
        };
        for (const [key, [name, min, max]] of Object.entries(limits)) {
            if (patch.pc[key] !== undefined) next.pc[key] = number(patch.pc[key], name, min, max);
        }
        if (patch.pc.priceGrowth !== undefined) next.pc.priceGrowth = number(patch.pc.priceGrowth, 'PC: subida de precio por caja', 1, 10, false);
        if (next.pc.maxFree < next.pc.base) throw new HttpError(400, 'PC: el máximo gratis no puede ser menor que los huecos iniciales');
    }
    if (patch.economy !== undefined) {
        if (patch.economy.pokemonSellRate !== undefined) next.economy.pokemonSellRate = number(patch.economy.pokemonSellRate, 'Venta de pokemon', 0, 1, false);
        if (patch.economy.itemSellRate !== undefined) next.economy.itemSellRate = number(patch.economy.itemSellRate, 'Venta de objetos', 0, 1, false);
        if (patch.economy.qualityWeight !== undefined) next.economy.qualityWeight = number(patch.economy.qualityWeight, 'Peso de la calidad', 1, 10, false);
    }
    if (patch.market !== undefined) {
        const limits = {
            valueScale: ['Mercado: valor de mercado ×', 0.1, 100, false],
            systemOffers: ['Mercado: ofertas del sistema', 0, 30, true],
            systemPeriodHours: ['Mercado: horas entre ofertas', 1, 168, true],
            systemDurationHours: ['Mercado: horas que dura una oferta', 1, 336, true],
            systemMarkup: ['Mercado: recargo del sistema', 0.5, 10, false],
            systemMinLevel: ['Mercado: nivel mínimo', 1, 100, true],
            systemMaxLevel: ['Mercado: nivel máximo', 1, 100, true],
            commission: ['Mercado: comisión', 0, 0.9, false],
            minPriceRate: ['Mercado: precio mínimo', 0, 10, false],
            maxPriceRate: ['Mercado: precio máximo', 0.1, 100, false],
            maxListings: ['Mercado: ofertas por jugador', 0, 50, true],
            listingDays: ['Mercado: días a la venta', 1, 30, true],
            minBadges: ['Mercado: medallas para vender', 0, 50, true],
        };
        for (const [key, [name, min, max, integer]] of Object.entries(limits)) {
            if (patch.market[key] !== undefined) next.market[key] = number(patch.market[key], name, min, max, integer);
        }
        if (next.market.systemMinLevel > next.market.systemMaxLevel) throw new HttpError(400, 'Mercado: el nivel mínimo no puede ser mayor que el máximo');
        if (next.market.minPriceRate > next.market.maxPriceRate) throw new HttpError(400, 'Mercado: el precio mínimo no puede ser mayor que el máximo');
    }
    if (patch.style !== undefined) {
        for (const rarity of ['common', 'rare', 'epic']) {
            if (patch.style.prices?.[rarity] !== undefined) next.style.prices[rarity] = number(patch.style.prices[rarity], `Estilo: precio ${rarity}`, 0, 9999999);
        }
        if (patch.style.featuredDiscount !== undefined) next.style.featuredDiscount = number(patch.style.featuredDiscount, 'Estilo: descuento del destacado', 0, 0.9, false);
        if (patch.style.items !== undefined) {
            const items = {};
            for (const [key, entry] of Object.entries(patch.style.items || {})) {
                items[key] = {
                    ...(entry.price !== undefined && entry.price !== null && entry.price !== '' ? { price: number(entry.price, `Estilo: precio de ${key}`, 0, 9999999) } : {}),
                    forSale: entry.forSale !== false,
                };
            }
            next.style.items = items;
        }
    }
    // Ya validados por items.js (normalizeCustomItem)
    if (patch.customItems !== undefined) next.customItems = { ...patch.customItems };
    if (patch.missions !== undefined) next.missions = patch.missions;
    // Ya validados por trainerLines.js (normalizeTrainerType)
    if (patch.trainerTypes !== undefined) next.trainerTypes = { ...patch.trainerTypes };
    if (patch.packSources !== undefined) next.packSources = patch.packSources;
    // Ya validado por story.js
    if (patch.story !== undefined) next.story = { ...patch.story };
    await SettingsModel.updateOne({ _id: 'game' }, { $set: { data: next } }, { upsert: true });
    current = next;
    return current;
};

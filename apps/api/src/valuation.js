/**
 * Valor en monedas de un pokemon: rareza de la especie × nivel × calidad × shiny.
 * Es la base de la venta directa al sistema (y lo será del mercado).
 *
 *   valor = RARITY_VALUE[rareza] × (1 + nivel / 10) × Q^((calidad − 1) / 0,25) × (shiny ? 5 : 1)
 *
 * Q = `economy.qualityWeight` (4 por defecto): la calidad va de ×0,25 (todas las stats en 0,75) a ×4
 * (todas en 1,25), y ×5,3 con 1,30 (solo criando): criar bien se paga.
 * Venderlo al sistema da `economy.pokemonSellRate` del valor (la mitad por defecto): bastante menos de lo
 * que se gana debilitándolo, para que no compense capturar solo para vender.
 * En el mercado se usa el valor de mercado: valor × `market.valueScale` (5 por defecto), que es la base
 * de las ofertas del sistema y de los límites de precio de los jugadores.
 */
import SpeciesTemplate from './models/templates/species.js';
import { defaultRarity, MAX_POKEMON } from './config/pokemon.js';
import { qualityOf } from './config/quality.js';
import { getSettings } from './settings.js';

export const RARITY_VALUE = { common: 100, uncommon: 200, rare: 400, 'very-rare': 800, legendary: 3000 };
export const SHINY_VALUE = 5;

/** Valor de un pokemon con su especie ({ capture_rate, is_legendary, is_mythical }). */
export const pokemonValue = (pokemon, species) => {
    const base = RARITY_VALUE[defaultRarity(species)] ?? RARITY_VALUE.common;
    const level = 1 + (Number(pokemon.level) || 1) / 10;
    const quality = (getSettings().economy.qualityWeight || 2) ** ((qualityOf(pokemon) - 1) / 0.25);
    return Math.round(base * level * quality * (pokemon.shiny ? SHINY_VALUE : 1));
};

/** Valor de mercado: el valor × `market.valueScale` (lo que vale entre entrenadores, no lo que paga el sistema). */
export const marketValue = (pokemon, species) => Math.round(pokemonValue(pokemon, species) * (getSettings().market.valueScale || 1));

export const sellPriceOf = (value) => Math.max(1, Math.floor(value * getSettings().economy.pokemonSellRate));

/** Especies de una lista de pokemon, por número (una sola consulta). */
export const speciesFor = async (pokemons) => {
    const ids = [...new Set(pokemons.map((p) => Number(p.id)).filter(Boolean))];
    const docs = await SpeciesTemplate.find({ id: { $in: ids } }, { id: 1, capture_rate: 1, is_legendary: 1, is_mythical: 1 }).lean();
    return new Map(docs.map((s) => [Number(s.id), s]));
};

/** Precio de venta de cada pokemon: Map(_id -> monedas). */
export const sellPrices = async (pokemons) => {
    const species = await speciesFor(pokemons);
    return new Map(pokemons.map((p) => [String(p._id), sellPriceOf(pokemonValue(p, species.get(Number(p.id))))]));
};

/**
 * ¿Le queda alguna evolución en el juego? Mira la cadena guardada en el pokemon: las nuevas llevan
 * `from` en cada fase; las antiguas son una lista en orden.
 */
export const canEvolve = (pokemon) => {
    const chain = pokemon.evolutions || [];
    if (chain.some((stage) => stage && 'from' in stage)) {
        return chain.some((stage) => stage.from === pokemon.name && (!stage.id || stage.id <= MAX_POKEMON));
    }
    const index = chain.findIndex((stage) => stage?.name === pokemon.name);
    return index !== -1 && index < chain.length - 1;
};

/** Campos de los movimientos que el cliente no usa y pesan mucho (cientos de pokemon que lo aprenden...). */
const HEAVY_MOVE_FIELDS = ['learned_by_pokemon', 'effect_changes'];

/**
 * Los pokemon como JSON para el equipo y el PC, con lo que el cliente no puede saber solo:
 * `sellPrice`, `legendary` (legendario o mítico) y `canEvolve`.
 * Sin lo que el cliente no usa (cadena evolutiva, habilidades de la especie, datos pesados de los
 * movimientos). Con `light` (el PC, hasta cientos), tampoco la lista de movimientos que puede aprender.
 */
export const withListInfo = async (pokemons, { light = false } = {}) => {
    const species = await speciesFor(pokemons);
    return pokemons.map((p) => {
        const s = species.get(Number(p.id));
        const { evolutions, abilities, moves, ...json } = p.toJSON ? p.toJSON() : p;
        return {
            ...json,
            ...(light ? {} : { moves }),
            activeMoves: (json.activeMoves || []).map((m) => {
                if (!m || typeof m !== 'object') return m;
                const rest = { ...m };
                for (const key of HEAVY_MOVE_FIELDS) delete rest[key];
                return rest;
            }),
            sellPrice: sellPriceOf(pokemonValue(p, s)),
            legendary: Boolean(s?.is_legendary || s?.is_mythical),
            canEvolve: canEvolve({ name: p.name, evolutions }),
        };
    });
};

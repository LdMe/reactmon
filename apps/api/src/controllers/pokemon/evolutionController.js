import speciesController from "./speciesController.js";
import { fetchData } from "./utils.js";
import EvolutionTemplate from "../../models/templates/evolutionChain.js";

/** ¿Le toca evolucionar por nivel? */
const isEvolving = (pokemon) => evolve(pokemon) !== pokemon.name;

const getEvolutionChain = async (species) => {
    
    const evolutionChainUrl = species.evolution_chain.url;
    const existingEvolutionChain = await EvolutionTemplate.findOne({ url: evolutionChainUrl });
    if (existingEvolutionChain) {
        return existingEvolutionChain;
    }
    const [error, data] = await fetchData(evolutionChainUrl);
    if (error) {
        throw error;
    }
    const evolutionChain = new EvolutionTemplate(data);
    evolutionChain.species = getEvolutionChainData(evolutionChain);
    evolutionChain.url = evolutionChainUrl;
    evolutionChain.save();
    return data;
}
/** Número de especie a partir de la URL de PokeAPI (.../pokemon-species/25/). */
const speciesId = (species) => Number(species?.url?.match(/\/(\d+)\/?$/)?.[1]) || null;

const getEvolutionChainData = (evolutionChain) => {
    const chain = evolutionChain.chain;
    const evolutionChainData = [];
    const firstTrigger = chain.evolution_details.length > 0 ? chain.evolution_details[0].trigger.name : "level-up";
    evolutionChainData.push({ name: chain.species.name, id: speciesId(chain.species), level: 0, trigger: firstTrigger, isBaby: chain.is_baby });
    let evolvesTo = chain.evolves_to;
    while (evolvesTo.length > 0) {
        const evolution = evolvesTo[0];
        const evolutionData = {
            name: evolution.species.name,
            id: speciesId(evolution.species),
            level: evolution.evolution_details[0].min_level,
            trigger: evolution.evolution_details[0].trigger.name,
            item: evolution.evolution_details[0].item,
            isBaby: evolution.is_baby,
        }
        evolutionChainData.push(evolutionData);
        evolvesTo = evolution.evolves_to;
    }
    return evolutionChainData;
}

const getEvolutions = async (pokemon) => {
    const species = await speciesController.getSpecies(pokemon.id || pokemon);
    const evolutionChain = await getEvolutionChain(species);
    const evolutionChainData = getEvolutionChainData(evolutionChain);
    return evolutionChainData;
}

/**
 * define PokemonObject
 * @typedef {Object} PokemonObject
 * @property {String} name
 * @property {Number} level
 * @property {Array} evolutions  cadena [{ name, level, trigger, item, isBaby }] desde la primera fase
 **/
/**
 * Nombre de la forma que le corresponde por nivel: avanza por la cadena mientras la siguiente
 * evolución sea por nivel ("level-up" con nivel mínimo) y el pokemon lo tenga.
 * Nunca retrocede: un pokemon que evoluciona con piedra o intercambio (Ninetales, Alakazam...)
 * se queda como está. Antes se miraba la cadena entera y estos volvían a su forma anterior.
 * @param {PokemonObject} pokemon
 * @returns {String}
 */
const evolve = (pokemon) => {
    const chain = pokemon.evolutions || [];
    const current = chain.findIndex((evolution) => evolution.name === pokemon.name);
    if (current === -1) {
        return pokemon.name;
    }
    let name = pokemon.name;
    for (let i = current + 1; i < chain.length; i++) {
        const next = chain[i];
        if (next.trigger !== "level-up" || next.level == null || next.level > pokemon.level || next.isBaby) {
            break;
        }
        name = next.name;
    }
    return name;
}

/** Nivel a partir del cual aparecen formas que no evolucionan por nivel (piedra, intercambio, amistad). */
const ITEM_EVOLUTION_LEVEL = 35;

/**
 * Forma que le corresponde a un pokemon que APARECE (salvaje o entrenador al azar) con su nivel:
 * si su nivel no llega al de su evolución, baja a la forma anterior (un Ivysaur de nivel 4 sale
 * como Bulbasaur). Las formas que evolucionan con piedra, intercambio o amistad solo salen desde
 * el nivel 35. No baja a formas bebé ni a especies por encima de `maxId` (MAX_POKEMON).
 * Solo para pokemon nuevos: a los del jugador nunca se les quita una evolución (ver `evolve`).
 */
const formForLevel = (pokemon, maxId = Infinity) => {
    const chain = pokemon.evolutions || [];
    let i = chain.findIndex((evolution) => evolution.name === pokemon.name);
    if (i === -1) return pokemon.name;
    const reachable = (stage) => (stage.trigger === "level-up" && stage.level != null
        ? pokemon.level >= stage.level
        : pokemon.level >= ITEM_EVOLUTION_LEVEL);
    const allowed = (stage) => !stage.isBaby && !(stage.id && stage.id > maxId);
    while (i > 0 && !reachable(chain[i]) && allowed(chain[i - 1])) {
        i--;
    }
    return chain[i].name;
}

export {
    isEvolving,
    getEvolutions,
    evolve,
    formForLevel,
    ITEM_EVOLUTION_LEVEL,
}

export default {
    isEvolving,
    getEvolutions,
    evolve,
    formForLevel,
}
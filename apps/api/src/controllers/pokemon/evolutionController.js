import speciesController from "./speciesController.js";
import { fetchData } from "./utils.js";
import EvolutionTemplate from "../../models/templates/evolutionChain.js";
import { MAX_POKEMON, EVOLUTION_ITEMS, timeOfDay } from "../../config/pokemon.js";
import { BOND_EVOLVE } from "../../config/bond.js";

/**
 * Cadena evolutiva: lista de fases [{ name, id, from, trigger, level, item, heldItem, timeOfDay, isBaby }].
 * `from` es la fase anterior (null en la primera), así que las ramas (Eevee, Poliwhirl, Gloom...)
 * son varias fases con el mismo `from`.
 *
 * trigger:
 *   level-up    por nivel (`level`)
 *   use-item    con una piedra u objeto (`item.name`)
 *   trade       por intercambio, con objeto equipado (`heldItem`) o sin él
 *   friendship  por amistad (con la Campana alivio), a veces según la hora (`timeOfDay`)
 *   other       métodos que el juego no tiene (Shedinja...): no evoluciona
 *
 * Las cadenas antiguas guardadas en los pokemon no tienen `from`: se leen como una línea.
 */

const speciesId = (species) => Number(species?.url?.match(/\/(\d+)\/?$/)?.[1]) || null;

/**
 * Elige, de las formas de evolucionar de PokeAPI, la primera que el juego sabe hacer
 * (solo con objetos que existen en el juego: Slowking por Roca del rey, no por la Corona de Galar).
 */
const parseDetails = (details = []) => {
    const known = (item) => !item || EVOLUTION_ITEMS.includes(item.name);
    const byLevel = details.find((d) => d.trigger?.name === "level-up" && d.min_level != null);
    if (byLevel) return { trigger: "level-up", level: byLevel.min_level };
    const byItem = details.find((d) => d.trigger?.name === "use-item" && d.item && known(d.item));
    if (byItem) return { trigger: "use-item", item: { name: byItem.item.name } };
    const byTrade = details.find((d) => d.trigger?.name === "trade" && known(d.held_item));
    if (byTrade) return { trigger: "trade", heldItem: byTrade.held_item?.name || null };
    const byFriendship = details.find((d) => d.trigger?.name === "level-up" && d.min_happiness != null);
    if (byFriendship) return { trigger: "friendship", timeOfDay: byFriendship.time_of_day || null };
    return { trigger: "other" };
};

/** Árbol de PokeAPI -> lista de fases, sin las especies por encima de `maxId`. */
const getEvolutionChainData = (evolutionChain, maxId = MAX_POKEMON) => {
    const stages = [];
    const walk = (node, from) => {
        const id = speciesId(node.species);
        const inGame = !id || id <= maxId;
        if (inGame) {
            stages.push({
                name: node.species.name,
                id,
                from,
                level: from ? undefined : 0,
                ...(from ? parseDetails(node.evolution_details) : { trigger: "level-up" }),
                isBaby: Boolean(node.is_baby),
            });
        }
        // Si una fase no está en el juego (p. ej. un bebé de una generación posterior), sus
        // evoluciones cuelgan de la anterior que sí esté (o empiezan la cadena)
        for (const next of node.evolves_to || []) walk(next, inGame ? node.species.name : from);
    };
    walk(evolutionChain.chain, null);
    return stages;
};

const getEvolutionChain = async (species) => {
    const evolutionChainUrl = species.evolution_chain.url;
    const existingEvolutionChain = await EvolutionTemplate.findOne({ url: evolutionChainUrl }).lean();
    if (existingEvolutionChain) {
        return existingEvolutionChain;
    }
    const [error, data] = await fetchData(evolutionChainUrl);
    if (error) {
        throw error;
    }
    await EvolutionTemplate.create({ ...data, url: evolutionChainUrl });
    return data;
};

/** Cadena actual de un pokemon (desde la base de datos; se descarga si falta). */
const getEvolutions = async (pokemon) => {
    const species = await speciesController.getSpecies(pokemon.id || pokemon);
    const evolutionChain = await getEvolutionChain(species);
    return getEvolutionChainData(evolutionChain);
};

/** Admite las cadenas antiguas (una línea sin `from`). */
const normalize = (chain = []) =>
    (chain.some((stage) => "from" in stage)
        ? chain
        : chain.map((stage, i) => ({ ...stage, from: i === 0 ? null : chain[i - 1].name })));

const childrenOf = (chain, name) => chain.filter((stage) => stage.from === name);

/**
 * Forma que le toca por nivel a un pokemon que sube de nivel: avanza mientras alguna evolución
 * sea por nivel y lo tenga. Si hay varias (Wurmple, Tyrogue), una al azar.
 * Con vínculo alto (BOND_EVOLVE, ver config/bond.js) también evolucionan los de amistad, a su hora si la tienen.
 * Nunca retrocede ni evoluciona sola con piedra o intercambio.
 */
const evolve = (pokemon, random = Math.random, { now = new Date(), time = null } = {}) => {
    const chain = normalize(pokemon.evolutions);
    if (!chain.some((stage) => stage.name === pokemon.name)) return pokemon.name;
    const bonded = Boolean(pokemon.owner) && (pokemon.friendship ?? 0) >= BOND_EVOLVE;
    const byFriendship = (stage) => bonded && stage.trigger === "friendship" && (!stage.timeOfDay || stage.timeOfDay === (time || timeOfDay(now)));
    let name = pokemon.name;
    for (;;) {
        const options = childrenOf(chain, name).filter((stage) => !stage.isBaby
            && ((stage.trigger === "level-up" && stage.level != null && stage.level <= pokemon.level) || byFriendship(stage)));
        if (options.length === 0) return name;
        name = options[Math.floor(random() * options.length)].name;
    }
};

/** ¿Le toca evolucionar por nivel? */
const isEvolving = (pokemon) => evolve(pokemon) !== pokemon.name;

/** Nivel a partir del cual aparecen formas que no evolucionan por nivel (piedra, intercambio, amistad). */
const ITEM_EVOLUTION_LEVEL = 35;

/**
 * Forma que le corresponde a un pokemon que APARECE (salvaje o entrenador al azar) con su nivel:
 * si su nivel no llega al de su evolución, baja a la forma anterior (un Ivysaur de nivel 4 sale
 * como Bulbasaur). Las formas que evolucionan con piedra, intercambio o amistad solo salen desde
 * el nivel 35. No baja a formas bebé ni a especies por encima de `maxId`.
 * Solo para pokemon nuevos: a los del jugador nunca se les quita una evolución (ver `evolve`).
 */
const formForLevel = (pokemon, maxId = Infinity) => {
    const chain = normalize(pokemon.evolutions);
    let stage = chain.find((s) => s.name === pokemon.name);
    if (!stage) return pokemon.name;
    const reachable = (s) => (s.trigger === "level-up" && s.level != null
        ? pokemon.level >= s.level
        : pokemon.level >= ITEM_EVOLUTION_LEVEL);
    const allowed = (s) => s && !s.isBaby && !(s.id && s.id > maxId);
    while (stage.from && !reachable(stage)) {
        const previous = chain.find((s) => s.name === stage.from);
        if (!allowed(previous)) break;
        stage = previous;
    }
    return stage.name;
};

/**
 * Evolución que consigue un objeto (ver items.js): piedra (`use-item`), Cable de enlace (intercambio
 * sin objeto), objetos de intercambio (Roca del rey, Revestimiento metálico...) o Campana alivio
 * (amistad; Eevee da Espeon de día y Umbreon de noche). Devuelve el nombre o null.
 */
const evolutionWithItem = (pokemon, key, item, { now = new Date(), time = null } = {}) => {
    const options = childrenOf(normalize(pokemon.evolutions), pokemon.name);
    const match = options.find((stage) => {
        if (item.trigger === "trade") return stage.trigger === "trade" && !stage.heldItem;
        if (item.trigger === "trade-item") return stage.trigger === "trade" && stage.heldItem === key;
        if (item.trigger === "friendship") {
            return stage.trigger === "friendship" && (!stage.timeOfDay || stage.timeOfDay === (time || timeOfDay(now)));
        }
        return stage.trigger === "use-item" && stage.item?.name === key;
    });
    return match?.name || null;
};

export {
    isEvolving,
    getEvolutions,
    getEvolutionChainData,
    evolve,
    formForLevel,
    evolutionWithItem,
    ITEM_EVOLUTION_LEVEL,
};

export default {
    isEvolving,
    getEvolutions,
    evolve,
    formForLevel,
    evolutionWithItem,
};

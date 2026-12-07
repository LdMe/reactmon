import dotenv from "dotenv";
import Pokemon from "../../models/pokemon.js";
import User from "../../models/user.js";
import PokemonTemplate from "../../models/templates/pokemon.js";
import { getReducedTypeData, getTypesData } from "./typeController.js";
import { filterMovesByLevel, getMoveIdFromName, getNRandomUniqueMovesForLevel, getReducedMoveDataFromDb, getMoveData, changeBadMoveForGoodMove, addMove } from "./moveController.js";
import { getMaxHp, randomizeStatValues, copyStatMultipliers } from "./statsController.js";
import evolutionController,{ evolve, getEvolutions } from "./evolutionController.js";
import speciesController from "./speciesController.js";
import { fetchData, findOrCreate } from "./utils.js";
import zoneController from "./zoneController.js";
import { STARTER_LINE_IDS } from "../../../content/regions.js";
import { spawnTable, pickSpawn, RUMOR_BOOST } from "../../spawns.js";
import { eventSpawnOptions, eventMultiplierSync } from "../../events.js";
import { getSettings } from "../../settings.js";

dotenv.config();

const pokemonUrl = 'https://pokeapi.co/api/v2/pokemon';

/** Habilidad al azar entre las no ocultas de la especie (o null). */
const pickAbility = (abilities = []) => {
    const normal = abilities.filter((a) => !a.is_hidden && a.ability?.name);
    return normal.length ? normal[Math.floor(Math.random() * normal.length)].ability.name : null;
};
import { MAX_POKEMON } from "../../config/pokemon.js";
import { genderFor } from "../../config/breeding.js";

/** Descarga (lo que falte de) las especies 1..MAX_POKEMON con sus tipos, especie y cadena evolutiva. */
const fetchAllPokemonsFromApi = async ({ onProgress } = {}) => {
    const failed = [];
    for (let i = 1; i <= MAX_POKEMON; i++) {
        try {
            const pokemon = await fetchPokemon(i);
            if (!pokemon) throw new Error("sin datos");
            await getTypesData(pokemon);
            await evolutionController.getEvolutions(pokemon);
        } catch (error) {
            failed.push(i);
        }
        onProgress?.(i, MAX_POKEMON);
    }
    return failed;
}

const fetchPokemon = async (idOrName) => {
    try {
        const existingPokemon = await PokemonTemplate.findOne({ $or: [{ id: idOrName }, { name: idOrName }] });

        if (existingPokemon) {
            return existingPokemon;
        }
        // Sin índice único: si dos peticiones la piden a la vez, solo una la descarga y la guarda
        return await findOrCreate(`pokemon:${idOrName}`,
            () => PokemonTemplate.findOne({ $or: [{ id: idOrName }, { name: idOrName }] }),
            async () => {
                const [error, data] = await fetchData(`${pokemonUrl}/${idOrName}`);
                if (error) throw error;
                return PokemonTemplate.create(getReducedPokemonData(data));
            });
    } catch (error) {
        console.error(error);
        return null;
    }
};


const getNewPokemon = async (id, options = {}) => {
    // adjustForm: pokemon que aparece al azar (salvaje o entrenador): se ajusta su forma a su nivel
    // inheritedMoves: nombres de movimientos que van primero (huevos de la guardería); el resto, los de siempre
    // exact: justo esa especie, sin evolucionar por nivel (modo prueba)
    // smartMoves: los entrenadores cambian sus movimientos flojos por buenos (los novatos no)
    const defaultOptions = { level: 5, stats: null, activeMoves: [], inheritedMoves: [], canBeShiny: false, shinyChance: 0.01, save: false, trainer: false, adjustForm: false, exact: false, smartMoves: true };
    const { level, stats, activeMoves, inheritedMoves, canBeShiny, shinyChance, save, trainer, adjustForm, exact, smartMoves } = { ...defaultOptions, ...options };
    try {

        let pokemon = await fetchPokemon(id);
        pokemon.level = Math.min(level, 100);
        let evolutions = await evolutionController.getEvolutions(pokemon);
        pokemon.evolutions = evolutions;

        if (adjustForm) {
            const formName = evolutionController.formForLevel(pokemon, MAX_POKEMON);
            if (formName !== pokemon.name) {
                const form = await fetchPokemon(formName);
                if (form) {
                    pokemon = form;
                    pokemon.level = Math.min(level, 100);
                    pokemon.evolutions = evolutions;
                }
            }
        }

        const evolvedName = exact ? null : evolutionController.evolve(pokemon);
        if (evolvedName && evolvedName !== pokemon.name) {
            const newPokemon = await fetchPokemon(evolvedName);
            if (newPokemon.id <= MAX_POKEMON) {

                pokemon = newPokemon;
                pokemon.level = level;
                evolutions = await evolutionController.getEvolutions(pokemon);
                pokemon.evolutions = evolutions;

            }
        }
        let newActiveMoves = activeMoves;
        if (newActiveMoves.length === 0) {
            newActiveMoves = await getNRandomUniqueMovesForLevel(pokemon.moves, level, 4);
            if (trainer && smartMoves) {
                newActiveMoves = await changeBadMoveForGoodMove(newActiveMoves, pokemon.moves, level);
            }
        }
        if (inheritedMoves?.length) {
            const inherited = [...new Set(inheritedMoves)].map((name) => ({ name }));
            newActiveMoves = [...inherited, ...newActiveMoves.filter((m) => !inheritedMoves.includes(m?.name))].slice(0, 4);
        }
        const isShiny = canBeShiny && Math.random() < shinyChance;
        if (stats) {
            pokemon.stats = copyStatMultipliers(stats, pokemon.stats);
        } else {
            pokemon.stats = randomizeStatValues(pokemon.stats);
        }
        const types = await getTypesData(pokemon, true);
        const species = await speciesController.getSpecies(pokemon.id);

        const dbActiveMoves = await Promise.all(newActiveMoves.map(async (move) => {
            const moveData = await getMoveData(move, true);
            return moveData;
        }));

        const newPokemon = {
            name: pokemon.name,
            level: level,
            sprites: pokemon.sprites,
            stats: pokemon.stats,
            abilities: pokemon.abilities,
            moves: pokemon.moves,
            evolutions: evolutions || [],
            baseHp: pokemon.stats[0].base_stat,
            maxHp: getMaxHp(pokemon),
            hp: getMaxHp(pokemon),
            id: pokemon.id,
            weight: pokemon.weight,
            // Una de las habilidades normales de su especie, al azar
            ability: pickAbility(pokemon.abilities),
            shiny: isShiny,
            gender: genderFor(species?.gender_rate),
            types: types,
            species: species._id,
            activeMoves: dbActiveMoves

        }
        if (save) {
            const newPokemonDb = new Pokemon(newPokemon);
            await newPokemonDb.save();
            return newPokemonDb;
        }
        return newPokemon;
    } catch (error) {
        console.error(error);
        return null;
    }

}
const getLegendaryPokemons = async () => {
    const legendarySpecies = await speciesController.getFilteredSpecies({ $or: [{ is_legendary: true }, { is_mythical: true }] });
    /* const legendaryPokemons = await Promise.all(legendarySpecies.map(async (species) => {
        const pokemon = await PokemonTemplate.findOne({ species: species._id });
        return pokemon;
    })); */
    return legendarySpecies;
}
const canBeFoundInWild = async (pokemonId) => {
    const species = await speciesController.getSpecies(pokemonId);

    if (!species) {
        return false;
    }
    // Los iniciales (y sus evoluciones) tampoco salen salvajes
    if (species.is_baby || species.is_mythical || species.is_legendary || STARTER_LINE_IDS.has(Number(pokemonId))) {
        return false;
    }
    return true;
    
}

/** Cebo: lo que se multiplica la probabilidad de los pokemon del tipo elegido. */
export const LURE_BOOST = 6;

const getNewRandomPokemon = async (level = 5, trainer = false, zone = null, { trail = false, lure = null, time = null, smartMoves = true, rumors = [] } = {}) => {

    if(zone){
        // Especie según la zona, su rareza, la hora y los eventos (ver spawns.js)
        const { extraNames, boosts: eventBoosts, typeBoosts = {} } = await eventSpawnOptions(zone);
        const table = await spawnTable(zone, { extraNames });
        const boosts = { ...eventBoosts };
        // Días de tipo (eventos): los de ese tipo salen más
        for (const entry of table) {
            const boost = (entry.types || []).reduce((m, t) => m * (typeBoosts[t] ?? 1), 1);
            if (boost !== 1) boosts[entry.name] = (boosts[entry.name] ?? 1) * boost;
        }
        if (lure) {
            for (const entry of table) {
                if (entry.types.includes(lure)) boosts[entry.name] = (boosts[entry.name] ?? 1) * LURE_BOOST;
            }
        }
        // Rumores del Diario: esas especies salen bastante más (ver journal.js)
        for (const name of rumors) boosts[name] = (boosts[name] ?? 1) * RUMOR_BOOST;
        const pick = pickSpawn(table, { boosts, trail, time });
        if (!pick) return null;
        // Siguiendo un rastro (explorar), también es algo más fácil que sea shiny
        const shinyChance = getSettings().shinyChance * eventMultiplierSync('shiny') * (trail ? 3 : 1);
        return getNewPokemon(pick.name, { level, trainer, smartMoves, save: true, adjustForm: true, canBeShiny: !trainer, shinyChance });
    }
    let randomId = Math.floor(Math.random() * MAX_POKEMON) + 1;

    while(!await canBeFoundInWild(randomId)) {
        randomId = Math.floor(Math.random() * MAX_POKEMON) + 1;

    }
    const newPokemon = await getNewPokemon(randomId, { level, trainer, smartMoves, adjustForm: true });
    const newPokemonDb = new Pokemon(newPokemon);
    await newPokemonDb.save();
    return newPokemonDb;
}


const getPokemons = async (idList, level = 5) => {
    const pokemons = await Promise.all(idList.map(async (id) => {
        const pokemon = await getNewPokemon(id, { level, canBeShiny: false });
        return pokemon;
    }));
    return pokemons;
}

const getStarterPokemons = async () => {
    const starterPokemons = await getPokemons([1, 4, 7], 5);
    return starterPokemons;
}

const updatePokemon = async (pokemon) => {
    const pokemonFromDb = await Pokemon.findById(pokemon._id);
    pokemonFromDb.name = pokemon.name;
    pokemonFromDb.level = pokemon.level;
    pokemonFromDb.sprites = pokemon.sprites;
    pokemonFromDb.types = pokemon.types;
    pokemonFromDb.stats = pokemon.stats;
    pokemonFromDb.abilities = pokemon.abilities;
    pokemonFromDb.moves = pokemon.moves;
    pokemonFromDb.activeMoves = pokemon.activeMoves;
    pokemonFromDb.evolutions = pokemon.evolutions;
    pokemonFromDb.baseHp = pokemon.baseHp;
    pokemonFromDb.maxHp = pokemon.maxHp;
    pokemonFromDb.hp = pokemon.hp;
    pokemonFromDb.id = pokemon.id;
    pokemonFromDb.shiny = pokemon.shiny;
    await pokemonFromDb.save();
    return pokemonFromDb;

}


/**
 * Convierte un pokemon guardado en su evolución `evolvedName`, conservando nivel,
 * multiplicadores de estadísticas, movimientos, vida, shiny, experiencia y dueño.
 */
const evolveTo = async (pokemonId, evolvedName) => {
    const dbPokemon = await Pokemon.findById(pokemonId);
    if (!dbPokemon) return null;
    const evolvedPokemon = await getNewPokemon(evolvedName, { level: dbPokemon.level, stats: dbPokemon.stats, activeMoves: dbPokemon.activeMoves });
    if (!evolvedPokemon) return null;
    evolvedPokemon._id = dbPokemon._id;
    evolvedPokemon.hp = dbPokemon.hp;
    evolvedPokemon.shiny = dbPokemon.shiny;
    const updated = await updatePokemon(evolvedPokemon);
    // La nueva especie va a la Pokédex de su dueño (vista y capturada)
    if (dbPokemon.owner && updated?.id) {
        const id = Number(updated.id);
        await User.updateOne({ _id: dbPokemon.owner }, { $addToSet: { capturedPokemons: id, seenPokemons: id } });
    }
    return updated;
}

const addLevel = async (pokemonId) => {
    try {

        let dbPokemon = await Pokemon.findById(pokemonId);
        await dbPokemon.populate("owner")
        const owner = dbPokemon.owner;
        if (owner && owner.maxLevel <= dbPokemon.level) {
            return dbPokemon;
        }
        if (dbPokemon.level >= 100) {
            return dbPokemon;
        }
        dbPokemon.level++;
        dbPokemon.maxHp = getMaxHp(dbPokemon);
        // Cadena actual (las guardadas en pokemon antiguos no tienen las ramas ni las generaciones nuevas)
        const freshChain = await evolutionController.getEvolutions(dbPokemon).catch(() => null);
        if (freshChain?.length) dbPokemon.evolutions = freshChain;
        await dbPokemon.save();

        const evolvedPokemonName = await evolutionController.evolve(dbPokemon);
        if (evolvedPokemonName && evolvedPokemonName !== dbPokemon.name) {
            dbPokemon = (await evolveTo(dbPokemon._id, evolvedPokemonName)) || dbPokemon;
        }

        const availableMoves = filterMovesByLevel(dbPokemon.moves, dbPokemon.level);
        const levelMoves = availableMoves.filter((move) => {
            return move.level === dbPokemon.level;
        });
        for (const move of levelMoves) {
            dbPokemon = await addMove(dbPokemon, move);
        }

        return dbPokemon;
    }
    catch (error) {
        console.error(error);
        return null;
    }
}

const getPokemonsFromDb = async (idList = null) => {
    try {
        let pokemons = [];
        if (idList) {
            pokemons = await Pokemon.find({ _id: { $in: idList } });
        }
        else {
            pokemons = await Pokemon.find();
        }
        return pokemons;
    } catch (error) {
        console.error(error);
        return [];
    }
}

const getPokemonByIdFromDb = async (id) => {
    try {
        const pokemon = await Pokemon.findById(id);
        return pokemon;
    } catch (error) {
        console.error(error);
        return null;
    }
}

const getPokemonTemplatesFromDb = async (idList = null) => {

    const ids = idList  && idList.split(",");
    try {
        let pokemons = [];
        if (ids && ids.length > 0) {
            const firstElement = ids[0];
            // if is an mongo _id type
            if (typeof firstElement === "string" && firstElement.length === 24) {
                pokemons = await PokemonTemplate.find({_id:{$in:ids}});
            }
            else{
                pokemons = await PokemonTemplate.find({id:{$in:ids}});
            }
        }
        else {

            pokemons = await PokemonTemplate.find();
        }
        const pokemonsData = await Promise.all(pokemons.map(async (pokemon) => {
            const types = await getTypesData(pokemon);

            pokemon.types = types;
            return pokemon
        }))
        return pokemonsData.sort((a, b) => { return a.id - b.id });
    } catch (error) {
        console.error(error);
        return [];
    }
}

const getPokemonTemplateFromDb = async (id) => {
    try {
        const pokemon = await PokemonTemplate.findById(id);
        return pokemon;
    } catch (error) {
        console.error(error);
        return null;
    }
}



const deletePokemon = async (pokemonId) => {
    try {
        const pokemon = await Pokemon.findById(pokemonId);
        if (!pokemon || pokemon.owner) {
            return null;
        }
        await Pokemon.findByIdAndDelete(pokemonId);
        return pokemon;
    } catch (error) {
        console.error(error);
        return null;
    }
}
/**
 * Reduces the data of a pokemon from external API to save it in the database
 * @param {*} pokemon 
 * @param {Boolean} short - if true, the data is reduced to only the name and sprites
 * @returns Object with the reduced data
 */
const getReducedPokemonData = (pokemon, short = false) => {
    const types = pokemon.types.map((type) => {
        return type.type?.name || type.name || type;
    });
    if (pokemon.moves) {
        pokemon.moves = pokemon.moves.map((move) => {
            return {
                name: move.move.name,
                level: move.version_group_details[0].level_learned_at,
                method: move.version_group_details[0].move_learn_method.name,
                // Todos los métodos con los que lo aprende en algún juego (huevo, MT, tutor...)
                methods: [...new Set(move.version_group_details.map((d) => d.move_learn_method.name))],
            }
        });
    }
    const sprites = {
        front_default: pokemon.sprites.versions['generation-v']['black-white'].animated.front_default,
        front_shiny: pokemon.sprites.versions['generation-v']['black-white'].animated.front_shiny,
        back_default: pokemon.sprites.versions['generation-v']['black-white'].animated.back_default,
        back_shiny: pokemon.sprites.versions['generation-v']['black-white'].animated.back_shiny,
    }
    let nextEvolution = null;
    if (pokemon.evolutions) {
        const currentEvolutionIndex = pokemon.evolutions.findIndex((evolution) => evolution.name === pokemon.name);
        const nextEvolutionIndex = currentEvolutionIndex + 1;
        nextEvolution = nextEvolutionIndex < pokemon.evolutions.length ? pokemon.evolutions[nextEvolutionIndex] : null;
    }
    if (short) {
        const newPokemon = {
            id: pokemon.id,
            _id: pokemon._id,
            name: pokemon.name,
            sprites: sprites,
        }
        return newPokemon;
    }
    const newPokemon = {
        _id: pokemon._id,
        name: pokemon.name,
        names: pokemon.names,
        level: pokemon.level,
        sprites: sprites,
        stats: pokemon.stats,
        abilities: pokemon.abilities,
        activeMoves: pokemon.activeMoves,
        moves: pokemon.moves,
        baseHp: pokemon.baseHp,
        maxHp: pokemon.maxHp,
        hp: pokemon.hp,
        id: pokemon.id,
        weight: pokemon.weight,
        height: pokemon.height,
        shiny: pokemon.shiny,
        types: types,
        nextEvolution: nextEvolution,
        evolutions: pokemon.evolutions,
        species: pokemon.species,
    }
    //PokemonShort.findByIdAndUpdate( pokemon._id ,newPokemon,{ upsert: true  });
    return newPokemon;
}
export default {
    evolveTo,
    getNewPokemon,
    addLevel,
    getNewRandomPokemon,
    getStarterPokemons,
    getPokemons,
    getPokemonsFromDb,
    getPokemonByIdFromDb,
    getPokemonTemplatesFromDb,
    deletePokemon,
    fetchAllPokemonsFromApi,
    fetchPokemon,
    getReducedPokemonData,
    updatePokemon,
    getLegendaryPokemons,

}

export {
    getNewPokemon,
    addLevel,
    getNewRandomPokemon,
    getStarterPokemons,
    getPokemons,
    getPokemonsFromDb,
    getPokemonByIdFromDb,
    getPokemonTemplatesFromDb,
    deletePokemon,
    fetchPokemon,
    getReducedPokemonData,
    updatePokemon,
    getLegendaryPokemons
}
import Habitat from "../../models/templates/habitat.js";
import dotenv from 'dotenv';

dotenv.config();
const base_url = "https://pokeapi.co/api/v2/pokemon-habitat/";
import { MAX_POKEMON } from "../../config/pokemon.js";

const getHabitats = async (req, res) => {
    try {
        let habitats = await Habitat.find();
        if (habitats.length === 0) {
            await saveHabitats();
            habitats = await Habitat.find();
        }
        /* habitats = habitats.map((habitat) => {
            habitat.pokemon_species = filterByMaxPokemon(habitat.pokemon_species, MAX_POKEMON);
            return habitat;
        }); */
        res.status(200).json(habitats);
    } catch (error) {
        res.status(404).json({ message: error.message });
    }
}
const getHabitatFromDB = async (name) => {
    try {

        const habitat = await Habitat.findOne({ name });

        return habitat;
    } catch (error) {
        console.error(error);
        return { error }
    }
}

const fetchHabitat = async (name) => {
    try {
        const data = await fetch(`${base_url}${name}`);
        const habitat = await data.json();
        habitat.pokemon_species = habitat.pokemon_species.map((pokemon) => {
            return {
                name: pokemon.name,
                url: pokemon.url,
                id: pokemon.url.split('/')[6],
            }
        });
        return habitat;
    } catch (error) {
        return error;
    }
}

const fetchHabitats = async () => {
    try {
        const response = await fetch(`${base_url}`);
        const data = await response.json();
        const habitats = await Promise.all(data.results.map(async (habitat) => {
            const habitatRecord = await fetchHabitat(habitat.name);
            return habitatRecord;
        }));
        return habitats;
    } catch (error) {
        return error;
    }
}

const saveHabitats = async () => {
    try {
        const habitats = await fetchHabitats();
        await Promise.all(habitats.map((habitat) => {
            const newHabitat = new Habitat(habitat);
            newHabitat.pokemon_species = filterByMaxPokemon(newHabitat.pokemon_species, MAX_POKEMON);
            return newHabitat.save();
        }));
    } catch (error) {
        return error;
    }
}

/**
 * Descarga los hábitats y actualiza sus especies (hasta MAX_POKEMON). Al subir MAX_POKEMON,
 * los hábitats ya guardados reciben las especies nuevas. Devuelve cuántas especies hay en total.
 */
const syncHabitats = async () => {
    const habitats = await fetchHabitats();
    if (!Array.isArray(habitats)) throw habitats;
    let total = 0;
    for (const habitat of habitats) {
        if (!habitat?.name) continue;
        const species = filterByMaxPokemon(habitat.pokemon_species || [], MAX_POKEMON);
        total += species.length;
        await Habitat.updateOne(
            { name: habitat.name },
            { $set: { names: habitat.names, pokemon_species: species } },
            { upsert: true },
        );
    }
    return total;
}

const filterByMaxPokemon = (pokemon_species, maxPokemon) => {
    return pokemon_species.filter((pokemon) => {
        return parseInt(pokemon.id) <= maxPokemon;
    });
}
export default {
    getHabitats,
    getHabitatFromDB,
    saveHabitats,
    syncHabitats,
}
export {
    getHabitats,
    getHabitatFromDB,
    syncHabitats,
    saveHabitats,
}
import { fetchData, findOrCreate } from "./utils.js";
import SpeciesTemplate from "../../models/templates/species.js";
const speciesUrl = 'https://pokeapi.co/api/v2/pokemon-species';
const getSpecies = async (pokemonId) => {
    const oldSpecies = await SpeciesTemplate.findOne({ id: pokemonId });
    if (oldSpecies) {
        return oldSpecies;
    }
    // Antes se guardaba sin esperar y se devolvía el JSON de PokeAPI (sin _id): el pokemon nuevo
    // se quedaba sin referencia a su especie y dos peticiones a la vez chocaban con el índice único
    return findOrCreate(`species:${pokemonId}`, () => SpeciesTemplate.findOne({ id: pokemonId }), async () => {
        const [error, data] = await fetchData(speciesUrl + `/${pokemonId}`);
        if (error) {
            throw error;
        }
        data.habitat = data.habitat?.name ?? null;
        return SpeciesTemplate.create(data);
    });
}
const getFilteredSpecies = async (filter) => {
    const species = await SpeciesTemplate.find(filter);
    return species;
}

export {
    getSpecies,
    getFilteredSpecies
}

export default {
    getSpecies,
    getFilteredSpecies
}

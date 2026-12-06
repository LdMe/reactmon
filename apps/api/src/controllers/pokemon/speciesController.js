import { fetchData, findOrCreate } from "./utils.js";
import SpeciesTemplate from "../../models/templates/species.js";
const speciesUrl = 'https://pokeapi.co/api/v2/pokemon-species';

/** Descripción (la más reciente en castellano) y categoría de una especie de PokeAPI. */
const spanishTexts = (data) => {
    const texts = (data?.flavor_text_entries || []).filter((e) => e.language?.name === 'es')
        .map((e) => String(e.flavor_text || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const genus = (data?.genera || []).find((g) => g.language?.name === 'es')?.genus || '';
    return { description_es: texts.at(-1) || '', genus_es: genus };
};

/**
 * Descripción de la Pokédex y categoría de una especie: { description, genus }. Las especies guardadas
 * antes no las tienen: se piden a PokeAPI una vez y se guardan.
 */
const speciesText = async (pokemonId) => {
    const species = await getSpecies(pokemonId);
    if (!species) return { description: '', genus: '' };
    if (typeof species.description_es !== 'string') {
        const [error, data] = await fetchData(speciesUrl + `/${pokemonId}`);
        if (!error && data) {
            const texts = spanishTexts(data);
            await SpeciesTemplate.updateOne({ _id: species._id }, { $set: texts });
            return { description: texts.description_es, genus: texts.genus_es };
        }
        return { description: '', genus: '' };
    }
    return { description: species.description_es, genus: species.genus_es || '' };
};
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
        return SpeciesTemplate.create({ ...data, ...spanishTexts(data) });
    });
}
const getFilteredSpecies = async (filter) => {
    const species = await SpeciesTemplate.find(filter);
    return species;
}

export {
    getSpecies,
    getFilteredSpecies,
    speciesText,
}

export default {
    getSpecies,
    getFilteredSpecies,
    speciesText,
}

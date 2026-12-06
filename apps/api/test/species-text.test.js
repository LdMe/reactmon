import { describe, test, expect } from '@jest/globals';
import SpeciesTemplate from '../src/models/templates/species.js';
import { speciesText } from '../src/controllers/pokemon/speciesController.js';

describe('descripción de la especie', () => {
    test('la guardada se usa; sin ella (y sin PokeAPI) sale vacía y no se guarda nada', async () => {
        await SpeciesTemplate.create({ id: 1, name: 'bulbasaur', description_es: 'Una semilla rara.', genus_es: 'Pokémon Semilla' });
        expect(await speciesText(1)).toEqual({ description: 'Una semilla rara.', genus: 'Pokémon Semilla' });
        await SpeciesTemplate.create({ id: 4, name: 'charmander' });
        expect(await speciesText(4)).toEqual({ description: '', genus: '' });
        expect((await SpeciesTemplate.findOne({ id: 4 }).lean()).description_es).toBeUndefined();
    });
});

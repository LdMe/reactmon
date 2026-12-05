/**
 * Cría en la guardería: sexo de los pokemon y qué pareja puede tener huevos.
 * La herencia de stats está en config/breeding.js.
 */
import Pokemon from './models/pokemon.js';
import SpeciesTemplate from './models/templates/species.js';
import evolutionController from './controllers/pokemon/evolutionController.js';
import { MAX_POKEMON } from './config/pokemon.js';
import { genderFor } from './config/breeding.js';

/**
 * Los pokemon guardados antes de que existiera el sexo no lo tienen: se sortea una vez con el
 * gender_rate de su especie y se guarda. Cambia los objetos recibidos.
 */
export const ensureGenders = async (pokemons, random = Math.random) => {
    const missing = pokemons.filter((p) => p && p.gender === undefined);
    if (missing.length === 0) return pokemons;
    const ids = [...new Set(missing.map((p) => Number(p.id)))];
    const species = await SpeciesTemplate.find({ id: { $in: ids } }, { id: 1, gender_rate: 1 }).lean();
    const rates = new Map(species.map((s) => [Number(s.id), s.gender_rate]));
    const writes = missing.map((p) => {
        const gender = genderFor(rates.has(Number(p.id)) ? rates.get(Number(p.id)) : 4, random);
        p.gender = gender;
        return { updateOne: { filter: { _id: p._id }, update: { $set: { gender } } } };
    });
    await Pokemon.bulkWrite(writes);
    return pokemons;
};

/** Especie con la que nace el huevo: la primera fase de su cadena que esté en el juego. */
export const eggSpecies = async (pokemon) => {
    const chain = await evolutionController.getEvolutions(pokemon).catch(() => []);
    let stage = chain.find((s) => s.name === pokemon.name);
    while (stage?.from) {
        const previous = chain.find((s) => s.name === stage.from);
        if (!previous || (previous.id && previous.id > MAX_POKEMON)) break;
        stage = previous;
    }
    return stage?.name || pokemon.name;
};

/** ¿Puede criar? (no los legendarios, míticos ni los del grupo "sin huevos"). */
export const canBreed = (species) => Boolean(species) && !species.is_legendary && !species.is_mythical
    && !(species.egg_groups || []).some((g) => (g?.name ?? g) === 'no-eggs');

const isDitto = (p) => p.name === 'ditto';
const cap = (name) => String(name || '').charAt(0).toUpperCase() + String(name || '').slice(1);

/**
 * ¿Puede tener huevos esta pareja? Cada padre: { name, gender, base (especie base), species }.
 * Devuelve { ok: true, species: especie del huevo } o { ok: false, reason }.
 *   - Macho y hembra de la misma familia evolutiva, o cualquiera que pueda criar con un Ditto.
 *   - Los que no tienen sexo solo crían con Ditto. Dos Ditto, no.
 */
export const pairInfo = (a, b) => {
    for (const p of [a, b]) {
        if (!canBreed(p.species)) return { ok: false, reason: `${cap(p.name)} no puede tener huevos` };
    }
    if (isDitto(a) && isDitto(b)) return { ok: false, reason: 'Dos Ditto no pueden tener huevos' };
    if (isDitto(a) || isDitto(b)) return { ok: true, species: isDitto(a) ? b.base : a.base };
    if (a.base !== b.base) return { ok: false, reason: 'Tienen que ser de la misma familia (o que uno sea un Ditto)' };
    const genderless = [a, b].find((p) => !p.gender);
    if (genderless) return { ok: false, reason: `${cap(genderless.name)} no tiene sexo: solo puede criar con un Ditto` };
    if (a.gender === b.gender) return { ok: false, reason: 'Hacen falta un macho y una hembra' };
    return { ok: true, species: a.base };
};

/** Datos de un padre para pairInfo (especie base y plantilla de especie). */
export const parentInfo = async (pokemon) => {
    const [base, species] = await Promise.all([
        eggSpecies(pokemon),
        SpeciesTemplate.findOne({ id: Number(pokemon.id) }, { id: 1, is_legendary: 1, is_mythical: 1, egg_groups: 1, capture_rate: 1 }).lean(),
    ]);
    return { name: pokemon.name, gender: pokemon.gender ?? null, base, species };
};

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
const groupsOf = (p) => (p.species?.egg_groups || []).map((g) => g?.name ?? g).filter(Boolean);

/**
 * ¿Puede tener huevos esta pareja? (como en Oro y Plata). Cada padre: { name, gender, species, base? }.
 *   - Macho y hembra que compartan algún grupo huevo, aunque sean de especies distintas.
 *   - Ditto cría con cualquiera que pueda criar (también los que no tienen sexo); dos Ditto, no.
 *   - Los que no tienen sexo solo crían con Ditto.
 *   - El huevo es de la especie (base) de la madre; con Ditto, de la del otro padre.
 * Devuelve { ok: true, mother, father, species } (species = base de la madre, si se conoce)
 * o { ok: false, reason }. `father` es el macho (o null con Ditto + hembra / sin sexo).
 */
export const pairInfo = (a, b) => {
    for (const p of [a, b]) {
        if (!canBreed(p.species)) return { ok: false, reason: `${cap(p.name)} no puede tener huevos` };
    }
    if (isDitto(a) && isDitto(b)) return { ok: false, reason: 'Dos Ditto no pueden tener huevos' };
    if (isDitto(a) || isDitto(b)) {
        const other = isDitto(a) ? b : a;
        return { ok: true, mother: other, father: other.gender === 'male' ? other : null, species: other.base };
    }
    const genderless = [a, b].find((p) => !p.gender);
    if (genderless) return { ok: false, reason: `${cap(genderless.name)} no tiene sexo: solo puede criar con un Ditto` };
    if (a.gender === b.gender) return { ok: false, reason: 'Hacen falta un macho y una hembra' };
    const shared = groupsOf(a).filter((g) => groupsOf(b).includes(g));
    if (shared.length === 0) return { ok: false, reason: `${cap(a.name)} y ${cap(b.name)} no son compatibles (no comparten grupo huevo)` };
    const mother = a.gender === 'female' ? a : b;
    const father = mother === a ? b : a;
    return { ok: true, mother, father, species: mother.base };
};

/** Lo que se enseña de una pareja: { ok, species, reason } sin los objetos de los padres. */
export const pairSummary = (pair) => (pair ? { ok: pair.ok, ...(pair.ok ? { species: pair.species, mother: pair.mother.name } : { reason: pair.reason }) } : null);

const SPECIES_FIELDS = { id: 1, is_legendary: 1, is_mythical: 1, egg_groups: 1, capture_rate: 1, gender_rate: 1 };

/** Datos de un padre para pairInfo (con la especie base, que necesita la cadena evolutiva). */
export const parentInfo = async (pokemon) => {
    const [base, species] = await Promise.all([
        eggSpecies(pokemon),
        SpeciesTemplate.findOne({ id: Number(pokemon.id) }, SPECIES_FIELDS).lean(),
    ]);
    return { name: pokemon.name, gender: pokemon.gender ?? null, base, species, pokemon };
};

/**
 * Compatibilidad de un pokemon con cada candidato (para avisar antes de dejarlo en la guardería):
 * { [id]: { ok, reason?, mother? } }. Sin la especie del huevo, que necesita la cadena evolutiva.
 */
export const compatibilityWith = async (partner, candidates) => {
    const ids = [...new Set([partner, ...candidates].map((p) => Number(p.id)))];
    const species = new Map((await SpeciesTemplate.find({ id: { $in: ids } }, SPECIES_FIELDS).lean()).map((s) => [Number(s.id), s]));
    const info = (p) => ({ name: p.name, gender: p.gender ?? null, species: species.get(Number(p.id)) });
    const a = info(partner);
    return Object.fromEntries(candidates.map((c) => {
        const pair = pairInfo(a, info(c));
        return [String(c._id), pair.ok ? { ok: true, mother: pair.mother.name } : { ok: false, reason: pair.reason }];
    }));
};

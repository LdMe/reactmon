/**
 * Aplica el contenido por defecto (content/gen1.js) a la base de datos sin pisar nada:
 * - Zonas: crea las que falten y rellena solo lo que esté vacío (descripción, orden, medallas,
 *   especies, entrenadores). Lo editado en el panel se respeta.
 * - Gimnasios: crea el de cada zona que no tenga uno. Si ya existe uno con ese nombre sin zona, lo une.
 * - Liga: la crea si no hay ninguna.
 * Las especies que no estén descargadas se saltan (con aviso).
 */
import Zone from './models/templates/zone.js';
import Gym from './models/gym.js';
import Type from './models/templates/type.js';
import PokemonTemplate from './models/templates/pokemon.js';

const typeIds = async (names) => (await Type.find({ name: { $in: names } }, { _id: 1 }).lean()).map((t) => t._id);

/** Entrenadores de gimnasio con las especies por nombre -> con el número de especie de la BD. */
const resolveTrainers = async (trainers, log) => {
    const names = [...new Set(trainers.flatMap((t) => t.pokemons.map((p) => p.name)))];
    const templates = await PokemonTemplate.find({ name: { $in: names } }, { id: 1, name: 1 }).lean();
    const byName = new Map(templates.map((t) => [t.name, t]));
    const missing = names.filter((n) => !byName.has(n));
    if (missing.length) log(`  Especies sin descargar (se saltan): ${missing.join(', ')}`);
    return trainers
        .map((t) => ({
            name: t.name,
            pokemons: t.pokemons.filter((p) => byName.has(p.name)).map((p) => ({ id: String(byName.get(p.name).id), name: p.name, level: p.level })),
        }))
        .filter((t) => t.pokemons.length > 0);
};

const gymDoc = async (data, log) => ({
    name: data.name,
    leader: data.leader || '',
    types: await typeIds(data.types || []),
    maxLevel: data.maxLevel,
    dialogue: data.dialogue || {},
    trainers: await resolveTrainers(data.trainers, log),
    rewards: {
        levelBonus: data.rewards?.levelBonus ?? null,
        items: data.rewards?.items || [],
        pokemon: data.rewards?.pokemon || { species: '', level: 0 },
        pack: data.rewards?.pack || '',
    },
});

export const applyContent = async ({ zones = [], league = null, generation = 1 }, log = console.log) => {
    const summary = { zonesCreated: 0, zonesFilled: 0, gymsCreated: 0, gymsSkipped: [], league: false };
    for (const z of zones) {
        let zone = await Zone.findOne({ name: z.name });
        const created = !zone;
        if (!zone) zone = new Zone({ name: z.name, habitat: z.habitat, generations: [generation] });
        let changed = created;
        const fill = (key, value, empty) => {
            if (value === undefined || value === null) return;
            if (!empty(zone[key])) return;
            if (JSON.stringify(zone[key] ?? null) === JSON.stringify(value)) return;
            zone[key] = value;
            changed = true;
        };
        fill('description', z.description, (v) => !v);
        fill('order', z.order, (v) => !v);
        fill('requiredBadges', z.requiredBadges, (v) => !v);
        fill('requiredChampion', z.requiredChampion, (v) => !v);
        fill('pokemon_species', z.spawn, (v) => !v?.length);
        fill('trainers', z.trainers, (v) => !v?.length);
        fill('generations', [generation], (v) => !v?.length);
        if (changed) {
            await zone.save();
            if (created) summary.zonesCreated += 1; else summary.zonesFilled += 1;
        }

        if (!z.gym) continue;
        if (zone.gym && (await Gym.exists({ _id: zone.gym }))) {
            summary.gymsSkipped.push(`${z.name} (ya tiene gimnasio)`);
            continue;
        }
        let gym = await Gym.findOne({ name: z.gym.name });
        if (gym && gym.zone && String(gym.zone) !== String(zone._id)) {
            summary.gymsSkipped.push(`${z.name} (${z.gym.name} ya está en otra zona)`);
            continue;
        }
        if (!gym) {
            gym = await Gym.create({ ...(await gymDoc(z.gym, log)), zone: zone._id });
            summary.gymsCreated += 1;
        } else {
            gym.zone = zone._id;
            await gym.save();
        }
        zone.gym = gym._id;
        await zone.save();
    }

    if (league && !(await Gym.exists({ league: true }))) {
        await Gym.create({ ...(await gymDoc(league, log)), league: true });
        summary.league = true;
    }
    return summary;
};

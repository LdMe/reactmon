/**
 * Aplica el contenido por defecto (content/gen1.js) a la base de datos.
 *
 * Sin opciones no pisa nada:
 * - Zonas: crea las que falten y rellena solo lo que esté vacío (descripción, orden, medallas,
 *   especies, entrenadores). Lo editado en el panel se respeta.
 * - Gimnasios: crea el de cada zona que no tenga uno. Si ya existe uno con ese nombre sin zona, lo une.
 * - Liga: la crea si no hay ninguna.
 *
 * Con opciones (npm run seed -- --update-zones / --update-gyms, ver scripts/seed.js):
 * - updateZones: sobrescribe en las zonas del contenido la descripción, orden, requisitos, especies,
 *   entrenadores y generación (no toca imágenes, rarezas ni nivel de los salvajes).
 * - updateGyms: sobrescribe el gimnasio de cada zona (sea cual sea, p. ej. uno de prueba) y la Liga con
 *   el del contenido; si una zona ya no debe tener gimnasio, se le quita y se borra.
 * - dryRun: no guarda nada; solo cuenta lo que haría (en `summary.actions`).
 * Las especies que no estén descargadas se saltan (con aviso).
 */
import Zone from './models/templates/zone.js';
import Gym from './models/gym.js';
import Type from './models/templates/type.js';
import PokemonTemplate from './models/templates/pokemon.js';
import { DEFAULT_REGION } from './regions.js';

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

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export const applyContent = async ({ zones = [], league = null, generation = 1, region = DEFAULT_REGION }, log = console.log,
    { updateZones = false, updateGyms = false, dryRun = false } = {}) => {
    const summary = { zonesCreated: 0, zonesFilled: 0, zonesUpdated: 0, gymsCreated: 0, gymsUpdated: 0, gymsRemoved: 0, gymsSkipped: [], league: false, leagueUpdated: false, actions: [] };
    const act = (text) => summary.actions.push(text);
    const save = (doc) => (dryRun ? null : doc.save());

    for (const z of zones) {
        let zone = await Zone.findOne({ name: z.name });
        const created = !zone;
        if (!zone) zone = new Zone({ name: z.name, habitat: z.habitat, generations: [generation], region });
        const changedKeys = [];
        // Sin --update-zones solo se rellena lo vacío; con él, se sobrescribe
        const put = (key, value, empty) => {
            if (value === undefined || value === null) return;
            if (!updateZones && !empty(zone[key])) return;
            if (same(zone[key], value)) return;
            zone[key] = value;
            changedKeys.push(key);
        };
        put('description', z.description, (v) => !v);
        put('order', z.order, (v) => !v);
        put('requiredBadges', z.requiredBadges, (v) => !v);
        put('requiredChampion', Boolean(z.requiredChampion), (v) => !v);
        put('pokemon_species', z.spawn || [], (v) => !v?.length);
        put('trainers', z.trainers, (v) => !v?.length);
        put('generations', [generation], (v) => !v?.length);
        put('region', region, (v) => !v);
        if (created || changedKeys.length) {
            await save(zone);
            if (created) {
                summary.zonesCreated += 1;
                act(`Zona creada: ${z.name}`);
            } else if (updateZones) {
                summary.zonesUpdated += 1;
                act(`Zona actualizada: ${z.name} (${changedKeys.join(', ')})`);
            } else {
                summary.zonesFilled += 1;
                act(`Zona completada: ${z.name} (${changedKeys.join(', ')})`);
            }
        }

        const current = zone.gym ? await Gym.findById(zone.gym) : null;

        // La zona ya no debe tener gimnasio (p. ej. el Santuario, ahora post-juego)
        if (!z.gym) {
            if (current && updateGyms) {
                act(`Gimnasio quitado y borrado: ${current.name} (${z.name} ya no tiene gimnasio)`);
                summary.gymsRemoved += 1;
                if (!dryRun) {
                    await Gym.deleteOne({ _id: current._id });
                    zone.gym = undefined;
                    await zone.save();
                }
            }
            continue;
        }

        if (current) {
            if (!updateGyms) {
                summary.gymsSkipped.push(`${z.name} (ya tiene gimnasio: ${current.name})`);
                continue;
            }
            // Se sobrescribe el gimnasio que tenga la zona (se conserva su _id: las medallas ganadas siguen valiendo)
            Object.assign(current, await gymDoc(z.gym, log), { zone: zone._id });
            await save(current);
            summary.gymsUpdated += 1;
            act(`Gimnasio actualizado: ${z.name} -> ${z.gym.name}`);
            continue;
        }
        let gym = await Gym.findOne({ name: z.gym.name, league: { $ne: true } });
        if (gym && gym.zone && String(gym.zone) !== String(zone._id)) {
            summary.gymsSkipped.push(`${z.name} (${z.gym.name} ya está en otra zona)`);
            continue;
        }
        if (!gym) {
            act(`Gimnasio creado: ${z.gym.name} (${z.name})`);
            summary.gymsCreated += 1;
            if (dryRun) continue;
            gym = await Gym.create({ ...(await gymDoc(z.gym, log)), zone: zone._id });
        } else {
            act(`Gimnasio unido a su zona: ${z.gym.name} (${z.name})`);
            if (updateGyms) Object.assign(gym, await gymDoc(z.gym, log));
            gym.zone = zone._id;
            await save(gym);
        }
        zone.gym = gym._id;
        await save(zone);
    }

    if (league) {
        // La Liga de la región (las de antes de las regiones, sin región, son la de Auria)
        const existing = await Gym.findOne({ league: true, region })
            || (region === DEFAULT_REGION ? await Gym.findOne({ league: true, region: { $in: [null, undefined] } }) : null);
        if (!existing) {
            act(`Liga creada: ${league.name}`);
            summary.league = true;
            if (!dryRun) await Gym.create({ ...(await gymDoc(league, log)), league: true, region });
        } else if (updateGyms) {
            Object.assign(existing, await gymDoc(league, log), { league: true, region });
            await save(existing);
            summary.leagueUpdated = true;
            act(`Liga actualizada: ${existing.name}`);
        }
    }
    return summary;
};

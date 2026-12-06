/**
 * Prepara una base de datos vacía: descarga de PokeAPI los pokemon (hasta MAX_POKEMON, 386 por defecto:
 * tres generaciones),
 * sus tipos, especies, evoluciones, hábitats y todos los movimientos que pueden aprender (con su
 * descripción), y crea las zonas de zones.json. Para todo de una vez (datos e imágenes): npm run setup.
 * En una base de datos existente completa lo que falte (p. ej. los efectos de los movimientos).
 * Es idempotente: lo que ya existe no se vuelve a descargar ni a crear.
 *
 *   npm run seed                          (con el .env de apps/api)
 *   docker compose exec api npm run seed  (en el servidor)
 *
 * Tarda varios minutos: hace cientos de peticiones a PokeAPI.
 * Los gimnasios no se crean aquí: se crean desde la vista de administración.
 */
import { readFile } from 'fs/promises';
import mongoose from 'mongoose';
import connection from '../src/config/db.js';
import Zone from '../src/models/templates/zone.js';
import pokemonController from '../src/controllers/pokemon/pokemonController.js';
import { syncHabitats } from '../src/controllers/pokemon/habitatController.js';
import { MAX_POKEMON } from '../src/config/pokemon.js';

/*
 * Opciones (npm run seed -- --opción):
 *   --update-zones  sobrescribe las zonas por defecto con content/gen1.js (descripción, especies, entrenadores, requisitos)
 *   --update-gyms   sobrescribe los gimnasios de esas zonas y la Liga (y quita el de las zonas que ya no deben tenerlo)
 *   --update-packs  devuelve los sobres por defecto (básico, plata, oro) a sus valores actuales
 *   --force         las tres anteriores
 *   --dry-run       enseña lo que cambiaría, sin guardar nada
 * Sin opciones no se pisa nada: solo se crea lo que falta.
 */
const args = new Set(process.argv.slice(2));
const known = ['--update-zones', '--update-gyms', '--update-packs', '--force', '--dry-run'];
const unknown = [...args].filter((a) => !known.includes(a));
if (unknown.length) {
    console.error(`Opciones desconocidas: ${unknown.join(', ')}. Válidas: ${known.join(' ')}`);
    process.exit(1);
}
const force = args.has('--force');
const options = {
    updateZones: force || args.has('--update-zones'),
    updateGyms: force || args.has('--update-gyms'),
    updatePacks: force || args.has('--update-packs'),
    dryRun: args.has('--dry-run'),
};

await connection;

console.log(`Pokemon 1-${MAX_POKEMON} desde PokeAPI (los que falten)...`);
if (MAX_POKEMON < 386) {
    console.log(`  Aviso: MAX_POKEMON=${MAX_POKEMON}. Para la 2ª y la 3ª generación pon MAX_POKEMON=386 en el .env (y reconstruye la API).`);
}
const failed = await pokemonController.fetchAllPokemonsFromApi({
    onProgress: (i, total) => { if (i % 25 === 0 || i === total) console.log(`  ${i}/${total}`); },
});
if (failed.length) console.log(`  No se han podido descargar: ${failed.join(', ')} (vuelve a ejecutar el seed)`);

// Siempre: así los hábitats reciben las especies nuevas al subir MAX_POKEMON
console.log('Hábitats...');
console.log(`  ${await syncHabitats()} especies en los hábitats`);

// Movimientos guardados antes de que existieran los efectos secundarios (meta)
const MoveTemplate = (await import('../src/models/templates/move.js')).default;
const { backfillMeta } = await import('../src/controllers/pokemon/moveController.js');
const withoutMeta = await MoveTemplate.find({ meta: { $exists: false } });
if (withoutMeta.length > 0) {
    console.log(`Efectos de ${withoutMeta.length} movimientos...`);
    for (const move of withoutMeta) await backfillMeta(move);
}

const PokemonTemplate = (await import('../src/models/templates/pokemon.js')).default;
const { fetchData } = await import('../src/controllers/pokemon/utils.js');

// Métodos de aprendizaje de los movimientos (huevo, MT, tutor...): antes solo se guardaba el primero.
// La cría los necesita para los movimientos huevo
const withoutMethods = await PokemonTemplate.find({ 'moves.0': { $exists: true }, 'moves.0.methods': { $exists: false } }, { id: 1, name: 1 }).lean();
if (withoutMethods.length > 0) {
    console.log(`Métodos de aprendizaje de ${withoutMethods.length} especies...`);
    for (const [i, t] of withoutMethods.entries()) {
        const [error, data] = await fetchData(`https://pokeapi.co/api/v2/pokemon/${t.id || t.name}`);
        if (error || !data?.moves) continue;
        const moves = data.moves.map((move) => ({
            name: move.move.name,
            level: move.version_group_details[0].level_learned_at,
            method: move.version_group_details[0].move_learn_method.name,
            methods: [...new Set(move.version_group_details.map((d) => d.move_learn_method.name))],
        }));
        await PokemonTemplate.updateOne({ _id: t._id }, { $set: { moves } });
        if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${withoutMethods.length}`);
    }
}

// Peso y altura de las especies descargadas antes de guardarlos (Patada baja, Hierba lazo...)
const withoutWeight = await PokemonTemplate.find({ weight: { $exists: false } }, { id: 1, name: 1 }).lean();
if (withoutWeight.length > 0) {
    console.log(`Peso de ${withoutWeight.length} especies...`);
    for (const t of withoutWeight) {
        const [error, data] = await fetchData(`https://pokeapi.co/api/v2/pokemon/${t.id || t.name}`);
        if (!error && data?.weight) await PokemonTemplate.updateOne({ _id: t._id }, { $set: { weight: data.weight, height: data.height } });
    }
}

// Movimientos: todos los que pueden aprender las especies (y los de las MT/MO), con su descripción en
// castellano. Así el juego no tiene que pedir nada a PokeAPI mientras se juega
{
    const { getMoveData } = await import('../src/controllers/pokemon/moveController.js');
    const { pickDescription } = await import('../src/battle/moveInfo.js');
    const { allItems } = await import('../src/items.js');
    const learnsets = await PokemonTemplate.find({}, { id: 1, moves: 1 }).lean();
    const names = new Set();
    for (const t of learnsets) {
        if (Number(t.id) > MAX_POKEMON) continue;
        for (const m of t.moves || []) if (m?.name) names.add(m.name);
    }
    for (const item of Object.values(allItems())) if (item.move) names.add(item.move);
    const saved = new Set((await MoveTemplate.find({ name: { $in: [...names] } }, { name: 1 }).lean()).map((m) => m.name));
    const missing = [...names].filter((n) => !saved.has(n));
    if (missing.length > 0) {
        console.log(`Movimientos: ${missing.length} de ${names.size} por descargar...`);
        for (const [i, name] of missing.entries()) {
            await getMoveData({ name });
            if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${missing.length}`);
        }
    }
    const withoutText = await MoveTemplate.find({ name: { $in: [...names] }, description_es: { $exists: false } }, { name: 1, meta: 1 }).lean();
    if (withoutText.length > 0) {
        console.log(`Descripciones de ${withoutText.length} movimientos...`);
        for (const [i, move] of withoutText.entries()) {
            const [error, data] = await fetchData(`https://pokeapi.co/api/v2/move/${move.name}`);
            if (error || !data) continue;
            await MoveTemplate.updateOne({ _id: move._id }, { $set: { description_es: pickDescription(data.flavor_text_entries), ...(move.meta === undefined ? { meta: data.meta || null } : {}) } });
            if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${withoutText.length}`);
        }
    }
}

// Las zonas de zones.json son de la 1ª generación; las nuevas se crean desde el panel
const zones = JSON.parse(await readFile(new URL('../zones.json', import.meta.url)));
for (const zone of zones) {
    if (!options.dryRun && !(await Zone.exists({ name: zone.name }))) {
        await Zone.create({ generations: [1], ...zone });
        console.log(`Zona creada: ${zone.name}`);
    }
}

// Regiones: lo de antes de las regiones pasa a la de su generación (Auria). Zonas, Liga y medallas
{
    const Gym = (await import('../src/models/gym.js')).default;
    const User = (await import('../src/models/user.js')).default;
    const { regionOfZone, DEFAULT_REGION } = await import('../src/regions.js');
    if (!options.dryRun) {
        const allZones = await Zone.find({}).lean();
        const zoneRegion = new Map(allZones.map((z) => [z.name, regionOfZone(z)]));
        let fixed = 0;
        for (const z of allZones.filter((x) => !x.region)) {
            await Zone.updateOne({ _id: z._id }, { $set: { region: regionOfZone(z) } });
            fixed += 1;
        }
        const leagues = await Gym.updateMany({ league: true, region: { $in: [null, undefined] } }, { $set: { region: DEFAULT_REGION } });
        let badges = 0;
        for (const u of await User.find({ 'badges.0': { $exists: true } }, { badges: 1 }).lean()) {
            if (!u.badges.some((b) => !b.region)) continue;
            const next = u.badges.map((b) => (b.region ? b : { ...b, region: zoneRegion.get(b.zone) || DEFAULT_REGION }));
            await User.updateOne({ _id: u._id }, { $set: { badges: next } });
            badges += 1;
        }
        if (fixed || leagues.modifiedCount || badges) console.log(`Regiones: ${fixed} zonas, ${leagues.modifiedCount} Ligas y las medallas de ${badges} jugadores pasan a su región`);
    }
}

// Contenido de cada región: descripciones, entrenadores, gimnasios y Liga (sin pisar lo que haya)
const { applyContent } = await import('../src/content.js');
const { REGION_CONTENT } = await import('../content/index.js');
// El hábitat de cada zona de Auria está en zones.json
const habitats = Object.fromEntries(zones.map((z) => [z.name, z.habitat]));
for (const [region, content] of Object.entries(REGION_CONTENT)) {
    console.log(`Contenido de ${region}${options.dryRun ? ' (simulación: no se guarda nada)' : ''}...`);
    const contentZones = content.zones.map((z) => ({ habitat: habitats[z.name], ...z }));
    const summary = await applyContent({ zones: contentZones, league: content.league, generation: content.generation, region }, (m) => console.log(m), options);
    for (const action of summary.actions) console.log(`  ${action}`);
    for (const skipped of summary.gymsSkipped) console.log(`  Sin cambios en el gimnasio de ${skipped} (usa --update-gyms para sobrescribirlo)`);
    if (summary.actions.length === 0 && summary.gymsSkipped.length === 0) console.log('  Nada que cambiar');
}

// Sobres por defecto (básico, plata, oro): solo con --update-packs
if (options.updatePacks) {
    const { updateDefaultPacks } = await import('../src/packs.js');
    console.log('Sobres por defecto...');
    for (const action of await updateDefaultPacks(options)) console.log(`  ${action}`);
}

console.log('Listo.');
await mongoose.disconnect();

/**
 * Prepara una base de datos vacía: descarga de PokeAPI los pokemon (hasta MAX_POKEMON, 386 por defecto:
 * tres generaciones),
 * sus tipos, especies, evoluciones y hábitats, y crea las zonas de zones.json.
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

// Peso y altura de las especies descargadas antes de guardarlos (Patada baja, Hierba lazo...)
const PokemonTemplate = (await import('../src/models/templates/pokemon.js')).default;
const { fetchData } = await import('../src/controllers/pokemon/utils.js');
const withoutWeight = await PokemonTemplate.find({ weight: { $exists: false } }, { id: 1, name: 1 }).lean();
if (withoutWeight.length > 0) {
    console.log(`Peso de ${withoutWeight.length} especies...`);
    for (const t of withoutWeight) {
        const [error, data] = await fetchData(`https://pokeapi.co/api/v2/pokemon/${t.id || t.name}`);
        if (!error && data?.weight) await PokemonTemplate.updateOne({ _id: t._id }, { $set: { weight: data.weight, height: data.height } });
    }
}

// Las zonas de zones.json son de la 1ª generación; las nuevas se crean desde el panel
const zones = JSON.parse(await readFile(new URL('../zones.json', import.meta.url)));
for (const zone of zones) {
    if (!(await Zone.exists({ name: zone.name }))) {
        await Zone.create({ generations: [1], ...zone });
        console.log(`Zona creada: ${zone.name}`);
    }
}

// Contenido de la 1ª generación: descripciones, entrenadores, gimnasios y Liga (sin pisar lo que haya)
const { applyContent } = await import('../src/content.js');
const { GEN1_ZONES, GEN1_LEAGUE } = await import('../content/gen1.js');
console.log('Contenido de la 1ª generación...');
const summary = await applyContent({ zones: GEN1_ZONES, league: GEN1_LEAGUE, generation: 1 }, (m) => console.log(m));
console.log(`  Zonas creadas: ${summary.zonesCreated}, completadas: ${summary.zonesFilled}, gimnasios creados: ${summary.gymsCreated}${summary.league ? ', Liga creada' : ''}`);
for (const skipped of summary.gymsSkipped) console.log(`  Sin cambios en el gimnasio de ${skipped}`);

console.log('Listo.');
await mongoose.disconnect();

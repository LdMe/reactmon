/**
 * Prepara una base de datos vacía: descarga de PokeAPI los pokemon (hasta MAX_POKEMON),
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
import Habitat from '../src/models/templates/habitat.js';
import Zone from '../src/models/templates/zone.js';
import pokemonController from '../src/controllers/pokemon/pokemonController.js';
import { saveHabitats } from '../src/controllers/pokemon/habitatController.js';

await connection;

console.log(`Pokemon 1-${process.env.MAX_POKEMON || 151} desde PokeAPI (los que falten)...`);
await pokemonController.fetchAllPokemonsFromApi();

if (await Habitat.countDocuments() === 0) {
    console.log('Hábitats...');
    await saveHabitats();
}

// Movimientos guardados antes de que existieran los efectos secundarios (meta)
const MoveTemplate = (await import('../src/models/templates/move.js')).default;
const { backfillMeta } = await import('../src/controllers/pokemon/moveController.js');
const withoutMeta = await MoveTemplate.find({ meta: { $exists: false } });
if (withoutMeta.length > 0) {
    console.log(`Efectos de ${withoutMeta.length} movimientos...`);
    for (const move of withoutMeta) await backfillMeta(move);
}

const zones = JSON.parse(await readFile(new URL('../zones.json', import.meta.url)));
for (const zone of zones) {
    if (!(await Zone.exists({ name: zone.name }))) {
        await Zone.create(zone);
        console.log(`Zona creada: ${zone.name}`);
    }
}

console.log('Listo.');
await mongoose.disconnect();

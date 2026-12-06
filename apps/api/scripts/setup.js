/**
 * Pone el juego en marcha de cero (o completa lo que falte): todo lo que hay que descargar, en orden.
 * Se puede ejecutar las veces que haga falta: lo que ya está no se vuelve a descargar ni a crear.
 *
 *   npm run setup                          (en local, con el .env de apps/api)
 *   docker compose -f docker-compose.prod.yml exec api npm run setup   (en el servidor)
 *
 * Pasos:
 *   1. npm run seed           pokemon, especies, tipos, evoluciones, hábitats, movimientos con su
 *                             descripción, zonas, contenido de la 1ª generación (las opciones que se
 *                             pasen, p. ej. -- --update-packs, van al seed)
 *   2. npm run fetch-sprites  imágenes de pokemon y objetos (copia local, ver src/sprites.js)
 *   3. Comprobación: qué falta, si falta algo
 *
 * Los sprites de entrenadores (apps/web/public/trainers) van en el repositorio: no hace falta bajarlos.
 * Tarda bastante la primera vez (miles de peticiones a PokeAPI y GitHub); después, segundos.
 */
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';

const here = path.dirname(fileURLToPath(import.meta.url));
const run = (script, args = []) => new Promise((resolve, reject) => {
    console.log(`\n=== ${script} ${args.join(' ')}`.trimEnd());
    const child = spawn(process.execPath, [path.join(here, script), ...args], { stdio: 'inherit' });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${script} ha terminado con error (${code})`))));
});

const seedArgs = process.argv.slice(2);
try {
    await run('seed.js', seedArgs);
    await run('fetch-sprites.js');
    await run('check-data.js');
} catch (error) {
    console.error(`\n${error.message}. Vuelve a ejecutar npm run setup: seguirá por donde se quedó.`);
    process.exit(1);
}

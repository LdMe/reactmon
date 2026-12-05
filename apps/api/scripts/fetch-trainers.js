/**
 * Descarga de Pokémon Showdown los sprites de entrenador del catálogo (content/appearances.js) a
 * apps/web/public/trainers/<clave>.png, para servirlos desde el juego y no cargarlos de su servidor.
 * Solo baja los que falten.
 *
 *   npm run fetch-trainers
 *
 * Sprites © Nintendo / Game Freak; recopilados por Pokémon Showdown (https://play.pokemonshowdown.com).
 */
import { mkdir, writeFile, access } from 'fs/promises';
import { fileURLToPath } from 'url';
import path from 'path';
import { APPEARANCES } from '../content/appearances.js';

const SOURCE = 'https://play.pokemonshowdown.com/sprites/trainers';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/public/trainers');
await mkdir(dir, { recursive: true });

const exists = (file) => access(file).then(() => true, () => false);
let downloaded = 0;
const failed = [];
for (const key of Object.keys(APPEARANCES)) {
    const file = path.join(dir, `${key}.png`);
    if (await exists(file)) continue;
    const res = await fetch(`${SOURCE}/${key}.png`, { headers: { 'User-Agent': 'reactmon (juego educativo)' } }).catch(() => null);
    if (!res?.ok) {
        failed.push(key);
        continue;
    }
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    downloaded += 1;
    // Sin prisas: no hace falta cargar su servidor
    await new Promise((resolve) => setTimeout(resolve, 150));
}
console.log(`${downloaded} sprites descargados en ${dir}`);
if (failed.length) {
    console.log(`No se han podido descargar: ${failed.join(', ')}`);
    process.exitCode = 1;
}

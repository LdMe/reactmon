/**
 * Descarga los sprites de PokeAPI que usa el juego a SPRITES_DIR (ver src/sprites.js):
 *   - de cada especie (1..MAX_POKEMON): los animados de Negro/Blanco guardados en su plantilla (frente,
 *     espalda, shiny) y los fijos que se usan si falla el animado;
 *   - los iconos de los objetos (catálogo, objetos del panel, iconos elegibles y sobres).
 * Solo baja lo que falta. Lo que no existe en PokeAPI (404) se apunta en .missing.json para no volver
 * a pedirlo (se borra ese archivo para reintentarlo).
 *
 *   npm run fetch-sprites
 */
import { mkdir, writeFile, readFile, access } from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import connection from '../src/config/db.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import { MAX_POKEMON } from '../src/config/pokemon.js';
import { SPRITES_DIR, POKEAPI_SPRITES, localPath } from '../src/sprites.js';
import { loadSettings } from '../src/settings.js';

await connection;
await loadSettings();
const { allItems, ITEM_ICONS } = await import('../src/items.js');
const { PackType } = await import('../src/packs.js');

const urls = new Set();
// Pokemon: lo guardado en la plantilla y los fijos por número (los que usa el cliente si falla el animado)
const templates = await PokemonTemplate.find({}, { id: 1, sprites: 1 }).lean();
for (const t of templates) {
    const id = Number(t.id);
    if (!id || id > MAX_POKEMON) continue;
    for (const url of Object.values(t.sprites || {})) if (localPath(url)) urls.add(url);
    for (const dir of ['', 'back/', 'shiny/', 'back/shiny/']) urls.add(`${POKEAPI_SPRITES}pokemon/${dir}${id}.png`);
}
// Objetos
const icons = new Set([...ITEM_ICONS, ...Object.entries(allItems()).map(([key, item]) => item.icon || key)]);
for (const pack of await PackType.find({}, { icon: 1 }).lean()) if (pack.icon) icons.add(pack.icon);
for (const icon of icons) urls.add(`${POKEAPI_SPRITES}items/${icon}.png`);
await mongoose.disconnect();

const missingFile = path.join(SPRITES_DIR, '.missing.json');
await mkdir(SPRITES_DIR, { recursive: true });
const known404 = new Set(JSON.parse(await readFile(missingFile, 'utf8').catch(() => '[]')));
const exists = (file) => access(file).then(() => true, () => false);

const todo = [];
for (const url of urls) {
    const rel = localPath(url);
    if (!rel || known404.has(rel) || await exists(path.join(SPRITES_DIR, rel))) continue;
    todo.push(rel);
}
console.log(`Sprites: ${urls.size} en total, ${todo.length} por descargar (en ${SPRITES_DIR})`);

let done = 0;
let failed = 0;
const download = async (rel) => {
    const res = await fetch(POKEAPI_SPRITES + rel).catch(() => null);
    if (res?.status === 404) {
        known404.add(rel);
        return;
    }
    if (!res?.ok) {
        failed += 1;
        return;
    }
    const file = path.join(SPRITES_DIR, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
};
// Unas pocas a la vez: rápido, sin cargar demasiado GitHub
const queue = [...todo];
await Promise.all(Array.from({ length: 6 }, async () => {
    while (queue.length) {
        await download(queue.shift());
        done += 1;
        if (done % 200 === 0) console.log(`  ${done}/${todo.length}`);
    }
}));
await writeFile(missingFile, JSON.stringify([...known404].sort(), null, 1));
console.log(`Listo: ${todo.length - failed - [...known404].filter((r) => todo.includes(r)).length} descargados, ${known404.size} no existen en PokeAPI${failed ? `, ${failed} fallidos (vuelve a ejecutarlo)` : ''}.`);
if (failed) process.exitCode = 1;

/**
 * Comprueba que están todos los datos y las imágenes que el juego necesita para no depender de PokeAPI
 * mientras se juega. Solo mira, no descarga nada (para eso: npm run setup).
 *
 *   npm run check-data
 */
import { readFile, access } from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import connection from '../src/config/db.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import MoveTemplate from '../src/models/templates/move.js';
import Zone from '../src/models/templates/zone.js';
import { MAX_POKEMON } from '../src/config/pokemon.js';
import { SPRITES_DIR, POKEAPI_SPRITES, localPath } from '../src/sprites.js';
import { loadSettings } from '../src/settings.js';

await connection;
await loadSettings();
const { allItems } = await import('../src/items.js');
const problems = [];
const exists = (file) => access(file).then(() => true, () => false);

const templates = (await PokemonTemplate.find({}, { id: 1, name: 1, moves: 1, sprites: 1 }).lean()).filter((t) => Number(t.id) <= MAX_POKEMON);
const ids = new Set(templates.map((t) => Number(t.id)));
const missingIds = Array.from({ length: MAX_POKEMON }, (_, i) => i + 1).filter((id) => !ids.has(id));
if (missingIds.length) problems.push(`Faltan ${missingIds.length} pokemon (${missingIds.slice(0, 10).join(', ')}${missingIds.length > 10 ? '...' : ''})`);

const species = await SpeciesTemplate.countDocuments({ id: { $lte: MAX_POKEMON } });
if (species < MAX_POKEMON) problems.push(`Faltan ${MAX_POKEMON - species} especies`);

const withoutMethods = templates.filter((t) => t.moves?.length && !t.moves[0].methods).length;
if (withoutMethods) problems.push(`${withoutMethods} pokemon sin los métodos de aprendizaje de sus movimientos`);

const moveNames = new Set(templates.flatMap((t) => (t.moves || []).map((m) => m?.name).filter(Boolean)));
for (const item of Object.values(allItems())) if (item.move) moveNames.add(item.move);
const moves = await MoveTemplate.find({ name: { $in: [...moveNames] } }, { name: 1, description_es: 1, meta: 1 }).lean();
const savedMoves = new Set(moves.map((m) => m.name));
const missingMoves = [...moveNames].filter((n) => !savedMoves.has(n));
if (missingMoves.length) problems.push(`Faltan ${missingMoves.length} movimientos de ${moveNames.size}`);
const noText = moves.filter((m) => m.description_es === undefined).length;
if (noText) problems.push(`${noText} movimientos sin descripción`);
const noMeta = moves.filter((m) => m.meta === undefined).length;
if (noMeta) problems.push(`${noMeta} movimientos sin efectos (meta)`);

if (await Zone.countDocuments() === 0) problems.push('No hay zonas');

// Imágenes: las que se habrían descargado y no están (sin contar las que no existen en PokeAPI)
const known404 = new Set(JSON.parse(await readFile(path.join(SPRITES_DIR, '.missing.json'), 'utf8').catch(() => '[]')));
let images = 0;
let missingImages = 0;
for (const t of templates) {
    const urls = [...Object.values(t.sprites || {}), ...['', 'back/', 'shiny/', 'back/shiny/'].map((d) => `${POKEAPI_SPRITES}pokemon/${d}${t.id}.png`)];
    for (const url of urls) {
        const rel = localPath(url);
        if (!rel || known404.has(rel)) continue;
        images += 1;
        if (!(await exists(path.join(SPRITES_DIR, rel)))) missingImages += 1;
    }
}
if (missingImages) problems.push(`Faltan ${missingImages} de ${images} imágenes de pokemon (en ${SPRITES_DIR})`);

await mongoose.disconnect();
console.log(`Pokemon: ${ids.size}/${MAX_POKEMON} · movimientos: ${savedMoves.size}/${moveNames.size} · imágenes de pokemon: ${images - missingImages}/${images}`);
if (problems.length) {
    console.log('Falta:');
    for (const p of problems) console.log(`  - ${p}`);
    console.log('Ejecuta npm run setup para completarlo.');
    process.exitCode = 1;
} else {
    console.log('Todo listo: el juego ya no necesita PokeAPI mientras se juega.');
}

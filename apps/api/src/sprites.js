/**
 * Copia local de los sprites de PokeAPI (pokemon y objetos), para no depender de GitHub mientras se juega.
 *
 * Se descargan con `npm run fetch-sprites` (o `npm run setup`) a SPRITES_DIR, con las mismas rutas que en
 * el repositorio de PokeAPI (pokemon/versions/generation-v/..., items/...), y la API los sirve en
 * /api/sprites/<ruta>. La base de datos sigue guardando las direcciones de GitHub: el cliente las cambia
 * por las locales al mostrarlas y, si una no está, usa la de GitHub.
 */
import path from 'path';

export const SPRITES_DIR = path.resolve(process.env.SPRITES_DIR || 'sprites');
export const POKEAPI_SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/';

/** Ruta relativa (dentro de SPRITES_DIR) de una dirección de PokeAPI, o null si no es suya. */
export const localPath = (url) => {
    if (typeof url !== 'string' || !url.startsWith(POKEAPI_SPRITES)) return null;
    const rest = url.slice(POKEAPI_SPRITES.length);
    // Nada de salir de la carpeta
    if (!/^[a-z0-9/_.-]+$/i.test(rest) || rest.includes('..')) return null;
    return rest;
};

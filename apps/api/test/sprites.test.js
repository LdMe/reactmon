import { describe, test, expect, afterAll } from '@jest/globals';
import { mkdir, writeFile, rm } from 'fs/promises';
import path from 'path';
import { api } from './helpers/factories.js';
import { SPRITES_DIR, localPath, POKEAPI_SPRITES } from '../src/sprites.js';

const file = path.join(SPRITES_DIR, 'items', 'test-sprite.png');
afterAll(() => rm(file, { force: true }));

describe('copia local de los sprites', () => {
    test('la ruta local es la misma que en PokeAPI; nada de fuera ni con ..', () => {
        expect(localPath(`${POKEAPI_SPRITES}pokemon/versions/generation-v/black-white/animated/25.gif`)).toBe('pokemon/versions/generation-v/black-white/animated/25.gif');
        expect(localPath('https://otra.web/25.png')).toBeNull();
        expect(localPath(`${POKEAPI_SPRITES}../secreto`)).toBeNull();
    });

    test('la API sirve los descargados; los que faltan, 404 (y el cliente usa los de GitHub)', async () => {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        const ok = await api().get('/api/sprites/items/test-sprite.png');
        expect(ok.status).toBe(200);
        expect(ok.headers['cache-control']).toMatch(/max-age/);
        expect((await api().get('/api/sprites/items/no-existe.png')).status).toBe(404);
        // Fuera de la carpeta: prohibido (403), nunca el archivo
        expect([403, 404]).toContain((await api().get('/api/sprites/../package.json')).status);
    });
});

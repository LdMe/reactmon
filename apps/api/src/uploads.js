/**
 * Imágenes subidas desde el panel (zonas de día y de noche).
 * Se guardan en UPLOAD_DIR (en producción, un volumen de Docker) con un nombre al azar y se sirven
 * en /api/uploads/<nombre>. Solo PNG, JPG o WebP, comprobando el contenido (no el nombre ni la cabecera).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import HttpError from './utils/httpError.js';

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads');
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
export const UPLOAD_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** Tipo de imagen por sus primeros bytes, o null. */
export const imageType = (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
    if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
    return null;
};

/** Guarda la imagen y devuelve la ruta con la que se sirve. */
export const saveImage = async (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new HttpError(400, 'No ha llegado ninguna imagen');
    if (buffer.length > MAX_UPLOAD_BYTES) throw new HttpError(413, 'La imagen es demasiado grande (máximo 3 MB)');
    const ext = imageType(buffer);
    if (!ext) throw new HttpError(400, 'Solo se pueden subir imágenes PNG, JPG o WebP');
    const name = `${Date.now().toString(36)}-${randomBytes(8).toString('hex')}.${ext}`;
    await mkdir(UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(UPLOAD_DIR, name), buffer, { flag: 'wx' });
    return `/api/uploads/${name}`;
};

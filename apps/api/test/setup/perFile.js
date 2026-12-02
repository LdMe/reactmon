import { beforeAll, afterAll, beforeEach } from '@jest/globals';
import mongoose from 'mongoose';

// Los tests no dependen del .env local: tres generaciones
process.env.MAX_POKEMON = '386';
process.env.UPLOAD_DIR = (await import('node:path')).join((await import('node:os')).tmpdir(), 'reactmon-test-uploads');

// Ningún test debe depender de PokeAPI: cualquier fetch falla de inmediato.
globalThis.fetch = async (url) => { throw new Error(`Red bloqueada en tests: ${url}`); };

beforeAll(async () => {
    // Una base de datos distinta por archivo de test, para poder ejecutarlos en paralelo.
    const dbName = 'test_' + Math.random().toString(36).slice(2);
    await mongoose.connect(process.env.MONGO_URI_BASE, { dbName });
});

beforeEach(async () => {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
});

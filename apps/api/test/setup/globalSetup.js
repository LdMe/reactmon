import { MongoMemoryServer } from 'mongodb-memory-server';

export default async function globalSetup() {
    const mongod = await MongoMemoryServer.create();
    globalThis.__MONGOD__ = mongod;
    // Las variables de entorno sí llegan a los workers de Jest.
    process.env.MONGO_URI_BASE = mongod.getUri();
    process.env.JWT_SECRET = 'test-secret';
    process.env.NODE_ENV = 'test';
}

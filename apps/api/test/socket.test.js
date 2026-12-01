import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import { createServer } from 'http';
import { io as connect } from 'socket.io-client';
import app from '../src/app.js';
import createSocketServer from '../src/socket.js';
import { createUser, login } from './helpers/factories.js';

let httpServer, url;
const clients = [];

beforeAll(async () => {
    httpServer = createServer(app);
    createSocketServer(httpServer, {});
    await new Promise((resolve) => httpServer.listen(0, resolve));
    url = `http://localhost:${httpServer.address().port}`;
});

afterAll(async () => {
    clients.forEach((c) => c.close());
    // da tiempo a que terminen los handlers de 'disconnect' antes de cerrar Mongo
    await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => httpServer.close(resolve));
});

const client = (cookie) => {
    const c = connect(url, { transports: ['websocket'], extraHeaders: cookie ? { Cookie: cookie } : {}, reconnection: false });
    clients.push(c);
    return c;
};
const once = (socket, event) => new Promise((resolve) => socket.once(event, resolve));

describe('socket.io', () => {
    test('sin cookie se rechaza la conexión', async () => {
        const err = await once(client(), 'connect_error');
        expect(err.message).toBe('unauthorized');
    });

    test('el remitente es el usuario del token, no el que dice el mensaje', async () => {
        await createUser({ username: 'ash' });
        await createUser({ username: 'gary' });
        const ash = client(await login('ash'));
        await once(ash, 'connect');
        const gary = client(await login('gary'));
        await once(gary, 'connect');

        const recibido = once(gary, 'ask-to-fight');
        // ash intenta hacerse pasar por "red"
        ash.emit('login', { username: 'red' });
        ash.emit('ask-to-fight', { username: 'gary', from: 'red' });
        expect(await recibido).toBe('ash');
    });
});

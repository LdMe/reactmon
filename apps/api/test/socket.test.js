import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import { createServer } from 'http';
import { io as connect } from 'socket.io-client';
import app from '../src/app.js';
import createSocketServer from '../src/socket.js';
import { createUser, createPokemon, login } from './helpers/factories.js';
import User from '../src/models/user.js';

let httpServer, url;
const clients = [];

beforeAll(async () => {
    httpServer = createServer(app);
    createSocketServer(httpServer, {}, { graceMs: 300 });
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
        expect((await recibido).from).toBe('ash');
    });

    test('PvP: reto, aceptación, turno simultáneo y desconexión', async () => {
        const red = await createUser({ username: 'red' });
        const blue = await createUser({ username: 'blue' });
        await createPokemon({ owner: red, baseStat: 80 });
        await createPokemon({ owner: blue });

        const r = client(await login('red'));
        await once(r, 'connect');
        const b = client(await login('blue'));
        await once(b, 'connect');
        const call = (socket, event, data) => new Promise((resolve) => socket.emit(event, data, resolve));

        // aceptar sin que nadie te haya retado no hace nada
        expect(await call(b, 'accept-fight', { username: 'red' })).toEqual({ error: 'El reto ha caducado' });

        const reto = once(b, 'ask-to-fight');
        r.emit('ask-to-fight', { username: 'blue', mode: 'real' });
        expect(await reto).toEqual({ from: 'red', mode: 'real' });

        const startR = once(r, 'pvp-start');
        const startB = once(b, 'pvp-start');
        expect(await call(b, 'accept-fight', { username: 'red' })).toEqual({ ok: true });
        const [viewR, viewB] = await Promise.all([startR, startB]);
        expect(viewR.rival.username).toBe('blue');
        expect(viewR.mode).toBe('real');
        expect(viewB.rival.username).toBe('red');

        const ready = once(b, 'pvp-rival-ready');
        const ackR = await call(r, 'pvp-action', { battleId: viewR._id, action: { type: 'move', moveIndex: 0 } });
        expect(ackR.waiting).toBe(true);
        expect(await ready).toBe('red');

        const turnR = once(r, 'pvp-turn');
        const turnB = once(b, 'pvp-turn');
        await call(b, 'pvp-action', { battleId: viewR._id, action: { type: 'move', moveIndex: 0 } });
        const [tR, tB] = await Promise.all([turnR, turnB]);
        expect(tR.events.filter((e) => e.type === 'move').map((e) => e.side)).toEqual(['player', 'enemy']);
        expect(tB.events.filter((e) => e.type === 'move').map((e) => e.side)).toEqual(['enemy', 'player']);

        // blue se va y no vuelve: gana red
        const aviso = once(r, 'pvp-rival-disconnected');
        const fin = once(r, 'pvp-turn');
        b.close();
        expect((await aviso).username).toBe('blue');
        const final = await fin;
        expect(final.events.at(-1)).toMatchObject({ type: 'won', reason: 'disconnected' });
        expect(final.battle.winner).toBe('red');
        expect((await User.findOne({ username: 'blue' })).isConnected).toBe(false);
    });
});

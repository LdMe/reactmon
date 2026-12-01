import { Server as SocketIo } from 'socket.io';
import { parseCookie } from 'cookie';
import { verifyToken } from './utils/jwt.js';
import userController from './controllers/userController.js';

/**
 * Socket.io autenticado con la misma cookie JWT que la API.
 * El remitente de cada evento es siempre el usuario del token (socket.user);
 * `data.username` solo indica el destinatario.
 *
 * El combate PvP sigue resolviéndose en los clientes; se mueve al servidor en la Fase 3.
 */
export default function createSocketServer(httpServer, corsOptions) {
    const io = new SocketIo(httpServer, { cors: corsOptions });
    const MAIN_ROOM = 'main';
    /** username -> { socketId, room } */
    const members = new Map();

    io.use(async (socket, next) => {
        const cookies = parseCookie(socket.handshake.headers.cookie || '');
        const user = await verifyToken(cookies.token);
        if (!user) {
            return next(new Error('unauthorized'));
        }
        socket.user = user;
        next();
    });

    const safe = (handler) => async (...args) => {
        try {
            await handler(...args);
        } catch (e) {
            console.error(e);
        }
    };

    io.on('connection', (socket) => {
        const me = socket.user.username;
        members.set(me, { socketId: socket.id, room: null });
        safe(() => userController.connectUser(me))();

        /** Reenvía un evento al socket del usuario `data.username`, si está conectado. */
        const relay = (event) => safe((data = {}) => {
            const target = members.get(data?.username);
            if (!target) return;
            const payload = event === 'ask-to-fight' || event === 'accept-fight' || event === 'reject-fight'
                ? me
                : { ...data, from: me };
            io.to(target.socketId).emit(event, payload);
        });

        // El cliente lo sigue emitiendo al conectar; la identidad ya viene del token.
        socket.on('login', () => {});

        socket.on('join', safe((data = {}) => {
            const room = data.room || MAIN_ROOM;
            socket.join(room);
            members.get(me).room = room;
            io.to(room).emit('join', me);
            const inRoom = [...members].filter(([, m]) => m.room === room).map(([name]) => name);
            io.to(room).emit('members', inRoom);
        }));

        socket.on('leave', safe((data = {}) => {
            const room = data.room || MAIN_ROOM;
            io.to(room).emit('leave', me);
            socket.leave(room);
            const member = members.get(me);
            if (member) member.room = null;
        }));

        socket.on('message', safe((message = {}) => {
            if (!message.room || !socket.rooms.has(message.room)) return;
            io.to(message.room).emit('message', { ...message, username: me });
        }));

        for (const event of ['ask-to-fight', 'accept-fight', 'reject-fight', 'attack', 'update', 'swap', 'combat-end']) {
            socket.on(event, relay(event));
        }

        socket.on('disconnect', safe(async () => {
            const member = members.get(me);
            // Si el usuario ya se ha reconectado con otro socket, no lo damos de baja.
            if (!member || member.socketId !== socket.id) return;
            if (member.room) io.to(member.room).emit('leave', me);
            members.delete(me);
            await userController.clearFight(me);
            await userController.disconnectUser(me);
        }));
    });

    return io;
}

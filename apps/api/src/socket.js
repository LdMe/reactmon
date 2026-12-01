import { Server as SocketIo } from 'socket.io';
import { parseCookie } from 'cookie';
import { verifyToken } from './utils/jwt.js';
import userController from './controllers/userController.js';
import {
    createPvpBattle, submitPvpAction, getActivePvp, viewFor, eventsFor, forfeitPvp, PVP_MODES,
} from './battle/pvp.js';

const CHALLENGE_TTL_MS = 60 * 1000;

/**
 * Socket.io autenticado con la misma cookie JWT que la API.
 * El remitente de cada evento es siempre el usuario del token (socket.user);
 * `data.username` solo indica el destinatario.
 *
 * Estadio (PvP):
 *   ask-to-fight {username, mode} -> el rival recibe 'ask-to-fight' { from, mode }
 *                               mode: 'level50' (todos a nivel 50) o 'real' (niveles reales)
 *   reject-fight {username}  -> quien retó recibe 'reject-fight'
 *   accept-fight {username}  -> el servidor crea el combate y los dos reciben 'pvp-start' (su vista)
 *   pvp-action {battleId, action}, ack -> cuando han elegido los dos, ambos reciben 'pvp-turn'
 *   pvp-current (ack)        -> combate PvP en curso (para retomarlo)
 * Si un jugador se desconecta en mitad del combate tiene `graceMs` para volver o pierde.
 */
export default function createSocketServer(httpServer, corsOptions, { graceMs = Number(process.env.PVP_GRACE_MS) || 30000 } = {}) {
    const io = new SocketIo(httpServer, { cors: corsOptions });
    const MAIN_ROOM = 'main';
    /** username -> { socketId, room } */
    const members = new Map();
    /** `${from}->${to}` -> { at, mode } */
    const challenges = new Map();
    /** battleId -> timeout de la desconexión */
    const forfeitTimers = new Map();

    io.use(async (socket, next) => {
        const cookies = parseCookie(socket.handshake.headers.cookie || '');
        const user = await verifyToken(cookies.token);
        if (!user) {
            return next(new Error('unauthorized'));
        }
        socket.user = user;
        next();
    });

    const emitTo = (username, event, payload) => {
        const target = members.get(username);
        if (target) io.to(target.socketId).emit(event, payload);
    };

    const sendTurn = (battle, events) => {
        for (const player of battle.players) {
            emitTo(player.username, 'pvp-turn', {
                events: eventsFor(battle, player.username, events),
                battle: viewFor(battle, player.username),
            });
        }
    };

    const rivalOf = (battle, username) => battle.players.find((p) => p.username !== username)?.username;

    const safe = (handler) => async (...args) => {
        const ack = typeof args.at(-1) === 'function' ? args.at(-1) : null;
        try {
            await handler(...args);
        } catch (e) {
            if (!e.status || e.status >= 500) console.error(e);
            ack?.({ error: e.status && e.status < 500 ? e.message : 'Error interno' });
        }
    };

    io.on('connection', (socket) => {
        const me = socket.user.username;
        members.set(me, { socketId: socket.id, room: null });

        safe(async () => {
            await userController.connectUser(me);
            // ¿Vuelve a tiempo a un combate PvP?
            const battle = await getActivePvp(me);
            const timer = battle && forfeitTimers.get(String(battle._id));
            if (timer) {
                clearTimeout(timer);
                forfeitTimers.delete(String(battle._id));
                emitTo(rivalOf(battle, me), 'pvp-rival-reconnected', me);
            }
        })();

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

        socket.on('ask-to-fight', safe((data = {}) => {
            if (!members.has(data.username) || data.username === me) return;
            const mode = PVP_MODES.includes(data.mode) ? data.mode : 'level50';
            challenges.set(`${me}->${data.username}`, { at: Date.now(), mode });
            emitTo(data.username, 'ask-to-fight', { from: me, mode });
        }));

        socket.on('reject-fight', safe((data = {}) => {
            if (challenges.delete(`${data.username}->${me}`)) {
                emitTo(data.username, 'reject-fight', me);
            }
        }));

        socket.on('accept-fight', safe(async (data = {}, ack) => {
            const key = `${data.username}->${me}`;
            const challenge = challenges.get(key);
            challenges.delete(key);
            if (!challenge || Date.now() - challenge.at > CHALLENGE_TTL_MS) {
                ack?.({ error: 'El reto ha caducado' });
                return;
            }
            // El modo es el del reto, no el que diga quien acepta
            const battle = await createPvpBattle(data.username, me, { mode: challenge.mode });
            for (const player of battle.players) {
                emitTo(player.username, 'pvp-start', viewFor(battle, player.username));
            }
            ack?.({ ok: true });
        }));

        socket.on('pvp-action', safe(async (data = {}, ack) => {
            const result = await submitPvpAction(me, data.battleId, data.action);
            if (result.resolved) {
                sendTurn(result.battle, result.events);
            } else {
                emitTo(rivalOf(result.battle, me), 'pvp-rival-ready', me);
            }
            ack?.({ ok: true, waiting: !result.resolved, battle: viewFor(result.battle, me) });
        }));

        socket.on('pvp-current', safe(async (ack) => {
            const battle = await getActivePvp(me);
            ack?.({ battle: battle ? viewFor(battle, me) : null });
        }));

        socket.on('disconnect', safe(async () => {
            const member = members.get(me);
            // Si el usuario ya se ha reconectado con otro socket, no lo damos de baja.
            if (!member || member.socketId !== socket.id) return;
            if (member.room) io.to(member.room).emit('leave', me);
            members.delete(me);

            const battle = await getActivePvp(me);
            if (battle) {
                const id = String(battle._id);
                emitTo(rivalOf(battle, me), 'pvp-rival-disconnected', { username: me, graceMs });
                forfeitTimers.set(id, setTimeout(safe(async () => {
                    forfeitTimers.delete(id);
                    const result = await forfeitPvp(me, id);
                    if (result) sendTurn(result.battle, result.events);
                }), graceMs));
            }
            await userController.clearFight(me);
            await userController.disconnectUser(me);
        }));
    });

    return io;
}

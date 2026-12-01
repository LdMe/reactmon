import dotenv from 'dotenv';
import './config/db.js';
import app, { corsOptions } from './app.js';
import { createServer } from 'http';
import { Server as SocketIo } from 'socket.io';
import userController from './controllers/userController.js';

dotenv.config();

const httpServer = createServer(app);
const socketIo = new SocketIo(httpServer, {
    cors: corsOptions
});
const MAIN_ROOM = 'main';
const members = [];
socketIo.on('connection', (socket) => {
    console.log(`socket ${socket.id} connected`);

    socket.on('login', (data) => {
        try {
            console.log(`user ${data.username} logged in`);
            userController.connectUser(data.username);
            const oldMember = members.find(member => member.sockerId === socket.id) || members.find(member => member.username === data.username);
            if (!oldMember) {
                members.push({ username: data.username, socketId: socket.id });
            }
            else {
                oldMember.socketId = socket.id;
            }
        }
        catch (e) {
            console.error(e);
        }

    });

    socket.on('disconnect', () => {
        try {
            const member = members.find(member => member.socketId === socket.id);
            if (!member) {
                console.log('user not found');
                return;
            }
            socket.leave( member.room);
            console.log(`socket ${socket.id} disconnected`);
            socketIo.to(member.room).emit('leave', member.username);

            const username = member.username;
            console.log("members", members)
            userController.clearFight(username);
            userController.disconnectUser(username);
            const index = members.findIndex(member => member.socketId === socket.id);

            members.splice(index, 1);
            console.log(`socket ${socket.id} disconnected`);
        }
        catch (e) {
            console.error(e);
        }
    })
    socket.on('join', (data) => {
        try {
            console.log(data);
            console.log(`user ${data.username} joined room ${data.room}`);
            socket.join(data.room);
            socketIo.to(data.room).emit('join', data.username);
            const member = members.find(member => member.socketId === socket.id);
            if (!member) {
                console.log('user not found');
                return;
            }
            member.room = data.room;

            const membersInRoom = members.filter(member => member.room === data.room);
            socketIo.to(data.room).emit('members', membersInRoom.map(member => member.username));

        }
        catch (e) {
            console.error(e);
        }

    });
    socket.on('leave', (data) => {
        try {
            console.log(`user ${data.username} left room ${data.room}`);
            const member = members.find(member => member.socketId === socket.id);
            
            socketIo.to(data.room).emit('leave', data.username);
            socket.leave(data.room);
            if (!member) {
                console.log('user not found');
                return;
            }
            member.room = null;

        }
        catch (e) {
            console.error(e);
        }
    });
    socket.on('message', (message) => {
        try {
            console.log('message: ' + message);
            socketIo.to(message.room).emit('message', message);
        }
        catch (e) {
            console.error(e);
        }
    });
    socket.on('ask-to-fight', (data) => {
        try {
            console.log('ask-to-fight: ' + JSON.stringify(data));
            const userFrom = members.find(member => member.socketId === socket.id);
            console.log("username: " + data.username)
            const userTo = members.find(member => member.username === data.username);
            if (!userTo) {
                console.log('user not found');
                console.log("members", members)
                return;
            }
            socketIo.to(userTo.socketId).emit('ask-to-fight', userFrom.username);
        }
        catch (e) {
            console.error(e);
        }
    });
    socket.on('accept-fight', (data) => {
        try {
            console.log('accept-fight: ' + data);
            const userFrom = members.find(member => member.socketId === socket.id);
            console.log("username: " + data.username)
            const userTo = members.find(member => member.username === data.username);
            if (!userTo) {
                console.log('user not found');
                return;
            }
            socketIo.to(userTo.socketId).emit('accept-fight', userFrom.username);
        }
        catch (e) {
            console.error(e);
        }
    });
    socket.on('reject-fight', (data) => {
        try {
            console.log('reject-fight: ' + data);
            const userFrom = members.find(member => member.socketId === socket.id);
            console.log("username: " + data.username)
            const userTo = members.find(member => member.username === data.username);
            if (!userTo) {
                console.log('user not found');
                return;
            }
            socketIo.to(userTo.socketId).emit('reject-fight', userFrom.username);
        }
        catch (e) {
            console.error(e);
        }
    });
    socket.on('attack', (data) => {
        try {
            const userFrom = members.find(member => member.socketId === socket.id);
            console.log("username: " + data.username)
            const userTo = members.find(member => member.username === data.username);
            if (!userTo) {
                console.log('user not found');
                return;
            }
            socketIo.to(userTo.socketId).emit('attack', data);
        }
        catch (e) {
            console.error(e);
        }
    });
    socket.on('update', (data) => {
        try {
            console.log('update: ' + JSON.stringify(data));
            const userFrom = members.find(member => member.socketId === socket.id);
            console.log("username: " + data.username)
            const userTo = members.find(member => member.username === data.username);
            if (!userTo) {
                console.log('user not found');
                return;
            }
            socketIo.to(userTo.socketId).emit('update', data);
        }
        catch (e) {
            console.error(e);
        }
    });
    socket.on('swap', (data) => {
        try {
            const userFrom = members.find(member => member.socketId === socket.id);
            console.log("username: " + data.username)
            const userTo = members.find(member => member.username === data.username);
            if (!userTo) {
                console.log('user not found');
                return;
            }
            socketIo.to(userTo.socketId).emit('swap', data);
        }
        catch (e) {
            console.error(e);
        }
    });
    socket.on('combat-end', (data) => {
        try {
            const userFrom = members.find(member => member.socketId === socket.id);
            console.log("username: " + data.username)
            const userTo = members.find(member => member.username === data.username);
            if (!userTo) {
                console.log('user not found');
                return;
            }
            socketIo.to(userTo.socketId).emit('combat-end', data);
        }
        catch (e) {
            console.error(e);
        }
    });

});

// Dentro del contenedor la app escucha siempre en 3000; APP_PORT es el puerto publicado por Docker.
const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
    console.log('Server is listening on port ' + PORT);
});
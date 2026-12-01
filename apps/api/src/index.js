import dotenv from 'dotenv';
import './config/db.js';
import app, { corsOptions } from './app.js';
import { createServer } from 'http';
import createSocketServer from './socket.js';

dotenv.config();

if (!process.env.JWT_SECRET) {
    console.error('Falta JWT_SECRET en el entorno');
    process.exit(1);
}

const httpServer = createServer(app);
createSocketServer(httpServer, corsOptions);

// Dentro del contenedor la app escucha siempre en 3000; APP_PORT es el puerto publicado por Docker.
const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
    console.log('Server is listening on port ' + PORT);
});
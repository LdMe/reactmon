import dotenv from 'dotenv';
import connection from './config/db.js';
import { loadSettings } from './settings.js';
import { listPackTypes } from './packs.js';
import { seedPresetEvents } from './events.js';
import app, { corsOptions } from './app.js';
import { createServer } from 'http';
import createSocketServer from './socket.js';

dotenv.config();

// Ajustes del juego guardados desde el panel de administración
connection.then(loadSettings).then(listPackTypes).then(seedPresetEvents).catch((e) => console.error('No se han podido cargar los ajustes', e));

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
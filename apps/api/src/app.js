import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import router from './routes/router.js';

dotenv.config();

export const corsOptions = {
    origin: [process.env.FRONTEND_URL, process.env.FRONTEND_TEST_URL].filter(Boolean),
    credentials: true,
};

const app = express();
// En producción la API está detrás de nginx-proxy (un salto): así req.ip es la IP real del cliente
// y el límite de intentos de login no se aplica a todos los usuarios a la vez.
app.set('trust proxy', 1);
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
// Express 5 deja req.body undefined si la petición no trae cuerpo
app.use((req, res, next) => { req.body ??= {}; next(); });

app.get('/', (req, res) => {
    res.send('Hello World!');
});

app.use('/api', router);

// Express 5 pasa aquí también los errores de las rutas async.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) {
        console.error(err);
    }
    res.status(status).json({ error: status >= 500 ? 'Error interno' : err.message });
});

export default app;

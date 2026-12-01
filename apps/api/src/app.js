import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import router from './routes/router.js';

dotenv.config();

export const corsOptions = {
    origin: [process.env.FRONTEND_URL, process.env.FRONTEND_TEST_URL].filter(Boolean),
    credentials: true,
};

const app = express();
app.use(cors(corsOptions));
app.use(express.json({ limit: '50mb' }));

app.get('/', (req, res) => {
    res.send('Hello World!');
});

app.use('/api', router);

export default app;

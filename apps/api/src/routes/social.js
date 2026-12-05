import { Router } from 'express';
import { listTrades, offerTrade, answerTrade, confirmTrade, closeTrade } from '../trades.js';
import { daycareView, deposit, withdraw, collectEgg, daycareCompatibility } from '../daycare.js';

/** /api/trades: intercambios entre jugadores */
export const tradesRouter = Router();
tradesRouter.get('/', async (req, res) => res.json(await listTrades(req.user.username)));
tradesRouter.post('/', async (req, res) => res.status(201).json(await offerTrade(req.user.username, req.body)));
tradesRouter.post('/:id/answer', async (req, res) => res.json(await answerTrade(req.user.username, req.params.id, req.body)));
tradesRouter.post('/:id/confirm', async (req, res) => res.json(await confirmTrade(req.user.username, req.params.id)));
tradesRouter.post('/:id/close', async (req, res) => res.json(await closeTrade(req.user.username, req.params.id)));

/** /api/daycare: guardería y huevos */
export const daycareRouter = Router();
daycareRouter.get('/', async (req, res) => res.json(await daycareView(req.user.username)));
/** Con un pokemon dentro: con cuáles podría tener huevos (antes de dejar el segundo) */
daycareRouter.get('/compatibility', async (req, res) => res.json(await daycareCompatibility(req.user.username)));
daycareRouter.post('/deposit', async (req, res) => res.json(await deposit(req.user.username, req.body.pokemonId)));
daycareRouter.post('/withdraw', async (req, res) => res.json(await withdraw(req.user.username, req.body?.pokemonId || null)));
daycareRouter.post('/egg', async (req, res) => res.json(await collectEgg(req.user.username)));

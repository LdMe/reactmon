import {Router } from 'express';
import PokemonRouter from './pokemon.js';
import AuthRouter from './auth.js';
import UserRouter from './user.js';
import AdminRouter from './admin.js';
import GymRouter from './gym.js';
import ZoneRouter from './zone.js';
import BattleRouter from './battle.js';
import { shopRouter, bagRouter } from './shop.js';
import LeaderboardRouter from './leaderboard.js';
import MissionsRouter from './missions.js';
import GameRouter from './game.js';
import { tradesRouter, daycareRouter } from './social.js';
import PacksRouter from './packs.js';
import MarketRouter from './market.js';
import StyleRouter from './style.js';
import DomainRouter from './domain.js';

import {isAuth,isAdmin} from '../middleware/authMiddleware.js';

const router = Router();

router.use('/pokemon', isAuth,PokemonRouter);

router.use('/user', AuthRouter);
router.use('/user', isAuth,UserRouter);
router.use('/admin', isAdmin,AdminRouter);
router.use('/gyms', isAuth,GymRouter);
router.use('/zone', isAuth,ZoneRouter);
router.use('/battle', isAuth, BattleRouter);
router.use('/shop', isAuth, shopRouter);
router.use('/bag', isAuth, bagRouter);
router.use('/leaderboard', isAuth, LeaderboardRouter);
router.use('/missions', isAuth, MissionsRouter);
router.use('/game', isAuth, GameRouter);
router.use('/trades', isAuth, tradesRouter);
router.use('/daycare', isAuth, daycareRouter);
router.use('/packs', isAuth, PacksRouter);
router.use('/market', isAuth, MarketRouter);
router.use('/style', isAuth, StyleRouter);
router.use('/domain', isAuth, DomainRouter);

export default router;


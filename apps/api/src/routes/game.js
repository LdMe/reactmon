import { Router } from 'express';
import { getUserOr404 } from '../controllers/guards.js';
import { pokedexRewardsView, claimPokedexReward } from '../pokedexRewards.js';
import { GameEvent } from '../events.js';

/** /api/game: premios de la Pokédex y eventos para los jugadores */
const router = Router();

router.get('/pokedex-rewards', async (req, res) => {
    res.json(pokedexRewardsView(await getUserOr404(req.user.username)));
});

router.post('/pokedex-rewards/:count/claim', async (req, res) => {
    res.json(await claimPokedexReward(await getUserOr404(req.user.username), req.params.count));
});

/** Eventos activos y los que empiezan en los próximos 7 días */
router.get('/events', async (req, res) => {
    const now = new Date();
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const events = await GameEvent.find({ end: { $gt: now }, start: { $lt: soon } }).sort({ start: 1 }).lean();
    res.json(events.map((e) => ({ ...e, active: e.start <= now })));
});

export default router;

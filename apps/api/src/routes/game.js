import { Router } from 'express';
import { getUserOr404 } from '../controllers/guards.js';
import { pokedexRewardsView, claimPokedexReward } from '../pokedexRewards.js';
import { GameEvent } from '../events.js';
import { MAX_POKEMON, availableGenerations, TIME_ZONE, NIGHT_START, NIGHT_END, timeOfDay } from '../config/pokemon.js';
import { moveInfo } from '../battle/moveInfo.js';

/** /api/game: configuración, fichas de movimientos, premios de la Pokédex y eventos para los jugadores */
const router = Router();

/** Especies del juego y sus generaciones (para la Pokédex) */
router.get('/config', (req, res) => {
    const generations = availableGenerations().map((g, i, all) => ({
        number: g.number, label: g.label, first: i === 0 ? 1 : all[i - 1].last + 1, last: Math.min(g.last, MAX_POKEMON),
    }));
    res.json({ maxPokemon: MAX_POKEMON, generations, timeZone: TIME_ZONE, night: { start: NIGHT_START, end: NIGHT_END }, timeOfDay: timeOfDay() });
});

/** Ficha de un movimiento: datos, descripción y lo que hace en el juego */
router.get('/moves/:name', async (req, res) => {
    res.json(await moveInfo(req.params.name));
});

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

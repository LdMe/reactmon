import { Router } from 'express';
import { startBattle, act, getCurrent, leagueRequirement } from '../battle/service.js';
import Gym from '../models/gym.js';
import { getUserOr404 } from '../controllers/guards.js';
import { getActivePvp, viewFor } from '../battle/pvp.js';

const router = Router();

/** Combate activo contra la máquina y PvP en curso (para retomarlos al recargar la página). */
router.get('/current', async (req, res) => {
    const pvp = await getActivePvp(req.user.username);
    res.json({
        battle: await getCurrent(req.user.username),
        pvp: pvp ? viewFor(pvp, req.user.username) : null,
    });
});

router.post('/wild', async (req, res) => {
    res.json(await startBattle(req.user.username, 'wild'));
});

router.post('/trainer', async (req, res) => {
    res.json(await startBattle(req.user.username, 'trainer'));
});

router.post('/gym/:gymId', async (req, res) => {
    res.json(await startBattle(req.user.username, 'gym', { gymId: req.params.gymId }));
});

router.post('/league', async (req, res) => {
    res.json(await startBattle(req.user.username, 'league'));
});

router.post('/tower', async (req, res) => {
    res.json(await startBattle(req.user.username, 'tower'));
});

/** Estado de la Liga para el jugador: si existe, medallas necesarias y veces ganada. */
router.get('/league', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const gym = await Gym.findOne({ league: true }, { name: 1, trainers: 1 }).lean();
    const required = await leagueRequirement();
    res.json({
        exists: Boolean(gym?.trainers?.length),
        name: gym?.name || 'Liga Pokémon',
        trainers: (gym?.trainers || []).map((t) => t.name),
        required,
        badges: user.badges.length,
        unlocked: Boolean(gym?.trainers?.length) && user.badges.length >= required,
        championships: user.championships || 0,
        towerRecord: user.towerRecord || 0,
    });
});

/** body: { type: 'move', moveIndex } | { type: 'swap', pokemonId } | { type: 'capture' } | { type: 'run' } */
router.post('/:id/action', async (req, res) => {
    res.json(await act(req.user.username, req.params.id, req.body));
});

export default router;

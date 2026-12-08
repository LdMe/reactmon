import { Router } from 'express';
import { getUserOr404 } from '../controllers/guards.js';
import { ensureMissions, missionsState, claimMission, rerollMission } from '../missions.js';
import { communityView, claimCommunity } from '../community.js';

/** /api/missions: misiones del día */
const router = Router();

router.get('/', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    if (ensureMissions(user)) await user.save();
    res.json(missionsState(user));
});

/** Meta de la comunidad de esta semana (ver community.js) */
router.get('/community', async (req, res) => {
    res.json(await communityView(await getUserOr404(req.user.username)));
});

/** Recoger el premio de una meta de la comunidad conseguida */
router.post('/community/:week/claim', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const result = await claimCommunity(user, req.params.week);
    await user.save();
    res.json({ ...result, ...(await communityView(user)), money: user.money });
});

/** Cobrar una completada: desaparece y sale otra */
router.post('/:id/claim', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    await claimMission(user, req.params.id);
    res.json(missionsState(user));
});

/** Descartar una sin completar (gasta un descarte del día) */
router.post('/:id/reroll', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    await rerollMission(user, req.params.id);
    res.json(missionsState(user));
});

export default router;

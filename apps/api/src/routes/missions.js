import { Router } from 'express';
import { getUserOr404 } from '../controllers/guards.js';
import { ensureMissions, missionsState, claimMission, rerollMission } from '../missions.js';

/** /api/missions: misiones del día */
const router = Router();

router.get('/', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    if (ensureMissions(user)) await user.save();
    res.json(missionsState(user));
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

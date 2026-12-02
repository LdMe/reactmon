import { Router } from 'express';
import { getUserOr404 } from '../controllers/guards.js';
import { ensureMissions, missionView, claimMission } from '../missions.js';

/** /api/missions: misiones del día */
const router = Router();

const view = (user) => ({ date: user.missions.date, missions: user.missions.list.map(missionView), money: user.money });

router.get('/', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    if (ensureMissions(user)) await user.save();
    res.json(view(user));
});

router.post('/:id/claim', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    await claimMission(user, req.params.id);
    res.json(view(user));
});

export default router;

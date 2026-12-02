import { Router } from 'express';
import { getUserOr404 } from '../controllers/guards.js';
import { assertNoActiveBattle } from '../battle/service.js';
import { userPacks, openPack } from '../packs.js';

/** /api/packs: sobres del jugador */
const router = Router();

router.get('/', async (req, res) => {
    res.json(await userPacks(await getUserOr404(req.user.username)));
});

/** Abrir un sobre: devuelve lo que traía (ya entregado) */
router.post('/:key/open', async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.json(await openPack(await getUserOr404(req.user.username), req.params.key));
});

export default router;

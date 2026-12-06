import { Router } from 'express';
import { getUserOr404 } from '../controllers/guards.js';
import { assertNoActiveBattle } from '../battle/service.js';
import { domainsOverview, domainDetail, placeDefenders, withdrawDefenders, markNewsSeen } from '../domain.js';

/** Dominio de gimnasios (ver domain.js). El reto en sí es un combate: POST /api/battle/domain/:gymId. */
const router = Router();

/** Todos los gimnasios con quién los defiende, los del jugador y sus noticias. */
router.get('/', async (req, res) => {
    res.json(await domainsOverview(await getUserOr404(req.user.username)));
});

router.post('/news/seen', async (req, res) => {
    await markNewsSeen(await getUserOr404(req.user.username));
    res.json({ ok: true });
});

router.get('/:gymId', async (req, res) => {
    res.json(await domainDetail(await getUserOr404(req.user.username), req.params.gymId));
});

/** body: { pokemonIds, stakes, personality } */
router.post('/:gymId/place', async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.json(await placeDefenders(await getUserOr404(req.user.username), req.params.gymId, req.body || {}));
});

router.post('/:gymId/withdraw', async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.json(await withdrawDefenders(await getUserOr404(req.user.username), req.params.gymId));
});

export default router;

import { Router } from 'express';
import { startBattle, act, getCurrent } from '../battle/service.js';

const router = Router();

/** Combate activo (para retomarlo al recargar la página). */
router.get('/current', async (req, res) => {
    res.json({ battle: await getCurrent(req.user.username) });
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

/** body: { type: 'move', moveIndex } | { type: 'swap', pokemonId } | { type: 'capture' } | { type: 'run' } */
router.post('/:id/action', async (req, res) => {
    res.json(await act(req.user.username, req.params.id, req.body));
});

export default router;

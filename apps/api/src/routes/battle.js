import { Router } from 'express';
import { startBattle, act, getCurrent } from '../battle/service.js';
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

/** body: { type: 'move', moveIndex } | { type: 'swap', pokemonId } | { type: 'capture' } | { type: 'run' } */
router.post('/:id/action', async (req, res) => {
    res.json(await act(req.user.username, req.params.id, req.body));
});

export default router;

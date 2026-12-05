import { Router } from 'express';
import { startBattle, act, getCurrent, leagueRequirement, leaveWildBattle } from '../battle/service.js';
import { loadPokemons } from '../battle/snapshot.js';
import { exploreStep } from '../explore.js';
import Gym from '../models/gym.js';
import { getUserOr404 } from '../controllers/guards.js';
import { getActivePvp, viewFor } from '../battle/pvp.js';
import { ensureRival, rivalView } from '../rival.js';
import { villainView } from '../villains.js';
import { legendsView } from '../legends.js';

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

/** Explorar: un evento (objeto, dinero, curación, regalo, rastro) o { kind: 'battle' } (salvaje). */
router.post('/explore', async (req, res) => {
    await leaveWildBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    const team = await loadPokemons(user.pokemons);
    const result = await exploreStep(user, team);
    if (result.kind === 'event') await user.save();
    res.json({ ...result, trail: user.trail?.zone === user.zone ? user.trail.left : 0, lure: user.lure?.zone === user.zone ? user.lure : null });
});

router.post('/legendary', async (req, res) => {
    res.json(await startBattle(req.user.username, 'wild', { legendary: true }));
});

/** Leyendas: la que espera en la zona del jugador y las pistas de las demás. */
router.get('/legends', async (req, res) => {
    res.json(legendsView(await getUserOr404(req.user.username)));
});

router.post('/villain', async (req, res) => {
    res.json(await startBattle(req.user.username, 'villain'));
});

/** Equipo Ocaso: capítulo en marcha en la zona del jugador. */
router.get('/villain', async (req, res) => {
    res.json(villainView(await getUserOr404(req.user.username)));
});

router.post('/rival', async (req, res) => {
    res.json(await startBattle(req.user.username, 'rival'));
});

/** El rival del jugador: quién es y si le espera en su zona (se le asigna uno si aún no tiene). */
router.get('/rival', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    if (!user.rival?.key && user.pokemons.length > 0) {
        ensureRival(user);
        await user.save();
    }
    res.json(rivalView(user));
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

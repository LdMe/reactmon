import { Router } from 'express';
import { startBattle, act, getCurrent, leagueRequirement, leagueOf, leaveWildBattle, photographBattle } from '../battle/service.js';
import { loadPokemons } from '../battle/snapshot.js';
import { exploreStep } from '../explore.js';
import Gym from '../models/gym.js';
import { getUserOr404 } from '../controllers/guards.js';
import { getActivePvp, viewFor } from '../battle/pvp.js';
import { ensureRival, rivalView } from '../rival.js';
import { villainView } from '../villains.js';
import { legendsView } from '../legends.js';
import { finaleStep } from '../explorer.js';
import HttpError from '../utils/httpError.js';
import { userRegion, regionBadges, isChampionOf } from '../regions.js';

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

/** Reto a quien defiende un gimnasio (ver domain.js). body: { stake: { mine, theirs } } (opcional) */
router.post('/domain/:gymId', async (req, res) => {
    res.json(await startBattle(req.user.username, 'domain', { gymId: req.params.gymId, stake: req.body?.stake || null }));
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

/** Pesca: combate con lo que ha picado (ver fishing.js). */
router.post('/fish', async (req, res) => {
    res.json(await startBattle(req.user.username, 'wild', { fishing: true }));
});

/** Final del diario del explorador: el combate que toca en la Isla Meridiana, o su leyenda. */
router.post('/finale', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const step = finaleStep(user);
    if (!step) throw new HttpError(409, 'Ahora no hay nada esperándote en la Isla Meridiana');
    res.json(step.kind === 'legend'
        ? await startBattle(req.user.username, 'wild', { legendary: true, finale: true })
        : await startBattle(req.user.username, 'story'));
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
    // La Liga de la región en la que está, con sus medallas
    const region = userRegion(user);
    const gym = await leagueOf(region);
    const required = await leagueRequirement(region);
    const badges = regionBadges(user, region);
    res.json({
        gymId: gym?._id || null,
        exists: Boolean(gym?.trainers?.length),
        name: gym?.name || 'Liga Pokémon',
        trainers: (gym?.trainers || []).map((t) => t.name),
        required,
        badges,
        unlocked: Boolean(gym?.trainers?.length) && badges >= required,
        champion: isChampionOf(user, region),
        championships: user.championships || 0,
        towerRecord: user.towerRecord || 0,
    });
});

/** Hacer una foto al salvaje del combate (no gasta turno): { photo }. */
router.post('/:id/photo', async (req, res) => {
    res.json(await photographBattle(req.user.username, req.params.id));
});

/** body: { type: 'move', moveIndex } | { type: 'swap', pokemonId } | { type: 'capture' } | { type: 'run' } */
router.post('/:id/action', async (req, res) => {
    res.json(await act(req.user.username, req.params.id, req.body));
});

export default router;

import { Router } from 'express';
import { getUserOr404 } from '../controllers/guards.js';
import { pokedexRewardsView, claimPokedexReward } from '../pokedexRewards.js';
import { GameEvent, occurrences, typesFor, dayKeyOf } from '../events.js';
import { MAX_POKEMON, availableGenerations, TIME_ZONE, NIGHT_START, NIGHT_END, timeOfDay } from '../config/pokemon.js';
import { moveInfo } from '../battle/moveInfo.js';
import { allItems } from '../items.js';
import { seenLocations } from '../pokedex.js';
import { syncMail, openMail, journalView } from '../journal.js';
import { companionView } from '../companion.js';
import { errandsHere, acceptErrand, advanceErrand, ensureErrandPlan } from '../errands.js';
import { PAGE_HANDOVER } from '../../content/errands.js';
import { secretView, solveSecret } from '../secrets.js';
import { syncPages, markPagesSeen, pageNotice } from '../explorer.js';
import { fishingView, claimRod, cast, reel } from '../fishing.js';
import { albumView, deletePhoto, submitPhoto, claimContest } from '../photos.js';
import { trackCommunity } from '../community.js';
import { boardView, noteBoardPost } from '../board.js';
import { leaveWildBattle, assertNoActiveBattle } from '../battle/service.js';
import { placeOf } from '../explore.js';
import { loadPokemons } from '../battle/snapshot.js';
import { timeFor } from '../testMode.js';
import Zone from '../models/templates/zone.js';
import { regionsView, regionOfZone, regionOfZoneName, REGIONS, userRegion } from '../regions.js';
import { ensureTravel, ensureOffers, linesHere, hooksView, acceptHook, takeLine, arrive, isHub, lineArrivalLines } from '../travel.js';
import HttpError from '../utils/httpError.js';
import { LINES, MODES } from '../../content/travel.js';

/** /api/game: configuración, fichas de movimientos, premios de la Pokédex y eventos para los jugadores */
const router = Router();

/** Especies del juego y sus generaciones (para la Pokédex; region: la región de esa generación, si tiene) */
router.get('/config', (req, res) => {
    const regionOf = (number) => Object.entries(REGIONS).find(([, r]) => r.generations.includes(number))?.[0] || null;
    const generations = availableGenerations().map((g, i, all) => ({
        number: g.number, label: g.label, first: i === 0 ? 1 : all[i - 1].last + 1, last: Math.min(g.last, MAX_POKEMON),
        region: regionOf(g.number),
    }));
    res.json({ maxPokemon: MAX_POKEMON, generations, timeZone: TIME_ZONE, night: { start: NIGHT_START, end: NIGHT_END }, timeOfDay: timeOfDay() });
});

/** Ficha de un movimiento: datos, descripción y lo que hace en el juego */
router.get('/moves/:name', async (req, res) => {
    res.json(await moveInfo(req.params.name));
});

/** Regiones: cuál es la del jugador, a cuáles puede ir y cuáles están preparadas (tienen zonas) */
router.get('/regions', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const view = regionsView(user);
    const ready = await readyRegions();
    // Estaciones y puertos de su región: [{ zone, mode, place, to, toName }]
    const stations = LINES.filter((l) => l.stops[view.current]).map((l) => {
        const to = Object.keys(l.stops).find((r) => r !== view.current);
        return { zone: l.stops[view.current], mode: l.mode, place: MODES[l.mode].place, to, toName: REGIONS[to]?.name || to };
    });
    res.json({ ...view, stations, regions: view.regions.map((r) => ({ ...r, ready: ready.has(r.key) })) });
});

/** Regiones que tienen zonas. */
const readyRegions = async () => new Set((await Zone.find({}, { region: 1, generations: 1 }).lean()).map((z) => regionOfZone(z)));

/** Las zonas de una región, por orden. */
const zonesOf = async (region) => (await Zone.find({}, { name: 1, order: 1, region: 1, generations: 1 }).lean())
    .filter((z) => regionOfZone(z) === region).sort((a, b) => (a.order || 0) - (b.order || 0));

/** Viajes que se ven en la zona: las líneas de su estación o puerto y los ganchos que te ofrecen (ver travel.js). */
const travelHere = async (user) => ({
    travel: isHub(user.zone) ? linesHere(user, await readyRegions()) : [],
    hooks: hooksView(user),
});

/** Aceptar un gancho: viajas a la primera zona de su región. { key, to } → { trip, ...travelHere } */
router.post('/travel/hooks/accept', async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    ensureOffers(user);
    const to = String(req.body?.to || '');
    if (!REGIONS[to]) throw new HttpError(404, 'Esa región no existe');
    const [first] = await zonesOf(to);
    const trip = acceptHook(user, String(req.body?.key || ''), to, first?.name);
    await user.save();
    res.json({ trip: { ...trip, zone: first.name }, ...await travelHere(user) });
});

/** Coger una línea desde la estación o el puerto de la zona. → { trip, money, ...travelHere } */
router.post('/travel/lines/:key', async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    const from = userRegion(user);
    const { to, stop, mode } = takeLine(user, req.params.key, await readyRegions());
    const zones = await zonesOf(to);
    // Sin la parada entre sus zonas (o sin alcanzarla), a la primera de la región
    const zone = zones.find((z) => z.name === stop) || zones[0];
    if (!zone) throw new HttpError(409, 'Esa región todavía no está preparada');
    arrive(user, to, zone.name);
    await user.save();
    res.json({
        trip: { mode, from, to, fromName: REGIONS[from]?.name, toName: REGIONS[to]?.name, title: `Rumbo a ${REGIONS[to]?.name}`,
            zone: zone.name, lines: lineArrivalLines(from, to, mode) },
        money: user.money, ...await travelHere(user),
    });
});

/** Zonas donde el jugador ha visto una especie (solo esas) */
router.get('/pokedex/:id/locations', async (req, res) => {
    res.json(await seenLocations(await getUserOr404(req.user.username), req.params.id));
});

/** Compañero: quién va contigo y qué comenta de la zona en la que estás. */
router.get('/companion', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const team = await loadPokemons(user.pokemons);
    const zone = user.zone ? await Zone.findOne({ name: user.zone }, { name: 1, habitat: 1 }).lean() : null;
    res.json(companionView(user, team, { place: placeOf(zone), time: timeFor(user) }));
});

/** Lo que pasa en la zona fuera de los combates: encargos que te ofrecen, pasos que puedes hacer y su secreto. */
router.get('/here', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    // Cuentas de antes: se les reparten sus historias
    const changed = [ensureErrandPlan(user), ensureTravel(user), ensureOffers(user)].some(Boolean);
    if (changed) await user.save();
    const team = await loadPokemons(user.pokemons);
    res.json({ ...errandsHere(user, team), secret: secretView(user, team), fishing: fishingView(user), ...await travelHere(user) });
});

router.post('/errands/:id/accept', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const errand = acceptErrand(user, req.params.id);
    await user.save();
    const team = await loadPokemons(user.pokemons);
    res.json({ accepted: errand.id, next: errand.next, ...errandsHere(user, team), secret: secretView(user, team), fishing: fishingView(user) });
});

router.post('/errands/:id/advance', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const team = await loadPokemons(user.pokemons);
    const result = advanceErrand(user, req.params.id, team);
    // Algunos encargos dan una página del diario del explorador: te la da quien te lo pidió
    result.pages = syncPages(user).map(pageNotice);
    if (result.pages.length > 0 && result.done) {
        result.lines.push({ speaker: result.giver.name, sprite: result.giver.sprite,
            text: PAGE_HANDOVER.replaceAll('{region}', REGIONS[regionOfZoneName(user.zone)]?.name || '') });
    }
    await user.save();
    res.json({ result, ...errandsHere(user, team), secret: secretView(user, team), fishing: fishingView(user), money: user.money });
});

router.post('/secrets/:id', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const team = await loadPokemons(user.pokemons);
    const result = solveSecret(user, req.params.id, team);
    result.pages = syncPages(user).map(pageNotice);
    await user.save();
    res.json({ result, ...errandsHere(user, team), secret: secretView(user, team), fishing: fishingView(user), money: user.money });
});

/** Pesca: el pescador te da la caña que te toca. */
router.post('/fishing/rod', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const result = claimRod(user);
    await user.save();
    res.json({ ...result, fishing: fishingView(user) });
});

/** Lanzar la caña: { wait, window } (ms hasta que pica y para tirar). Un salvaje a medias se abandona. */
router.post('/fishing/cast', async (req, res) => {
    await leaveWildBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    const result = cast(user);
    await user.save();
    res.json(result);
});

/** Tirar: { result: 'early' | 'late' | 'item' | 'hooked' } (con 'hooked', el combate: POST /api/battle/fish). */
router.post('/fishing/reel', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const result = reel(user);
    await user.save();
    // Algo sacado del agua (pokemon u objeto) cuenta para la meta de la comunidad
    if (['hooked', 'item'].includes(result.result)) await trackCommunity(user, [{ what: 'fish' }]).catch(() => {});
    res.json({ ...result, bag: { money: user.money, items: Object.fromEntries(user.items || []) } });
});

/** Álbum de fotos y concurso semanal de Lía (ver photos.js). */
router.get('/album', async (req, res) => {
    res.json(await albumView(await getUserOr404(req.user.username)));
});

router.delete('/album/:id', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    deletePhoto(user, req.params.id);
    await user.save();
    res.json(await albumView(user));
});

/** Presentar una foto al concurso de esta semana. */
router.post('/album/:id/submit', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    await submitPhoto(user, req.params.id);
    res.json(await albumView(user));
});

/** Recoger el premio del concurso de la semana pasada: { rank, rewards, ...álbum }. */
router.post('/contest/claim', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const result = await claimContest(user);
    await user.save();
    res.json({ ...result, ...(await albumView(user)), money: user.money });
});

/** Tablón del Centro Pokémon: lo raro que han capturado otros jugadores (ver board.js). */
router.get('/board', async (req, res) => {
    res.json(await boardView(await getUserOr404(req.user.username)));
});

/** Apuntar un aviso del tablón como rumor en el Diario. Devuelve el tablón y el Diario. */
router.post('/board/:id/note', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const rumor = await noteBoardPost(user, req.params.id);
    await user.save();
    res.json({ rumor, board: await boardView(user), ...journalView(user) });
});

/** Diario: rumores y correo. Antes, llegan las cartas que ya tocan (ver journal.js). */
router.get('/journal', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    // Las páginas de lo que ya hubiera hecho (de antes de que existiera el diario) se apuntan aquí también
    const changed = Number(ensureErrandPlan(user)) + syncMail(user).length + syncPages(user).length;
    if (changed > 0) await user.save();
    res.json(journalView(user));
});

/** Diario del explorador: marcar las páginas nuevas como vistas (al abrir la pestaña Historia). */
router.post('/journal/pages/seen', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    if (markPagesSeen(user)) await user.save();
    res.json(journalView(user));
});

/** Abrir una carta: queda leída y se recogen sus adjuntos. */
router.post('/journal/mail/:id/open', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const result = openMail(user, req.params.id);
    // La carta sin remitente trae la primera página del diario del explorador
    const pages = syncPages(user).map(pageNotice);
    await user.save();
    res.json({ ...result, pages, ...journalView(user) });
});

router.get('/pokedex-rewards', async (req, res) => {
    res.json(pokedexRewardsView(await getUserOr404(req.user.username)));
});

router.post('/pokedex-rewards/:count/claim', async (req, res) => {
    res.json(await claimPokedexReward(await getUserOr404(req.user.username), req.params.count));
});

/** Eventos activos y los que empiezan en los próximos 7 días */
router.get('/events', async (req, res) => {
    const now = new Date();
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const events = await GameEvent.find({ enabled: { $ne: false }, end: { $gt: now }, start: { $lt: soon } }).lean();
    const items = allItems();
    // Los recurrentes salen una vez por cada vez que tocan en la semana, con sus fechas de esa vez
    const list = events.flatMap((e) => occurrences(e, now, 7).map((o) => ({
        ...e, start: o.start, end: o.end, active: o.start <= now,
        // Si los tipos rotan, los de ese día
        types: typesFor(e, dayKeyOf(o.start)),
    })));
    list.sort((a, b) => a.start - b.start);
    // De los productos estrella solo hace falta el nombre: el precio y el límite se ven en la tienda
    res.json(list.map((e) => ({
        ...e,
        shopItems: (e.shopItems || []).filter((s) => items[s.item]).map((s) => ({ item: s.item, name: items[s.item].name })),
    })));
});

export default router;

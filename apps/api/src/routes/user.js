import userController from "../controllers/userController.js";
import { getUserOr404 } from "../controllers/guards.js";
import { assertNoActiveBattle, getActiveBattle } from "../battle/service.js";
import Pokemon from "../models/pokemon.js";
import HttpError from "../utils/httpError.js";
import { allItems, addItems } from "../items.js";
import Zone, { zoneLockReason } from "../models/templates/zone.js";
import { Router } from "express";
import { pcInfo, buyPcBox } from "../storage.js";
import { sellPokemons } from "../selling.js";
import { setCompanion } from "../companion.js";
import { REGIONS, availableRegions, regionOfZone, userRegion, regionsView } from "../regions.js";

const router = Router();

router.get("/pokemons", async (req, res) => {
    res.send(await userController.getUserPokemons(req.user.username));
});

/** Elegir pokemon inicial. Las capturas van por POST /api/pokemon/capture. */
router.post("/pokemons", async (req, res) => {
    res.send(await userController.addStarter(req.user.username, req.body.pokemon));
});

router.get("/pokemons/pc", async (req, res) => {
    // ?full=1: con la lista de movimientos que pueden aprender (MT y Escama corazón en la mochila)
    res.send(await userController.getSavedPokemons(req.user.username, { full: req.query.full === '1' }));
});

router.post("/pokemons/pc", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.send(await userController.savePokemonToPc(req.user.username, req.body.pokemon));
});

router.delete("/pokemons/pc/:id", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.send(await userController.removePokemonFromPc(req.user.username, req.params.id));
});

/** Capacidad del PC y precio de la siguiente caja */
router.get("/pc", async (req, res) => {
    res.json(pcInfo(await getUserOr404(req.user.username)));
});

/** Comprar una caja más para el PC */
router.post("/pc/boxes", async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const pc = buyPcBox(user);
    await user.save();
    res.json({ pc, money: user.money });
});

/** Soltar varios del PC: { ids } (los favoritos se saltan) */
router.post("/pokemons/pc/release", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.json(await userController.releaseMany(req.user.username, req.body?.ids));
});

/** Vender varios del PC: { ids } (los favoritos y los de intercambios abiertos se saltan) */
router.post("/pokemons/pc/sell", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.json(await sellPokemons(await getUserOr404(req.user.username), req.body?.ids, { from: 'pc' }));
});

/** Vender un pokemon del equipo o del PC */
router.post("/pokemons/:id/sell", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.json(await sellPokemons(await getUserOr404(req.user.username), [req.params.id], { from: 'any', strict: true }));
});

/** Elegir compañero (uno del equipo) o dejar de llevarlo: { pokemonId | null } → { companion } */
router.put("/companion", async (req, res) => {
    const user = await getUserOr404(req.user.username);
    setCompanion(user, req.body?.pokemonId || null);
    await user.save();
    res.json({ companion: user.companion ? String(user.companion) : null });
});

/** Marcar o desmarcar como favorito: { favorite } */
router.put("/pokemons/:id/favorite", async (req, res) => {
    res.json(await userController.setFavorite(req.user.username, req.params.id, req.body?.favorite));
});

router.put("/pokemons/heal", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.send(await userController.healPokemons(req.user.username));
});

router.put("/pokemons/swap", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const { id1, id2 } = req.body;
    res.send(await userController.swapPokemons(req.user.username, id1, id2));
});

router.delete("/pokemons/:id", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.send(await userController.removePokemon(req.user.username, req.params.id));
});

/**
 * Movimiento pendiente: { move, forget } (forget = movimiento a olvidar, o null para no aprenderlo).
 * Se puede decidir en mitad de un combate (al subir de nivel): solo cambia los movimientos del pokemon,
 * que el combate vuelve a leer en cada turno.
 */
router.post("/pokemons/:id/learn", async (req, res) => {
    const { move, forget = null } = req.body;
    res.json(await userController.learnMove(req.user.username, req.params.id, move, forget));
});

/** Quitar el objeto equipado: vuelve a la mochila. */
router.delete("/pokemons/:id/held", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    const pokemon = await Pokemon.findById(req.params.id).catch(() => null);
    if (!pokemon || String(pokemon.owner) !== String(user._id)) throw new HttpError(404, "Pokemon no encontrado");
    if (!pokemon.heldItem) throw new HttpError(409, `${pokemon.name} no lleva ningún objeto`);
    if (allItems()[pokemon.heldItem]) addItems(user, pokemon.heldItem, 1);
    pokemon.heldItem = null;
    await Promise.all([pokemon.save(), user.save()]);
    res.json({ pokemon: await Pokemon.findById(pokemon._id), items: Object.fromEntries(user.items || []) });
});

/** Orden de los movimientos: { order: [nombres] } */
router.put("/pokemons/:id/moves", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    res.json(await userController.reorderMoves(req.user.username, req.params.id, req.body.order));
});

router.get("/data/:username", async (req, res) => {
    const user = await userController.getUser(req.params.username);
    if (!user) throw new HttpError(404, "usuario no encontrado");
    res.send(user);
});

/** Cambio de zona: bloqueado si no cumple los requisitos de la zona (nivel máximo y medallas). */
router.put("/zone", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    const zone = await Zone.findOne({ name: req.body.zone }).populate("gym");
    if (!zone) throw new HttpError(404, "Zona no encontrada");
    if (regionOfZone(zone) !== userRegion(user)) throw new HttpError(403, "Esa zona es de otra región: primero viaja a ella");
    const locked = zoneLockReason(zone, user);
    if (locked) throw new HttpError(403, locked);
    await userController.setZone(user.username, zone.name);
    res.json({ message: "ok" });
});

/** Viajar a otra región (de las disponibles): se llega a su primera zona. */
router.put("/region", async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    const region = String(req.body?.region || "");
    if (!REGIONS[region]) throw new HttpError(404, "Esa región no existe");
    if (!availableRegions(user).includes(region)) throw new HttpError(403, "Para viajar a otras regiones, primero gana la Liga de la tuya");
    const zones = (await Zone.find({}).lean()).filter((z) => regionOfZone(z) === region).sort((a, b) => (a.order || 0) - (b.order || 0));
    if (zones.length === 0) throw new HttpError(409, "Esa región todavía no está preparada");
    user.region = region;
    user.zone = zones[0].name;
    await user.save();
    res.json(regionsView(user));
});

router.put("/reset", async (req, res) => {
    // Un combate a medias se abandona y sus rivales se borran
    const user = await getUserOr404(req.user.username);
    const battle = await getActiveBattle(user._id);
    if (battle) {
        await Pokemon.deleteMany({ _id: { $in: battle.enemyTeam }, owner: null });
        battle.status = 'abandoned';
        await battle.save();
    }
    // Se puede cambiar de modo (Ironman o normal) al empezar de nuevo
    const ironMan = typeof req.body?.ironMan === 'boolean' ? req.body.ironMan : undefined;
    const reset = await userController.resetUser(req.user.username, { ironMan });
    res.json({ message: "ok", ironMan: Boolean(reset.ironMan) });
});

export default router;

import userController from "../controllers/userController.js";
import zoneController from "../controllers/pokemon/zoneController.js";
import { getUserOr404, sameId } from "../controllers/guards.js";
import HttpError from "../utils/httpError.js";
import Zone from "../models/templates/zone.js";
import { Router } from "express";

const router = Router();

router.get("/pokemons", async (req, res) => {
    res.send(await userController.getUserPokemons(req.user.username));
});

/** Elegir pokemon inicial. Las capturas van por POST /api/pokemon/capture. */
router.post("/pokemons", async (req, res) => {
    res.send(await userController.addStarter(req.user.username, req.body.pokemon));
});

router.get("/pokemons/pc", async (req, res) => {
    res.send(await userController.getSavedPokemons(req.user.username));
});

router.post("/pokemons/pc", async (req, res) => {
    res.send(await userController.savePokemonToPc(req.user.username, req.body.pokemon));
});

router.delete("/pokemons/pc/:id", async (req, res) => {
    res.send(await userController.removePokemonFromPc(req.user.username, req.params.id));
});

router.put("/pokemons/heal", async (req, res) => {
    res.send(await userController.healPokemons(req.user.username));
});

router.put("/pokemons/swap", async (req, res) => {
    const { id1, id2 } = req.body;
    res.send(await userController.swapPokemons(req.user.username, id1, id2));
});

router.delete("/pokemons/:id", async (req, res) => {
    res.send(await userController.removePokemon(req.user.username, req.params.id));
});

router.get("/data/:username", async (req, res) => {
    const user = await userController.getUser(req.params.username);
    if (!user) throw new HttpError(404, "usuario no encontrado");
    res.send(user);
});

router.post("/clear", async (req, res) => {
    await userController.clearFight(req.user.username);
    res.json({ message: "ok" });
});

/**
 * Gimnasio superado: sube el nivel máximo del usuario.
 * Solo vale el gimnasio de la zona actual. Que el combate se haya ganado de verdad
 * no se puede comprobar hasta que los combates se resuelvan en el servidor (Fase 2).
 */
router.put("/gym/complete", async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const gym = await zoneController.getGymByZone(user.zone);
    if (!gym || gym.error || !sameId(gym._id, req.body.gymId)) {
        throw new HttpError(403, "Ese gimnasio no es el de tu zona");
    }
    user.maxLevel = Math.max(user.maxLevel, (gym.maxLevel || 0) + 10);
    await user.save();
    res.json({ maxLevel: user.maxLevel });
});

/** Cambio de zona: bloqueado si el gimnasio de la zona exige más nivel del que tiene el usuario. */
router.put("/zone", async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const zone = await Zone.findOne({ name: req.body.zone }).populate("gym");
    if (!zone) throw new HttpError(404, "Zona no encontrada");
    if (zone.gym && zone.gym.maxLevel > user.maxLevel) {
        throw new HttpError(403, `Necesitas nivel máximo ${zone.gym.maxLevel} para entrar en ${zone.name}`);
    }
    await userController.setZone(user.username, zone.name);
    res.json({ message: "ok" });
});

router.put("/reset", async (req, res) => {
    await userController.resetUser(req.user.username);
    res.json({ message: "ok" });
});

export default router;

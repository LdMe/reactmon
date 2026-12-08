import { Router } from "express";

import zoneController from "../controllers/pokemon/zoneController.js";
import { getUserOr404 } from "../controllers/guards.js";
import { zoneLockReason, zoneRequirements } from "../models/templates/zone.js";
import { regionOfZone, userRegion, gymLevels } from "../regions.js";
import { getSettings } from "../settings.js";

const router = Router();

/** Zonas de la región del usuario, en orden, con sus requisitos y si están bloqueadas para él. */
router.get("/", async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const region = userRegion(user);
    const zones = (await zoneController.getZones()).filter((zone) => regionOfZone(zone) === region);
    const bonus = getSettings().gymLevelBonus;
    res.json(zones.map((zone) => {
        const data = zone.toObject();
        // Nivel del gimnasio para este jugador (el mapa lo enseña sin entrar), como en GET /:name
        const gym = data.gym && typeof data.gym === 'object' && !data.gym.error ? { ...data.gym, ...gymLevels(user, data.gym, bonus) } : data.gym;
        return { ...data, gym, pokemon_species: undefined, requirements: zoneRequirements(zone), lockedReason: zoneLockReason(zone, user) };
    }));
});

router.get("/:name", async (req, res) => {
    const name = req.params.name;
    const zone = await zoneController.getZone(name);
    // Nivel del gimnasio según el acto de la región para este jugador (ver regions.js)
    if (zone?.gym && !zone.gym.error && req.user?.username) {
        const user = await getUserOr404(req.user.username);
        const gym = zone.gym.toObject ? zone.gym.toObject() : zone.gym;
        zone.gym = { ...gym, ...gymLevels(user, gym, getSettings().gymLevelBonus) };
    }
    res.json(zone);
});
export default router;

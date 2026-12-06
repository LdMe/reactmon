import { Router } from "express";

import zoneController from "../controllers/pokemon/zoneController.js";
import { getUserOr404 } from "../controllers/guards.js";
import { zoneLockReason, zoneRequirements } from "../models/templates/zone.js";
import { regionOfZone, userRegion } from "../regions.js";

const router = Router();

/** Zonas de la región del usuario, en orden, con sus requisitos y si están bloqueadas para él. */
router.get("/", async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const region = userRegion(user);
    const zones = (await zoneController.getZones()).filter((zone) => regionOfZone(zone) === region);
    res.json(zones.map((zone) => ({
        ...zone.toObject(),
        pokemon_species: undefined,
        requirements: zoneRequirements(zone),
        lockedReason: zoneLockReason(zone, user),
    })));
});

router.get("/:name", async (req, res) => {
    const name = req.params.name;
    const zone = await zoneController.getZone(name);
    res.json(zone);
});
export default router;

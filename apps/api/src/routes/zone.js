import { Router } from "express";

import zoneController from "../controllers/pokemon/zoneController.js";
import { getUserOr404 } from "../controllers/guards.js";
import { zoneLockReason, zoneRequirements } from "../models/templates/zone.js";

const router = Router();

/** Zonas en orden, con sus requisitos y si están bloqueadas para el usuario. */
router.get("/", async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const zones = await zoneController.getZones();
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

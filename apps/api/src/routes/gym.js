import { gymBlockedReason } from '../villains.js';
import { gymLevels } from '../regions.js';
import { getSettings } from '../settings.js';
import gymController from "../controllers/gymController.js";
import { Router } from "express";
import userController from "../controllers/userController.js";
import zoneController from "../controllers/pokemon/zoneController.js";
const router = Router();

router.get("/", async(req, res) => {
    try {
        const gyms = await gymController.getAllGyms();
        res.json(gyms);
    }
    catch (error) {
        console.error(error);
        res.status(500).json({error:"error al obtener gimnasios"});
    }
});
router.get("/zone", async(req, res) => {
    const user = await userController.getUser(req.user.username);
    const gym = await zoneController.getGymByZone(user.zone);
    // Cerrado mientras el Equipo Ocaso siga en la zona (ver villains.js)
    if (gym && !gym.error) {
        // Nivel al que lucha y nivel máximo que da, según el acto de la región (ver regions.js)
        res.json({ ...(gym.toObject ? gym.toObject() : gym), ...gymLevels(user, gym, getSettings().gymLevelBonus), blocked: gymBlockedReason(user) });
        return;
    }
    res.json(gym);

})

router.get("/:id", async(req, res) => {
    try {
        const gym = await gymController.getGym(req.params.id);
        res.json(gym);
    }
    catch (error) {
        console.error(error);
        res.status(500).json({error:"error al obtener gimnasio"});
    }
});

export default router;
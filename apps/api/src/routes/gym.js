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
import { Router } from "express";
import * as admin from "../controllers/adminController.js";
import { ITEMS } from "../items.js";
import { getSettings, updateSettings } from "../settings.js";
import Zone from "../models/templates/zone.js";

/** /api/admin (solo administradores: ver router.js). Los errores los recoge el manejador de app.js. */
const router = Router();

// Resumen y mantenimiento
router.get("/stats", async (req, res) => res.json(await admin.getStats()));
router.get("/maintenance", async (req, res) => res.json(await admin.getMaintenance()));
router.post("/maintenance/cleanup", async (req, res) => res.json(await admin.runCleanup()));

// Datos para los selectores
router.get("/species", async (req, res) => res.json(await admin.getSpecies()));
router.get("/habitats", async (req, res) => res.json(await admin.getHabitats()));
router.get("/types", async (req, res) => res.json(await admin.getTypes()));
router.get("/catalog", (req, res) => res.json(admin.getCatalog()));
router.get("/items", (req, res) => res.json(Object.entries(ITEMS).map(([key, item]) => ({ key, ...item }))));

// Usuarios
router.get("/users", async (req, res) => res.json(await admin.listUsers()));
router.get("/users/:id", async (req, res) => res.json(await admin.getUserDetail(req.params.id)));
router.patch("/users/:id", async (req, res) => res.json(await admin.updateUser(req.params.id, req.body, req.user.username)));
router.post("/users/:id/heal", async (req, res) => res.json(await admin.healUser(req.params.id)));
router.post("/users/:id/end-battle", async (req, res) => res.json(await admin.endUserBattle(req.params.id)));
router.post("/users/:id/reset", async (req, res) => res.json(await admin.resetUser(req.params.id)));
router.post("/users/:id/pokemons", async (req, res) => res.json(await admin.giftPokemon(req.params.id, req.body)));
router.delete("/users/:id/pokemons/:pokemonId", async (req, res) => res.json(await admin.releasePokemon(req.params.id, req.params.pokemonId)));
router.delete("/users/:id", async (req, res) => {
    await admin.deleteUser(req.params.id, req.user.username);
    res.json({ ok: true });
});

// Zonas
router.get("/zones", async (req, res) => res.json(await admin.listZones()));
router.post("/zones", async (req, res) => res.status(201).json(await admin.createZone(req.body)));
router.put("/zones/order", async (req, res) => res.json(await admin.reorderZones(req.body.ids)));
router.put("/zones/:id", async (req, res) => res.json(await admin.updateZone(req.params.id, req.body)));
router.delete("/zones/:id", async (req, res) => res.json(await admin.deleteZone(req.params.id)));

// Gimnasios
router.get("/gyms", async (req, res) => res.json(await admin.listGyms()));
router.post("/gyms", async (req, res) => res.status(201).json(await admin.createGym(req.body)));
router.put("/gyms/:id", async (req, res) => res.json(await admin.updateGym(req.params.id, req.body)));
router.delete("/gyms/:id", async (req, res) => res.json(await admin.deleteGym(req.params.id)));

// Eventos
router.get("/events", async (req, res) => res.json(await admin.listEvents()));
router.post("/events", async (req, res) => res.status(201).json(await admin.createEvent(req.body)));
router.put("/events/:id", async (req, res) => res.json(await admin.updateEvent(req.params.id, req.body)));
router.delete("/events/:id", async (req, res) => res.json(await admin.deleteEvent(req.params.id)));

// Ajustes del juego
router.get("/settings", (req, res) => res.json(getSettings()));
router.put("/settings", async (req, res) => {
    res.json(await updateSettings(req.body, { items: ITEMS, zoneExists: (name) => Zone.exists({ name }) }));
});

export default router;

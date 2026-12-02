import express, { Router } from "express";
import { saveImage, UPLOAD_TYPES, MAX_UPLOAD_BYTES } from "../uploads.js";
import * as admin from "../controllers/adminController.js";
import { allItems, itemCatalog, ITEM_ICONS, CUSTOM_KINDS, normalizeCustomItem, customItemKey } from "../items.js";
import HttpError from "../utils/httpError.js";
import { missionCatalog, normalizeMissionSettings } from "../missions.js";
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
router.get("/items", (req, res) => res.json(itemCatalog()));

// Objetos creados en el panel (tienda)
const settingsDeps = () => ({ items: allItems(), zoneExists: (name) => Zone.exists({ name }) });
router.get("/items/options", (req, res) => res.json({ icons: ITEM_ICONS, kinds: CUSTOM_KINDS }));
router.post("/items", async (req, res) => {
    const item = normalizeCustomItem(req.body);
    const key = customItemKey(item.name, allItems());
    const { customItems, shop } = getSettings();
    await updateSettings({ customItems: { ...customItems, [key]: item }, shop: { ...shop, [key]: { enabled: req.body.enabled !== false } } },
        { ...settingsDeps(), items: { ...allItems(), [key]: item } });
    res.status(201).json({ key, items: itemCatalog() });
});
router.put("/items/:key", async (req, res) => {
    const { customItems, shop } = getSettings();
    if (!customItems[req.params.key]) throw new HttpError(404, "Solo se pueden editar los objetos creados en el panel");
    const item = normalizeCustomItem(req.body);
    await updateSettings({
        customItems: { ...customItems, [req.params.key]: item },
        shop: { ...shop, [req.params.key]: { enabled: req.body.enabled !== false } },
    }, { ...settingsDeps(), items: { ...allItems(), [req.params.key]: item } });
    res.json({ key: req.params.key, items: itemCatalog() });
});
/** Los jugadores que lo tengan lo dejan de ver en la mochila; se quita de la tienda y del inicio. */
router.delete("/items/:key", async (req, res) => {
    const { customItems, shop, startingItems } = getSettings();
    if (!customItems[req.params.key]) throw new HttpError(404, "Solo se pueden borrar los objetos creados en el panel");
    const { [req.params.key]: _removed, ...rest } = customItems;
    const { [req.params.key]: _shop, ...restShop } = shop;
    const { [req.params.key]: _start, ...restStart } = startingItems;
    await updateSettings({ customItems: rest, shop: restShop, startingItems: restStart }, { ...settingsDeps(), items: { ...allItems() } });
    res.json({ items: itemCatalog() });
});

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

// Imágenes (zonas de día y de noche): el cuerpo es la imagen tal cual (Content-Type image/png, jpeg o webp)
router.post("/uploads", express.raw({ type: UPLOAD_TYPES, limit: MAX_UPLOAD_BYTES }), async (req, res) => {
    res.status(201).json({ url: await saveImage(req.body) });
});

// Zonas
router.get("/zones", async (req, res) => res.json(await admin.listZones()));
router.post("/zones", async (req, res) => res.status(201).json(await admin.createZone(req.body)));
router.post("/zones/preview", async (req, res) => res.json(await admin.previewSpawn(req.body)));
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

// Misiones: tipos y números
router.get("/missions", (req, res) => res.json(missionCatalog()));
router.put("/missions", async (req, res) => {
    await updateSettings({ missions: normalizeMissionSettings(req.body) }, settingsDeps());
    res.json(missionCatalog());
});

// Ajustes del juego
router.get("/settings", (req, res) => res.json(getSettings()));
router.put("/settings", async (req, res) => {
    res.json(await updateSettings(req.body, settingsDeps()));
});

export default router;

import * as testing from '../testing.js';
import express, { Router } from "express";
import { saveImage, UPLOAD_TYPES, MAX_UPLOAD_BYTES } from "../uploads.js";
import * as admin from "../controllers/adminController.js";
import { allItems, itemCatalog, ITEM_ICONS, CUSTOM_KINDS, normalizeCustomItem, customItemKey } from "../items.js";
import HttpError from "../utils/httpError.js";
import { missionCatalog, normalizeMissionSettings } from "../missions.js";
import { PackType, listPackTypes, normalizePack, packKey, packSources, normalizePackSources, packOdds, rollPack, findPackType, givePack, PACK_TIERS, POKEMON_SOURCES } from "../packs.js";
import User from "../models/user.js";
import { getSettings, updateSettings } from "../settings.js";
import { marketHistory } from "../market.js";
import { economySummary } from "../economy.js";
import { trainerTypes, normalizeTrainerType, trainerTypeKey, typeKeyFor } from "../trainerLines.js";

/**
 * Tipos de entrenador para el panel, ordenados por nombre, con dónde sale cada uno
 * (`usedBy`: entrenadores de las zonas y de los gimnasios que son de ese tipo por su título).
 */
const trainerTypesView = async () => {
    const types = trainerTypes();
    const usedBy = {};
    const add = (name, where) => {
        const key = typeKeyFor(name, types);
        if (key) (usedBy[key] ||= []).push({ name, where });
    };
    for (const zone of await Zone.find({}, { name: 1, trainers: 1 }).lean()) {
        for (const t of zone.trainers || []) add([t.title, t.name].filter(Boolean).join(" "), zone.name);
    }
    for (const gym of await Gym.find({}, { name: 1, trainers: 1 }).lean()) {
        for (const t of gym.trainers || []) if (t?.name) add(t.name, gym.name);
    }
    return Object.entries(types)
        .map(([key, t]) => ({ key, ...t, usedBy: usedBy[key] || [] }))
        .sort((a, b) => a.name.localeCompare(b.name));
};
import { APPEARANCES } from "../../content/appearances.js";
import Zone from "../models/templates/zone.js";
import Gym from "../models/gym.js";
import storyRouter from "./adminStory.js";
import { CURVE, ACT_BANDS } from "../regions.js";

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
/** Curva de niveles (ver regions.js): para enseñar en el panel a qué nivel se juega lo escrito */
router.get("/levels", (req, res) => res.json({ curve: CURVE, bands: ACT_BANDS }));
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
// Modo prueba: atajos sobre la propia cuenta del admin (ver testing.js)
router.get("/testing", async (req, res) => res.json(await testing.getTesting(req.user.username)));
router.put("/testing/time", async (req, res) => res.json(await testing.setTestTime(req.user.username, req.body.time ?? null)));
router.put("/testing/next-wild", async (req, res) => res.json(await testing.setNextWild(req.user.username, req.body)));
router.post("/testing/weaken", async (req, res) => res.json(await testing.weakenEnemies(req.user.username)));
router.post("/testing/hatch", async (req, res) => res.json(await testing.hatchEggs(req.user.username)));
router.post("/testing/region", async (req, res) => res.json(await testing.grantRegion(req.user.username, req.body)));
router.post("/testing/missions", async (req, res) => res.json(await testing.resetMissions(req.user.username)));
router.post("/testing/styles", async (req, res) => res.json(await testing.unlockStyles(req.user.username)));
router.post("/testing/resources", async (req, res) => res.json(await testing.giveResources(req.user.username, req.body)));
router.get("/testing/moves", async (req, res) => res.json(await testing.listMoves(req.user.username)));
router.get("/testing/team", async (req, res) => res.json(await testing.testTeam(req.user.username)));
router.post("/testing/pokemon", async (req, res) => res.json(await testing.addTestPokemon(req.user.username, req.body)));
router.patch("/testing/pokemon/:id", async (req, res) => res.json(await testing.editTestPokemon(req.user.username, req.params.id, req.body)));
router.post("/testing/heal", async (req, res) => res.json(await testing.healTestTeam(req.user.username)));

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

// Economía: dinero generado y gastado, por origen y por jugador
router.get("/economy", async (req, res) => res.json(await economySummary({ days: req.query.days })));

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

// Sobres: tipos (crear, editar, borrar, probar) y de dónde salen
const packsView = async () => ({
    packs: (await listPackTypes()).map((p) => ({ ...p, odds: packOdds(p) })),
    sources: packSources(),
    tiers: PACK_TIERS,
    pokemonSources: POKEMON_SOURCES,
});
router.get("/packs", async (req, res) => res.json(await packsView()));
router.post("/packs", async (req, res) => {
    await listPackTypes(); // crea los de serie si aún no existen (si no, ya no se crearían)
    const data = await normalizePack(req.body);
    const key = await packKey(data.name);
    await PackType.create({ ...data, key });
    res.status(201).json({ key, ...(await packsView()) });
});
router.put("/packs/sources", async (req, res) => {
    await updateSettings({ packSources: await normalizePackSources(req.body) }, settingsDeps());
    res.json(await packsView());
});
router.put("/packs/:key", async (req, res) => {
    const data = await normalizePack(req.body);
    const updated = await PackType.findOneAndUpdate({ key: req.params.key }, { $set: data });
    if (!updated) throw new HttpError(404, "Ese sobre no existe");
    res.json({ key: req.params.key, ...(await packsView()) });
});
/** Borrar: deja de darse y los jugadores que lo tengan lo pierden. No se puede si alguna fuente lo usa. */
router.delete("/packs/:key", async (req, res) => {
    const key = req.params.key;
    const sources = packSources();
    const used = [...sources.missions.map((m) => m.pack), sources.gym, sources.league, sources.tower.pack, sources.pvp, sources.pokedex].includes(key);
    if (used) throw new HttpError(409, "Ese sobre se usa en «De dónde salen»: cámbialo allí antes de borrarlo");
    const removed = await PackType.deleteOne({ key });
    if (!removed.deletedCount) throw new HttpError(404, "Ese sobre no existe");
    await User.updateMany({ [`packs.${key}`]: { $exists: true } }, { $unset: { [`packs.${key}`]: 1 } });
    res.json(await packsView());
});
/** Probar: abre uno de mentira (no da nada) con el pokemon de la zona del administrador. */
router.post("/packs/:key/simulate", async (req, res) => {
    const pack = await findPackType(req.params.key);
    if (!pack) throw new HttpError(404, "Ese sobre no existe");
    const user = await User.findOne({ username: req.user.username });
    res.json({ contents: await rollPack(pack, user, { apply: false }) });
});
/** Regalar sobres a un jugador */
router.post("/users/:id/packs", async (req, res) => {
    const pack = await findPackType(req.body.pack);
    if (!pack) throw new HttpError(400, "Ese sobre no existe");
    const count = Number(req.body.count ?? 1);
    if (!Number.isInteger(count) || count < 1 || count > 50) throw new HttpError(400, "Cantidad no válida (1-50)");
    const user = await User.findById(req.params.id).catch(() => null);
    if (!user) throw new HttpError(404, "Jugador no encontrado");
    givePack(user, pack.key, count);
    await user.save();
    res.json({ packs: user.packs });
});

// Historia: encargos, cartas y rumores (ver story.js)
router.use("/story", storyRouter);

// Ajustes del juego
router.get("/settings", (req, res) => res.json(getSettings()));
/** Catálogo de aspectos de entrenador (para elegir el del líder de un gimnasio y los precios del estilo) */
router.get("/appearances", (req, res) => res.json(Object.entries(APPEARANCES).map(([key, a]) => ({ key, name: a.name, rarity: a.rarity }))));
/** Tipos de entrenador con sus frases (predefinidos y del panel) */
router.get("/trainer-types", async (req, res) => res.json(await trainerTypesView()));
/** Crear un tipo: { name, titles, sprite, intro, win, lose } (copiar otro: se mandan sus frases) */
router.post("/trainer-types", async (req, res) => {
    const type = normalizeTrainerType(req.body);
    const key = trainerTypeKey(type.name);
    await updateSettings({ trainerTypes: { ...getSettings().trainerTypes, [key]: type } }, settingsDeps());
    res.status(201).json({ key, types: await trainerTypesView() });
});
/** Cambiar un tipo (uno predefinido se guarda como cambio y se puede deshacer) */
router.put("/trainer-types/:key", async (req, res) => {
    if (!trainerTypes()[req.params.key]) throw new HttpError(404, "Ese tipo no existe");
    const type = normalizeTrainerType(req.body);
    await updateSettings({ trainerTypes: { ...getSettings().trainerTypes, [req.params.key]: type } }, settingsDeps());
    res.json(await trainerTypesView());
});
/** Borrar un tipo del panel, o devolver uno predefinido a sus frases de siempre */
router.delete("/trainer-types/:key", async (req, res) => {
    const { [req.params.key]: removed, ...rest } = getSettings().trainerTypes || {};
    if (!removed) throw new HttpError(404, "Ese tipo no tiene cambios que deshacer");
    await updateSettings({ trainerTypes: rest }, settingsDeps());
    res.json(await trainerTypesView());
});
/** Mercado: últimas ofertas de jugadores (para detectar abusos) */
router.get("/market", async (req, res) => res.json(await marketHistory()));
router.put("/settings", async (req, res) => {
    res.json(await updateSettings(req.body, settingsDeps()));
});

export default router;

import { Router } from "express";
import HttpError from "../utils/httpError.js";
import User from "../models/user.js";
import Zone from "../models/templates/zone.js";
import { allItems } from "../items.js";
import { getSettings, updateSettings } from "../settings.js";
import { MAIL } from "../../content/mail.js";
import { CHARACTERS, NPCS, ARCS, PLACEHOLDERS } from "../../content/errands.js";
import {
    allCharacters, allNpcs, allArcs, activeCharacters, activeNpcs, activeArcKeys, editableMail, mailOverride, rumorLines,
    normalizeCharacter, normalizeNpc, normalizeArc, normalizeMailText, normalizeLetter, normalizeRumors, storyKey, letterId, LETTER_KINDS,
} from "../story.js";

/**
 * /api/admin/story: la historia editable (ver story.js). Personajes, secundarios e historias de los
 * encargos; texto de las cartas predefinidas, cartas nuevas y frases de los rumores.
 */
const router = Router();
const deps = () => ({ items: allItems(), zoneExists: (name) => Zone.exists({ name }) });
const story = () => getSettings().story || {};
const save = (section, value) => updateSettings({ story: { ...story(), [section]: value } }, deps());

/** Cuántas partidas usan cada historia, protagonista y secundario (en su plan de encargos). */
const usage = async () => {
    const count = { arcs: {}, characters: {}, npcs: {} };
    const add = (group, key) => { if (key) count[group][key] = (count[group][key] || 0) + 1; };
    for (const user of await User.find({ errandPlan: { $ne: null } }, { errandPlan: 1 }).lean()) {
        for (const plan of Object.values(user.errandPlan || {})) {
            add("arcs", plan?.arc);
            add("characters", plan?.giver);
            add("npcs", plan?.n1);
            add("npcs", plan?.n2);
        }
    }
    return count;
};

/** Las cartas del rival cambian de asunto según quién sea: en el panel se nombran por cuándo llegan. */
const rivalLabel = (id) => {
    const n = Number(id.split("-")[1]);
    return n ? `Del rival, tras ${n === 1 ? "la 1.ª Liga" : `${n} Ligas`}` : "Del rival";
};

/** Cómo se ve una carta predefinida en el panel (las que se escriben solas, sin texto que cambiar). */
const mailView = (def) => {
    const editable = editableMail(def);
    if (!editable) {
        return {
            id: def.id, editable: false, perRegion: Boolean(def.perRegion),
            subject: typeof def.subject === "string" ? def.subject : rivalLabel(def.id),
        };
    }
    const custom = mailOverride(def.id);
    const original = { subject: def.subject, body: def.body(), from: def.from() || {}, items: def.items() || [] };
    return { id: def.id, editable: true, modified: Boolean(custom), original, ...original, ...(custom || {}) };
};

const view = async () => {
    const used = await usage();
    return {
        characters: allCharacters().map((c) => ({ ...c, used: used.characters[c.key] || 0 })),
        npcs: allNpcs().map((n) => ({ ...n, used: used.npcs[n.key] || 0 })),
        arcs: allArcs().map((a) => ({ ...a, used: used.arcs[a.key] || 0 })),
        mail: MAIL.map(mailView),
        letters: Object.entries(story().letters || {}).map(([id, l]) => ({ id, ...l })),
        rumors: { ...rumorLines(), modified: Boolean(story().rumors) },
        placeholders: PLACEHOLDERS,
        letterKinds: LETTER_KINDS,
    };
};

/** Que quede al menos uno de cada para repartir en las partidas nuevas. */
const checkActive = () => {
    if (activeCharacters().length < 1) throw new HttpError(409, "Tiene que quedar al menos un protagonista");
    if (activeNpcs().length < 2) throw new HttpError(409, "Tienen que quedar al menos dos secundarios");
    if (activeArcKeys().length < 1) throw new HttpError(409, "Tiene que quedar al menos una historia");
};

const SECTIONS = {
    characters: { defaults: Object.fromEntries(CHARACTERS.map((c) => [c.key, c])), normalize: normalizeCharacter, name: "protagonista" },
    npcs: { defaults: Object.fromEntries(NPCS.map((n) => [n.key, n])), normalize: normalizeNpc, name: "secundario" },
    arcs: { defaults: ARCS, normalize: normalizeArc, name: "historia" },
    letters: { defaults: {}, normalize: (body) => normalizeLetter(body, allItems()), name: "carta" },
};
const sectionOf = (name) => {
    const section = SECTIONS[name];
    if (!section) throw new HttpError(404, "Eso no existe");
    return section;
};
/** Guarda un cambio y comprueba lo que queda activo (si falla, se deshace). */
const saveChecked = async (name, value) => {
    const before = story()[name];
    await save(name, value);
    try { checkActive(); } catch (error) { await save(name, before); throw error; }
};

router.get("/", async (req, res) => res.json(await view()));

router.put("/rumors", async (req, res) => {
    await save("rumors", normalizeRumors(req.body));
    res.json(await view());
});
router.delete("/rumors", async (req, res) => {
    const { rumors, ...rest } = story();
    if (!rumors) throw new HttpError(404, "Las frases no tienen cambios");
    await updateSettings({ story: rest }, deps());
    res.json(await view());
});

/** Crear: un protagonista, un secundario, una historia (vacía o copiando otra) o una carta. */
router.post("/:section", async (req, res) => {
    const section = sectionOf(req.params.section);
    const value = section.normalize(req.body);
    const current = story()[req.params.section] || {};
    const key = req.params.section === "letters"
        ? letterId()
        : storyKey(value.name, new Set([...Object.keys(section.defaults), ...Object.keys(current)]));
    await saveChecked(req.params.section, { ...current, [key]: value });
    res.status(201).json({ key, ...(await view()) });
});

/** Cambiar (lo predefinido se guarda como cambio y se puede deshacer). Las cartas predefinidas: su texto. */
router.put("/:section/:key", async (req, res) => {
    const { key } = req.params;
    if (req.params.section === "mail") {
        const value = normalizeMailText(key, req.body, allItems());
        await save("mail", { ...(story().mail || {}), [key]: value });
        return res.json(await view());
    }
    const section = sectionOf(req.params.section);
    const current = story()[req.params.section] || {};
    if (!section.defaults[key] && !current[key]) throw new HttpError(404, `Ese ${section.name} no existe`);
    await saveChecked(req.params.section, { ...current, [key]: section.normalize(req.body) });
    res.json(await view());
});

/**
 * Deshacer los cambios de algo predefinido, o borrar algo nuevo del panel. Lo nuevo que ya sale en alguna
 * partida no se borra (se quedaría sin historia a medias): se quita de las partidas nuevas.
 */
router.delete("/:section/:key", async (req, res) => {
    const { key } = req.params;
    const name = req.params.section;
    const section = name === "mail" ? { defaults: {} } : sectionOf(name);
    const { [key]: removed, ...rest } = story()[name] || {};
    if (!removed) throw new HttpError(404, "No tiene cambios que deshacer");
    if (!section.defaults[key] && name !== "mail" && name !== "letters") {
        const used = (await usage())[name]?.[key] || 0;
        if (used > 0) throw new HttpError(409, `Lo usan ${used} partida${used === 1 ? "" : "s"}: quítalo de las partidas nuevas en vez de borrarlo`);
    }
    await saveChecked(name, rest);
    res.json(await view());
});

export default router;

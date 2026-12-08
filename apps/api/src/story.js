/**
 * Contenido de la historia que se edita desde el panel: personajes y secundarios de los encargos, sus
 * historias, el texto de las cartas, cartas nuevas y las frases de los rumores.
 *
 * Lo predefinido está en content/ (errands.js, mail.js, rumors.js). Los cambios del panel se guardan en los
 * Ajustes (settings.story) y se aplican encima, como los tipos de entrenador:
 *   story = {
 *     characters: { [clave]: { name, sprite, f, removed } },   // cambios de los predefinidos o nuevos
 *     npcs:       { [clave]: { name, sprite, removed } },
 *     arcs:       { [clave]: { name, chapters, disabled } },
 *     mail:       { [id]: { subject, body, from, items } },     // texto de las cartas predefinidas
 *     letters:    { [id]: { from, subject, body, items, when: { kind, count }, since } },  // cartas del panel
 *     rumors:     { day, night, any },
 *   }
 * «Quitar» (removed / disabled) solo los saca de las partidas nuevas: quien ya los tiene en su partida los
 * conserva. Los cambios de texto sí se ven en las partidas en curso.
 */
import { randomUUID } from 'node:crypto';
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import {
    CHARACTERS, NPCS, ARCS, ARC_NAMES, CHAPTER_BADGES, ZONE_SLOTS, NPC_SLOTS, TYPE_SLOTS, PLACEHOLDERS,
} from '../content/errands.js';
import { MAIL } from '../content/mail.js';
import { RUMOR_LINES } from '../content/rumors.js';
import { APPEARANCES } from '../content/appearances.js';

const story = () => getSettings().story || {};
const changesOf = (section) => story()[section] || {};

// --- Personajes y secundarios -------------------------------------------------------------------------

/** Predefinidos con sus cambios y los nuevos del panel (también los quitados, para las partidas en curso). */
const mergePeople = (defaults, changes) => [
    ...defaults.map((d) => (changes[d.key] ? { ...d, ...changes[d.key], key: d.key, modified: true } : { ...d })),
    ...Object.entries(changes).filter(([key]) => !defaults.some((d) => d.key === key)).map(([key, c]) => ({ ...c, key, custom: true })),
];

export const allCharacters = () => mergePeople(CHARACTERS, changesOf('characters'));
export const allNpcs = () => mergePeople(NPCS, changesOf('npcs'));
/** Los que pueden salir en las partidas nuevas. */
export const activeCharacters = () => allCharacters().filter((c) => !c.removed);
export const activeNpcs = () => allNpcs().filter((n) => !n.removed);

// --- Historias -----------------------------------------------------------------------------------------

export const allArcs = () => {
    const changes = changesOf('arcs');
    const keys = [...Object.keys(ARCS), ...Object.keys(changes).filter((k) => !ARCS[k])];
    return keys.map((key) => {
        const c = changes[key] || {};
        return {
            key, name: c.name || ARC_NAMES[key] || key, chapters: c.chapters || ARCS[key],
            disabled: Boolean(c.disabled), custom: !ARCS[key], modified: Boolean(ARCS[key] && (c.chapters || c.name)),
        };
    }).filter((a) => a.chapters?.length === CHAPTER_BADGES.length);
};
export const arcChapters = (key) => allArcs().find((a) => a.key === key)?.chapters || null;
export const activeArcKeys = () => allArcs().filter((a) => !a.disabled).map((a) => a.key);

// --- Cartas y rumores ----------------------------------------------------------------------------------

/**
 * Cartas predefinidas cuyo texto se puede cambiar: las que dicen siempre lo mismo (las de cada región, las
 * del rival o las que cambian según lo que hayas hecho se escriben solas).
 */
export const editableMail = (def) => typeof def.subject === 'string' && def.body.length === 0 && !def.perRegion;
/** Lo cambiado en el panel de una carta predefinida (o null). */
export const mailOverride = (id) => changesOf('mail')[id] || null;
/** Cartas del panel que le tocan ahora a este jugador. */
export const panelLetters = (user, now = new Date()) => Object.entries(changesOf('letters'))
    .filter(([, l]) => letterDue(l, user, now))
    .map(([id, l]) => ({ id, from: l.from?.name || '', sprite: l.from?.sprite || null, subject: l.subject, body: l.body, items: l.items || [] }));

const letterDue = (letter, user, now) => {
    if (letter.since && new Date(letter.since) > now) return false;
    const count = letter.when?.count || 0;
    if (letter.when?.kind === 'badges') return (user.badges || []).length >= count;
    if (letter.when?.kind === 'champions') return (user.champions || []).length >= count;
    return true;
};

export const rumorLines = () => ({ ...RUMOR_LINES, ...(changesOf('rumors')) });

// --- Validación (del panel) ----------------------------------------------------------------------------

const text = (value, name, min, max) => {
    const t = String(value ?? '').replace(/\r\n/g, '\n').trim();
    if (t.length < min) throw new HttpError(400, min === 1 ? `${name}: no puede estar vacío` : `${name}: al menos ${min} caracteres`);
    if (t.length > max) throw new HttpError(400, `${name}: como mucho ${max} caracteres`);
    return t;
};
const sprite = (value, name) => {
    const key = String(value || '');
    if (!APPEARANCES[key]) throw new HttpError(400, `${name}: ese aspecto no existe`);
    return key;
};
/** Que solo use {huecos} que existen. */
const placeholders = (value, name, allowed) => {
    const wrong = [...String(value).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((k) => !allowed.includes(k));
    if (wrong.length) throw new HttpError(400, `${name}: {${wrong[0]}} no existe. Se puede usar: ${allowed.map((k) => `{${k}}`).join(' ')}`);
    return value;
};
const items = (list, catalog) => {
    if (!Array.isArray(list)) return [];
    if (list.length > 6) throw new HttpError(400, 'Como mucho 6 objetos');
    return list.filter((i) => i?.item).map(({ item, quantity }) => {
        if (!catalog[item]) throw new HttpError(400, `El objeto ${item} no existe`);
        const n = Number(quantity);
        if (!Number.isInteger(n) || n < 1 || n > 99) throw new HttpError(400, `${catalog[item].name}: cantidad entre 1 y 99`);
        return { item, quantity: n };
    });
};

export const normalizeCharacter = (body) => ({
    name: text(body.name, 'Nombre', 1, 30), sprite: sprite(body.sprite, 'Aspecto'), f: Boolean(body.f), removed: Boolean(body.removed),
});
export const normalizeNpc = (body) => ({
    name: text(body.name, 'Nombre', 2, 40), sprite: sprite(body.sprite, 'Aspecto'), removed: Boolean(body.removed),
});

const oneOf = (value, list, name) => {
    const v = value === '' || value === undefined ? null : value;
    if (v !== null && !list.includes(v)) throw new HttpError(400, `${name}: tiene que ser uno de ${list.join(', ')}`);
    return v;
};

export const normalizeArc = (body) => {
    const chapters = body.chapters;
    if (!Array.isArray(chapters) || chapters.length !== CHAPTER_BADGES.length) throw new HttpError(400, `Una historia tiene ${CHAPTER_BADGES.length} capítulos`);
    const checked = (value, name, min, max) => placeholders(text(value, name, min, max), name, PLACEHOLDERS);
    return {
        name: text(body.name, 'Nombre de la historia', 1, 40),
        disabled: Boolean(body.disabled),
        chapters: chapters.map((c, i) => {
            const label = `Capítulo ${i + 1}`;
            if (!Array.isArray(c.steps) || c.steps.length < 1 || c.steps.length > 4) throw new HttpError(400, `${label}: de 1 a 4 pasos`);
            const chapter = {
                title: checked(c.title, `${label}: título`, 1, 60),
                offer: checked(c.offer, `${label}: lo que te piden`, 1, 1200),
                steps: c.steps.map((s, j) => {
                    const step = `${label}, paso ${j + 1}`;
                    return {
                        zone: oneOf(s.zone || 'at', ZONE_SLOTS, `${step}: zona`),
                        npc: oneOf(s.npc, NPC_SLOTS, `${step}: quién habla`),
                        needs: oneOf(s.needs, TYPE_SLOTS, `${step}: tipo`),
                        hint: checked(s.hint, `${step}: lo que pone el Diario`, 1, 240),
                        text: checked(s.text, `${step}: lo que te dicen`, 1, 800),
                    };
                }),
            };
            if (String(c.thanks || '').trim()) chapter.thanks = checked(c.thanks, `${label}: las gracias`, 1, 800);
            if (String(c.outro || '').trim()) chapter.outro = checked(c.outro, `${label}: lo que pasa después`, 1, 800);
            return chapter;
        }),
    };
};

const MAIL_PLACEHOLDERS = ['player', 'rival'];
const from = (value) => {
    const name = text(value?.name, 'Remitente', 1, 40);
    return { name, sprite: value?.sprite ? sprite(value.sprite, 'Aspecto del remitente') : null };
};

export const normalizeMailText = (id, body, catalog) => {
    const def = MAIL.find((m) => m.id === id);
    if (!def) throw new HttpError(404, 'Esa carta no existe');
    if (!editableMail(def)) throw new HttpError(409, 'El texto de esta carta se escribe solo (cambia según la región o lo que haya hecho el jugador)');
    return {
        subject: placeholders(text(body.subject, 'Asunto', 1, 80), 'Asunto', MAIL_PLACEHOLDERS),
        body: placeholders(text(body.body, 'Texto', 1, 3000), 'Texto', MAIL_PLACEHOLDERS),
        from: from(body.from),
        items: items(body.items, catalog),
    };
};

export const LETTER_KINDS = ['all', 'badges', 'champions'];
export const normalizeLetter = (body, catalog) => {
    const kind = oneOf(body.when?.kind || 'all', LETTER_KINDS, 'Cuándo llega');
    const count = kind === 'all' ? 0 : Number(body.when?.count);
    if (kind !== 'all' && (!Number.isInteger(count) || count < 1 || count > 50)) throw new HttpError(400, 'Cuántas: entre 1 y 50');
    let since = null;
    if (body.since) {
        since = new Date(body.since);
        if (Number.isNaN(since.getTime())) throw new HttpError(400, 'Fecha no válida');
        since = since.toISOString();
    }
    return {
        from: from(body.from),
        subject: placeholders(text(body.subject, 'Asunto', 1, 80), 'Asunto', MAIL_PLACEHOLDERS),
        body: placeholders(text(body.body, 'Texto', 1, 3000), 'Texto', MAIL_PLACEHOLDERS),
        items: items(body.items, catalog),
        when: { kind, count },
        since,
    };
};

export const normalizeRumors = (body) => Object.fromEntries(Object.keys(RUMOR_LINES).map((time) => {
    const lines = (Array.isArray(body[time]) ? body[time] : String(body[time] || '').split('\n'))
        .map((l) => String(l).trim()).filter(Boolean);
    if (lines.length < 1 || lines.length > 20) throw new HttpError(400, 'Cada lista de frases: de 1 a 20');
    for (const l of lines) {
        if (!l.includes('{species}')) throw new HttpError(400, `Falta {species} (el pokemon) en: «${l}»`);
        if (l.length > 240) throw new HttpError(400, `Frase demasiado larga: «${l.slice(0, 40)}...»`);
        placeholders(l, 'Frase', ['species']);
    }
    return [time, lines];
}));

/** Clave nueva a partir de un nombre (sin repetir). */
export const storyKey = (name, taken) => {
    const base = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'nuevo';
    let key = base;
    for (let i = 2; taken.has(key); i++) key = `${base}-${i}`;
    return key;
};
export const letterId = () => `panel-${randomUUID().slice(0, 8)}`;

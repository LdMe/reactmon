/**
 * Frases de los entrenadores (ver content/trainerLines.js).
 *
 * - Tipos de entrenador: los predefinidos más los del panel (settings.trainerTypes). Un tipo del panel con
 *   la misma clave que uno predefinido lo sustituye (se puede volver al predefinido borrándolo).
 * - El tipo de un entrenador sale de su nombre: el título más largo con el que empieza ("Domador de
 *   dragones Elio" antes que "Domador"). Si no encaja ninguno, el genérico.
 * - Al aparecer un entrenador se eligen sus tres frases (intro, win, lose) y se guardan en el combate.
 */
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import { TRAINER_TYPES, DEFAULT_TYPE, defaultNames } from '../content/trainerLines.js';
import { APPEARANCES } from '../content/appearances.js';

export const LINE_KINDS = ['intro', 'win', 'lose'];
const MAX_LINES = 50;
const MAX_LENGTH = 200;

/** Nombres de cada título del tipo: los guardados o, si no hay, los de por defecto. */
const withNames = (type) => ({
    ...type,
    names: Object.fromEntries((type.titles || []).map((title) => [title, type.names?.[title]?.length ? type.names[title] : defaultNames(title)])),
});

/** Todos los tipos: { [clave]: { name, titles, names: { [título]: [...] }, sprite, intro, win, lose, custom, modified } }. */
export const trainerTypes = () => {
    const custom = getSettings().trainerTypes || {};
    const all = {};
    for (const [key, type] of Object.entries(TRAINER_TYPES)) all[key] = withNames({ ...type, custom: false, modified: Boolean(custom[key]) });
    for (const [key, type] of Object.entries(custom)) {
        all[key] = withNames({ ...(all[key] || {}), ...type, custom: !TRAINER_TYPES[key], modified: Boolean(TRAINER_TYPES[key]) });
    }
    return all;
};

/** Nombres de un título (los de su tipo), o null si ningún tipo lo tiene. */
export const namesForTitle = (title, types = trainerTypes()) => {
    for (const type of Object.values(types)) if (type.names?.[title]) return type.names[title];
    return null;
};

/**
 * Nombre completo de un entrenador: su título y uno de sus nombres al azar. `names`: los de la zona
 * (varios separados por comas); si no hay, los de su título; si tampoco, solo el título.
 */
export const trainerFullName = (title, names = '', random = Math.random) => {
    const own = String(names || '').split(',').map((n) => n.trim()).filter(Boolean);
    const list = own.length ? own : namesForTitle(title) || defaultNames(title || 'Entrenador');
    const name = list.length ? list[Math.floor(random() * list.length)] : '';
    return [title, name].filter(Boolean).join(' ') || 'Entrenador';
};

/** Clave del tipo de un entrenador por su nombre, o null si ningún título encaja. */
export const typeKeyFor = (name, types = trainerTypes()) => {
    const text = String(name || '').trim();
    let best = null;
    for (const [key, type] of Object.entries(types)) {
        for (const title of type.titles || []) {
            if ((text === title || text.startsWith(`${title} `)) && (!best || title.length > best.length)) best = { key, length: title.length };
        }
    }
    return best?.key || null;
};

const fill = (text, user) => String(text || '').replaceAll('{jugador}', user?.username || 'entrenador');
const pick = (list, random) => (list?.length ? list[Math.floor(random() * list.length)] : '');

/** Las tres frases de un entrenador por su tipo: { intro, win, lose } (con `{jugador}` cambiado). */
export const pickLines = (name, { user = null, random = Math.random } = {}) => {
    const types = trainerTypes();
    const type = types[typeKeyFor(name, types) || DEFAULT_TYPE] || types[DEFAULT_TYPE];
    return Object.fromEntries(LINE_KINDS.map((kind) => [kind, fill(pick(type?.[kind], random), user)]));
};

/** Frases propias (líderes, rival, Equipo Ocaso): las que falten, del tipo del entrenador. */
export const withOwnLines = (own, name, options) => {
    const fallback = pickLines(name, options);
    return Object.fromEntries(LINE_KINDS.map((kind) => [kind, own?.[kind] ? fill(own[kind], options?.user) : fallback[kind]]));
};

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

const cleanList = (list, label) => {
    const lines = (Array.isArray(list) ? list : String(list || '').split('\n'))
        .map((l) => String(l || '').trim()).filter(Boolean);
    if (lines.length > MAX_LINES) throw new HttpError(400, `${label}: como mucho ${MAX_LINES} frases`);
    for (const l of lines) if (l.length > MAX_LENGTH) throw new HttpError(400, `${label}: cada frase, como mucho ${MAX_LENGTH} caracteres`);
    return lines;
};

/** Valida un tipo del panel. */
export const normalizeTrainerType = (body = {}) => {
    const name = String(body.name || '').trim();
    if (!name || name.length > 40) throw new HttpError(400, 'Nombre: entre 1 y 40 caracteres');
    const titles = [...new Set((Array.isArray(body.titles) ? body.titles : String(body.titles || '').split(','))
        .map((t) => String(t || '').trim()).filter(Boolean))];
    if (titles.length === 0) throw new HttpError(400, 'Pon al menos un título (el principio del nombre del entrenador, p. ej. "Pescador")');
    if (titles.length > 10 || titles.some((t) => t.length > 40)) throw new HttpError(400, 'Como mucho 10 títulos de 40 caracteres');
    const sprite = String(body.sprite || '');
    if (!APPEARANCES[sprite]) throw new HttpError(400, 'Ese aspecto no existe');
    // Nombres por título (los de títulos que ya no están se quitan; vacío = los de por defecto)
    const names = {};
    for (const title of titles) {
        const list = cleanList(body.names?.[title], `Nombres de ${title}`);
        if (list.some((n) => n.length > 30)) throw new HttpError(400, `Nombres de ${title}: como mucho 30 caracteres cada uno`);
        if (list.length) names[title] = list;
    }
    return {
        name, titles, sprite, names,
        intro: cleanList(body.intro, 'Frases al empezar'),
        win: cleanList(body.win, 'Frases si gana'),
        lose: cleanList(body.lose, 'Frases si pierde'),
    };
};

/** Clave nueva para un tipo del panel a partir de su nombre ("Bailarina" -> "bailarina"), sin repetir. */
export const trainerTypeKey = (name) => {
    const taken = trainerTypes();
    const slug = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'tipo';
    let key = slug;
    for (let i = 2; taken[key]; i++) key = `${slug}-${i}`;
    return key;
};

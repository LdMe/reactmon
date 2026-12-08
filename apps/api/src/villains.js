/**
 * Equipo Ocaso (contenido en content/villains.js): capítulos por zona con varios combates en orden.
 * user.villain = { progress: { [capítulo]: combates ganados } }.
 * Un capítulo empieza cuando el jugador está en su zona con las medallas necesarias; mientras no esté
 * terminado, el gimnasio de la zona está cerrado (blocksGym).
 */
import { VILLAIN_TEAM, VILLAIN_CHAPTERS } from '../content/villains.js';
import { regionOfZoneName, regionBadges, regionAct, actLevel } from './regions.js';

const progressOf = (user, chapter) => user.villain?.progress?.[chapter.id] || 0;
/** Medallas que cuentan para un capítulo: las de su región. */
const chapterBadges = (user, chapter) => regionBadges(user, regionOfZoneName(chapter.zone));
/** Acto de la región del capítulo (sus niveles se trasladan a esa franja, ver regionAct). */
export const chapterAct = (user, chapter) => regionAct(user, regionOfZoneName(chapter.zone));
/** Equipo de un paso del capítulo para este jugador: [[especie, nivel]]. */
export const stepTeam = (user, chapter, step) => step.team.map(([name, level]) => [name, actLevel(level, chapterAct(user, chapter))]);
export const chapterDone = (user, chapter) => progressOf(user, chapter) >= chapter.steps.length;

// --- Lo que dicen, según lo que ya has vivido (se puede empezar por cualquier región) --------------------

/** Capítulo en el que cae Umbra. */
const UMBRA_FALLS = 'gen1-picos';
const regionOf = (chapter) => regionOfZoneName(chapter.zone);

/** Qué sabe el Equipo Ocaso de ti en ese capítulo: { met, umbra }. */
export const villainMemory = (user, chapter) => ({
    // Ya les has vencido en otra región (al menos un combate)
    met: VILLAIN_CHAPTERS.some((c) => regionOf(c) !== regionOf(chapter) && progressOf(user, c) > 0),
    umbra: VILLAIN_CHAPTERS.some((c) => c.id === UMBRA_FALLS && chapterDone(user, c)),
});

/** Un texto del contenido: tal cual o { first, met, umbra } (umbra → met → first, la que toque y exista). */
export const villainText = (text, memory) => {
    if (text == null || typeof text === 'string') return text;
    if (memory.umbra && text.umbra) return text.umbra;
    if ((memory.met || memory.umbra) && text.met) return text.met;
    return text.first ?? text.met ?? text.umbra ?? '';
};

/** El capítulo con sus textos ya elegidos para este jugador. */
export const chapterFor = (user, chapter) => {
    if (!chapter) return null;
    const memory = villainMemory(user, chapter);
    const say = (text) => villainText(text, memory);
    return {
        ...chapter, story: say(chapter.story), taunt: say(chapter.taunt), outro: say(chapter.outro),
        steps: chapter.steps.map((s) => ({ ...s, before: say(s.before), after: say(s.after) })),
    };
};

/** Capítulo por su id (con `user`, con sus textos para ese jugador). */
export const chapterById = (id, user = null) => {
    const chapter = VILLAIN_CHAPTERS.find((c) => c.id === id) || null;
    return user ? chapterFor(user, chapter) : chapter;
};

/** Capítulo en marcha en la zona del jugador (o null si no hay o ya lo terminó). */
export const activeChapter = (user) => chapterFor(user, VILLAIN_CHAPTERS.find((c) =>
    c.zone === user.zone && chapterBadges(user, c) >= c.minBadges && !chapterDone(user, c)) || null);

/** Si Ocaso tiene cerrado el gimnasio de esta zona, el motivo; si no, null. */
export const gymBlockedReason = (user, zoneName = user.zone) => {
    const chapter = chapterFor(user, VILLAIN_CHAPTERS.find((c) => c.zone === zoneName && c.blocksGym && !chapterDone(user, c)));
    if (!chapter) return null;
    if (chapterBadges(user, chapter) < chapter.minBadges) return null;
    return `El gimnasio está cerrado: ${chapter.story}`;
};

/** Combate siguiente del capítulo: { chapter, index, step } o null. */
export const nextStep = (user) => {
    const chapter = activeChapter(user);
    if (!chapter) return null;
    const index = progressOf(user, chapter);
    return { chapter, index, step: chapter.steps[index] };
};

/** Apunta un combate ganado. Devuelve si con él se termina el capítulo. No guarda. */
export const advanceChapter = (user, chapter) => {
    const progress = { ...(user.villain?.progress || {}), [chapter.id]: progressOf(user, chapter) + 1 };
    user.villain = { ...(user.villain || {}), progress };
    user.markModified?.('villain');
    return chapterDone(user, chapter);
};

/** Lo que ve el cliente en el mapa: el capítulo en marcha en su zona. */
export const villainView = (user) => {
    const next = nextStep(user);
    const done = VILLAIN_CHAPTERS.filter((c) => chapterDone(user, c)).length;
    return {
        team: VILLAIN_TEAM.name,
        chapters: { done, total: VILLAIN_CHAPTERS.length },
        active: next ? {
            id: next.chapter.id,
            title: next.chapter.title,
            story: next.chapter.story,
            blocksGym: next.chapter.blocksGym,
            step: next.index + 1,
            steps: next.chapter.steps.length,
            trainer: next.step.trainer,
            size: next.step.team.length,
            level: Math.max(...stepTeam(user, next.chapter, next.step).map(([, level]) => level)),
        } : null,
    };
};

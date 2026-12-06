/**
 * Equipo Ocaso (contenido en content/villains.js): capítulos por zona con varios combates en orden.
 * user.villain = { progress: { [capítulo]: combates ganados } }.
 * Un capítulo empieza cuando el jugador está en su zona con las medallas necesarias; mientras no esté
 * terminado, el gimnasio de la zona está cerrado (blocksGym).
 */
import { VILLAIN_TEAM, VILLAIN_CHAPTERS } from '../content/villains.js';
import { regionOfZoneName, regionBadges, regionBoost } from './regions.js';

const progressOf = (user, chapter) => user.villain?.progress?.[chapter.id] || 0;
/** Medallas que cuentan para un capítulo: las de su región. */
const chapterBadges = (user, chapter) => regionBadges(user, regionOfZoneName(chapter.zone));
/** Niveles que suben sus combates en una región que no es la de inicio (ver regionBoost). */
export const chapterBoost = (user, chapter) => regionBoost(user, regionOfZoneName(chapter.zone));
export const chapterDone = (user, chapter) => progressOf(user, chapter) >= chapter.steps.length;
export const chapterById = (id) => VILLAIN_CHAPTERS.find((c) => c.id === id) || null;

/** Capítulo en marcha en la zona del jugador (o null si no hay o ya lo terminó). */
export const activeChapter = (user) => VILLAIN_CHAPTERS.find((c) =>
    c.zone === user.zone && chapterBadges(user, c) >= c.minBadges && !chapterDone(user, c)) || null;

/** Si Ocaso tiene cerrado el gimnasio de esta zona, el motivo; si no, null. */
export const gymBlockedReason = (user, zoneName = user.zone) => {
    const chapter = VILLAIN_CHAPTERS.find((c) => c.zone === zoneName && c.blocksGym && !chapterDone(user, c));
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
            level: Math.min(100, Math.max(...next.step.team.map(([, level]) => level)) + chapterBoost(user, next.chapter)),
        } : null,
    };
};

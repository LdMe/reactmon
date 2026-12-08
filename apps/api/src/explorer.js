/**
 * El diario del explorador desaparecido (contenido en content/explorer.js).
 *   user.explorer = { pages: [{ id, date, seen }], stage }
 *
 * - Páginas: las de cartas, secretos y encargos se apuntan solas en cuanto se cumple lo suyo (syncPages,
 *   también con lo que ya se hubiera hecho antes); las de explorar salen como evento al explorar su zona.
 * - Final: con todas las páginas se puede zarpar a la Isla Meridiana desde el Diario. `stage` es el paso
 *   del final en el que vas (FINALE.steps); al pasar el último, el final está hecho.
 */
import HttpError from './utils/httpError.js';
import { PAGES, PAGE_COUNT, FINALE, EXPLORER } from '../content/explorer.js';
import { chapterById, chapterDone } from './villains.js';
import { championRegions, actLevel, actRewards, ACT_BANDS, REGIONS } from './regions.js';
import { giveRewards, giverOf } from './errands.js';

export { EXPLORER, FINALE };

const stateOf = (user) => ({ pages: [], stage: 0, ...(user.explorer || {}) });
const save = (user, state) => {
    user.explorer = state;
    user.markModified?.('explorer');
};
export const pageById = (id) => PAGES.find((p) => p.id === id) || null;
const hasPage = (user, id) => stateOf(user).pages.some((p) => p.id === id);
export const pagesFound = (user) => stateOf(user).pages.filter((p) => pageById(p.id)).length;
export const diaryComplete = (user) => pagesFound(user) >= PAGE_COUNT;

/** Si ya se cumple lo que da una página (las de explorar no: se encuentran explorando). */
const earned = (user, page) => {
    const { kind, id } = page.source;
    if (kind === 'mail') return (user.mail || []).some((m) => m.id === id && m.read);
    if (kind === 'secret') return (user.secrets || []).includes(id);
    if (kind === 'errand') return Boolean(user.errands?.[id]?.done);
    return false;
};

const addPages = (user, pages, now = new Date()) => {
    if (pages.length === 0) return [];
    const state = stateOf(user);
    save(user, { ...state, pages: [...state.pages, ...pages.map((p, i) => ({ id: p.id, date: new Date(now.getTime() + i), seen: false }))] });
    return pages;
};

/** Apunta las páginas que ya tocan y no tenía. Devuelve las nuevas (no guarda). */
export const syncPages = (user, now = new Date()) =>
    addPages(user, PAGES.filter((p) => p.source.kind !== 'explore' && !hasPage(user, p.id) && earned(user, p)), now);

/** Página que se puede encontrar explorando esta zona ahora (o null). */
export const pageHere = (user) => PAGES.find((p) => p.source.kind === 'explore' && p.source.zone === user.zone && !hasPage(user, p.id)
    && (!p.source.after?.chapter || chapterDone(user, chapterById(p.source.after.chapter)))) || null;

/** Encontrar una página explorando. No guarda. */
export const findPage = (user, page, now = new Date()) => addPages(user, [page], now)[0];

/** Lo que se ve de una página nueva (para avisar al encontrarla). */
export const pageNotice = (page) => ({ id: page.id, title: page.title, region: page.region ? REGIONS[page.region]?.name : null });

/** Marca como vistas todas las páginas (al abrir la pestaña Historia). No guarda. */
export const markPagesSeen = (user) => {
    const state = stateOf(user);
    if (!state.pages.some((p) => !p.seen)) return false;
    save(user, { ...state, pages: state.pages.map((p) => ({ ...p, seen: true })) });
    return true;
};

// ---------------------------------------------------------------------------
// Final
// ---------------------------------------------------------------------------

/** Acto del final: según las Ligas ganadas (como una región nueva). */
const finaleAct = (user) => Math.min(ACT_BANDS.length - 1, championRegions(user).length);
/** Nivel escrito → nivel del final para este jugador. */
export const finaleLevel = (user, level) => actLevel(level, finaleAct(user));
export const finaleDone = (user) => stateOf(user).stage >= FINALE.steps.length;

/** Paso del final que toca ahora (o null si no se ha abierto o ya está hecho). */
export const finaleStep = (user) => (diaryComplete(user) && !finaleDone(user) ? FINALE.steps[stateOf(user).stage] : null);

/** El combate que toca en el final: { step, team: [[especie, nivel]] }. Error si no toca un combate. */
export const finaleBattle = (user) => {
    const step = finaleStep(user);
    if (step?.kind !== 'battle') throw new HttpError(409, 'Ahora no te espera nadie en la Isla Meridiana');
    return { step, team: step.team.map(([name, level]) => [name, finaleLevel(user, level)]) };
};

/** La leyenda del final si es lo que toca (o null). */
export const finaleLegend = (user) => {
    const step = finaleStep(user);
    return step?.kind === 'legend' ? step : null;
};

/** Pasa al siguiente paso del final (solo si `id` es el que tocaba). Devuelve los eventos. No guarda. */
export const advanceFinale = (user, id) => {
    const step = finaleStep(user);
    if (!step || step.id !== id) return [];
    const state = stateOf(user);
    save(user, { ...state, stage: state.stage + 1 });
    const events = [];
    if (step.outro) events.push({ type: 'story', title: step.title, text: step.outro });
    if (finaleDone(user)) {
        const rewards = giveRewards(user, actRewards(FINALE.rewards, finaleAct(user)), 'story');
        events.push({ type: 'story', title: 'La última página', text: FINALE.epilogue });
        events.push({ type: 'money', amount: rewards.money, total: user.money });
        for (const { item, name, quantity } of rewards.items) events.push({ type: 'reward-item', item, name, quantity });
    }
    return events;
};

/** La pista de una página; las de encargos dicen quién te los pide en esta partida. */
const clueText = (user, page) => {
    if (page.source.kind !== 'errand') return page.clue;
    const giver = giverOf(user, page.region);
    const home = user.errandPlan?.[page.region]?.zones?.home || '';
    return page.clue.replaceAll('{giver}', giver?.name || 'alguien').replaceAll('{home}', home);
};

/** Para el Diario: las páginas (las que tienes, con su texto; las demás, con su pista si ya la sabes) y el final. */
export const diaryView = (user) => {
    const state = stateOf(user);
    const found = new Map(state.pages.map((p) => [p.id, p]));
    // Las pistas se saben desde que llega la primera página (o en cuanto tengas alguna)
    const clues = found.size > 0 || (user.mail || []).some((m) => m.id === 'explorer-page');
    const pages = [...PAGES].sort((a, b) => a.order - b.order).map((p) => {
        const have = found.get(p.id);
        const base = { id: p.id, order: p.order, region: p.region, regionName: p.region ? REGIONS[p.region]?.name : null };
        if (have) return { ...base, found: true, title: p.title, text: p.text, date: have.date, seen: Boolean(have.seen) };
        return { ...base, found: false, clue: clues ? clueText(user, p) : null };
    });
    const complete = diaryComplete(user);
    const step = finaleStep(user);
    return {
        explorer: complete ? EXPLORER.name : 'A.',
        pages,
        found: found.size,
        total: PAGE_COUNT,
        unseen: state.pages.filter((p) => !p.seen).length,
        finale: complete ? {
            place: FINALE.place,
            intro: FINALE.intro,
            done: finaleDone(user),
            stage: Math.min(state.stage, FINALE.steps.length),
            steps: FINALE.steps.length,
            epilogue: finaleDone(user) ? FINALE.epilogue : null,
            // Lo que toca ahora: un combate o la leyenda
            current: step ? {
                id: step.id, kind: step.kind, title: step.title, text: step.text,
                trainer: step.trainer || null,
                level: Math.max(...(step.kind === 'battle' ? step.team.map(([, l]) => finaleLevel(user, l)) : [finaleLevel(user, step.level)])),
            } : null,
        } : null,
    };
};

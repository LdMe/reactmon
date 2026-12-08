import { describe, test, expect } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import { PAGES, FINALE, EXPLORER } from '../content/explorer.js';
import { MAIL } from '../content/mail.js';
import { SECRETS } from '../content/secrets.js';
import { errandsOf, generateErrandPlan } from '../src/errands.js';
import { VILLAIN_CHAPTERS } from '../content/villains.js';
import { CONTENT_ZONE_REGIONS } from '../content/index.js';
import { APPEARANCES } from '../content/appearances.js';
import { REGIONS } from '../content/regions.js';
import { allItems } from '../src/items.js';
import { syncPages, pageHere, findPage, diaryView, diaryComplete, markPagesSeen, finaleStep, finaleBattle, advanceFinale, finaleLevel } from '../src/explorer.js';
import { exploreStep } from '../src/explore.js';
import { dueLetters } from '../src/journal.js';
import { trainerSprite } from '../src/style.js';

/** El diario del explorador desaparecido: páginas repartidas por las tres regiones y el final. */

const player = (rest = {}) => ({ username: 'ash', zone: 'Llanuras Doradas', badges: [], champions: [], errands: {}, secrets: [], mail: [], villain: null,
    items: new Map(), money: 0, explorer: { pages: [], stage: 0 }, ...rest });
const ids = (pages) => pages.map((p) => p.id);
const allFound = () => ({ pages: PAGES.map((p) => ({ id: p.id, date: new Date(), seen: true })), stage: 0 });

describe('contenido', () => {
    test('cada página sale de algo que existe, y hay de las tres regiones', () => {
        expect(new Set(ids(PAGES)).size).toBe(PAGES.length);
        for (const page of PAGES) {
            const { kind, id, zone, after } = page.source;
            expect(page.text).toMatch(/\S/);
            expect(page.clue).toMatch(/\S/);
            if (page.region) expect(REGIONS[page.region]).toBeDefined();
            if (kind === 'mail') expect(MAIL.some((m) => m.id === id)).toBe(true);
            if (kind === 'secret') expect(SECRETS.find((s) => s.id === id)).toBeDefined();
            if (kind === 'explore') {
                expect(CONTENT_ZONE_REGIONS[zone]).toBe(page.region);
                expect(VILLAIN_CHAPTERS.find((c) => c.id === after.chapter)).toBeDefined();
            }
            // La página es de la región de lo que la da
            if (kind === 'secret') expect(CONTENT_ZONE_REGIONS[SECRETS.find((s) => s.id === id).zone]).toBe(page.region);
            // Las de encargos: el último capítulo de la historia de su región (sea cual sea la que te toque)
            if (kind === 'errand') {
                const errand = errandsOf({ errandPlan: generateErrandPlan() }).find((e) => e.id === id);
                expect(errand).toMatchObject({ region: page.region, after: expect.any(String) });
                expect(errandsOf({ errandPlan: generateErrandPlan() }).some((e) => e.after === id)).toBe(false);
            }
        }
        for (const region of Object.keys(REGIONS)) expect(PAGES.filter((p) => p.region === region).length).toBe(3);
    });

    test('el final: sprites, objetos y especies de las tres primeras generaciones', () => {
        expect(APPEARANCES[EXPLORER.sprite]).toBeDefined();
        expect(trainerSprite(FINALE.steps.find((s) => s.id === 'ariadna').trainer)).toBe(EXPLORER.sprite);
        const items = allItems();
        for (const { item } of FINALE.rewards.items) expect(items[item]).toBeDefined();
        expect(FINALE.steps.at(-1)).toMatchObject({ kind: 'legend', speciesId: 386 });
        for (const step of FINALE.steps.filter((s) => s.kind === 'battle')) {
            expect(step.team.length).toBe(6);
            expect(step.before).toMatch(/\S/);
            expect(step.after).toMatch(/\S/);
        }
    });
});

describe('páginas', () => {
    test('las de cartas, secretos y encargos se apuntan solas, también si ya estaban hechos de antes', () => {
        const user = player({ secrets: ['auria-pasadizo', 'auria-cala'], errands: { 'auria-3': { step: 1, done: new Date() }, 'brumaria-3': { step: 0, done: null } } });
        expect(ids(syncPages(user))).toEqual(['auria-grabados', 'auria-cabana']);
        // Ya apuntadas: no se repiten
        expect(syncPages(user)).toEqual([]);
        // La carta sin remitente: cuando se abre
        user.mail = [{ id: 'explorer-page', read: false }];
        expect(syncPages(user)).toEqual([]);
        user.mail = [{ id: 'explorer-page', read: true }];
        expect(ids(syncPages(user))).toEqual(['prologo']);
        expect(user.explorer.pages.every((p) => p.seen === false)).toBe(true);
    });

    test('las de explorar esperan en su zona tras echar a Ocaso de allí', () => {
        const user = player({ zone: 'Santuario Arcano' });
        expect(pageHere(user)).toBeNull();
        user.villain = { progress: { 'gen1-santuario': 3 } };
        expect(pageHere(user).id).toBe('auria-aprendiz');
        findPage(user, pageHere(user));
        expect(pageHere(user)).toBeNull();
    });

    test('explorar allí la encuentra (es lo más probable)', async () => {
        const user = player({ zone: 'Templo de las Campanas', villain: { progress: { 'gen2-templo': 99 } }, explore: { date: new Date().toISOString().slice(0, 10), finds: 999 } });
        const team = [{ _id: 'p', name: 'pikachu', hp: 10, maxHp: 10, types: [] }];
        const result = await exploreStep(user, team, () => 0);
        expect(result.event).toMatchObject({ type: 'explorer-page', page: { id: 'brumaria-campanas', region: 'Brumaria' } });
        expect(ids(user.explorer.pages)).toEqual(['brumaria-campanas']);
    });

    test('en el Diario: las que tienes con su texto; las demás, solo la pista (cuando ya sabes del diario)', () => {
        const user = player({ secrets: ['brumaria-cascada'] });
        syncPages(user);
        const view = diaryView(user);
        expect(view).toMatchObject({ explorer: 'A.', found: 1, total: PAGES.length, unseen: 1, finale: null });
        const found = view.pages.find((p) => p.id === 'brumaria-ofrenda');
        expect(found).toMatchObject({ found: true, regionName: 'Brumaria', title: 'La ofrenda', seen: false });
        const missing = view.pages.find((p) => p.id === 'coralia-mapa');
        expect(missing.text).toBeUndefined();
        // La pista dice quién te pide los encargos allí en esta partida
        const giver = errandsOf(user).find((e) => e.id === 'coralia-3').giver.name;
        expect(missing.clue).toContain(giver);
        expect(missing.clue).not.toMatch(/\{/);
        // Sin ninguna página ni la carta, no se sabe nada
        expect(diaryView(player()).pages.every((p) => p.clue === null)).toBe(true);

        expect(markPagesSeen(user)).toBe(true);
        expect(diaryView(user).unseen).toBe(0);
        expect(markPagesSeen(user)).toBe(false);
    });
});

describe('el final', () => {
    test('se abre con todas las páginas; los pasos van en orden y el nivel sigue al acto', () => {
        const user = player({ champions: ['auria'] });
        expect(finaleStep(user)).toBeNull();
        expect(() => finaleBattle(user)).toThrow(/Isla Meridiana/);
        user.explorer = allFound();
        expect(diaryComplete(user)).toBe(true);
        expect(diaryView(user)).toMatchObject({ explorer: EXPLORER.name, finale: { stage: 0, current: { id: 'umbra' } } });
        // Con una Liga, acto II (50-75); con tres, acto III (75-100). Lo escrito como la Liga (60), como su Liga
        expect(finaleLevel(user, 60)).toBe(71);
        expect(finaleLevel({ champions: ['auria', 'brumaria', 'coralia'] }, 60)).toBe(96);
        expect(finaleLevel({ champions: ['auria', 'brumaria', 'coralia'] }, 70)).toBe(100);

        // Solo avanza el paso que toca
        expect(advanceFinale(user, 'ariadna')).toEqual([]);
        expect(advanceFinale(user, 'umbra')).toContainEqual(expect.objectContaining({ type: 'story', title: 'La playa' }));
        expect(finaleStep(user).id).toBe('ariadna');
        advanceFinale(user, 'ariadna');
        expect(() => finaleBattle(user)).toThrow();
        const end = advanceFinale(user, 'deoxys');
        expect(end).toContainEqual(expect.objectContaining({ type: 'story', title: 'La última página' }));
        // Premios del acto II: el doble de dinero
        expect(end).toContainEqual(expect.objectContaining({ type: 'money', amount: FINALE.rewards.money * 2 }));
        expect(user.money).toBe(FINALE.rewards.money * 2);
        expect(finaleStep(user)).toBeNull();
        expect(diaryView(user).finale).toMatchObject({ done: true, current: null });
    });

    test('cartas: el pescador Marlo al completar el diario y Ariadna al terminar', () => {
        const user = player({ explorer: allFound() });
        expect(ids(dueLetters(user))).toContain('explorer-boat');
        expect(ids(dueLetters(user))).not.toContain('explorer-thanks');
        user.explorer.stage = FINALE.steps.length;
        expect(ids(dueLetters(user))).toContain('explorer-thanks');
    });
});

describe('rutas', () => {
    test('resolver un secreto y abrir la carta dan su página; la pestaña Historia las marca como vistas', async () => {
        const { user, cookie } = await userWithSession();
        const charmander = await createPokemon({ owner: user, name: 'charmander', id: 4 });
        await Pokemon.updateOne({ _id: charmander._id }, { types: [{ name: 'fire' }] });
        await User.updateOne({ _id: user._id }, { $set: { zone: 'Gruta Cristalina', champions: ['auria'], championships: 1 } });
        const solved = await api().post('/api/game/secrets/auria-pasadizo').set('Cookie', cookie);
        expect(solved.body.result.pages).toEqual([{ id: 'auria-grabados', title: 'Lo que recuerda la piedra', region: 'Auria' }]);

        const journal = (await api().get('/api/game/journal').set('Cookie', cookie)).body;
        expect(journal.newPages).toBe(1);
        expect(journal.mail.map((m) => m.id)).toContain('explorer-page');
        const opened = await api().post('/api/game/journal/mail/explorer-page/open').set('Cookie', cookie);
        expect(opened.body.pages.map((p) => p.id)).toEqual(['prologo']);
        expect(opened.body.story.found).toBe(2);

        const seen = await api().post('/api/game/journal/pages/seen').set('Cookie', cookie);
        expect(seen.body.newPages).toBe(0);
    });
});

import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createUser, login } from './helpers/factories.js';
import User from '../src/models/user.js';
import { resetSettingsCache } from '../src/settings.js';
import { ARCS } from '../content/errands.js';
import { generateErrandPlan, errandsOf, errandsHere, acceptErrand, advanceErrand, errandsView } from '../src/errands.js';
import { dueLetters, makeRumor } from '../src/journal.js';
import { activeArcKeys } from '../src/story.js';

/** La historia editable desde el panel (ver src/story.js y routes/adminStory.js). */

let adminCookie;

beforeEach(async () => {
    await createUser({ username: 'oak', role: 'admin' });
    adminCookie = await login('oak');
});
afterEach(() => resetSettingsCache());

const admin = {
    get: (url) => api().get('/api/admin/story' + url).set('Cookie', adminCookie),
    post: (url, body) => api().post('/api/admin/story' + url).set('Cookie', adminCookie).send(body),
    put: (url, body) => api().put('/api/admin/story' + url).set('Cookie', adminCookie).send(body),
    del: (url) => api().delete('/api/admin/story' + url).set('Cookie', adminCookie),
};

/** Una historia válida (copiando los textos de «La mascota»). */
const arcBody = (name = 'La regata') => ({ name, chapters: ARCS.mascota.map((c) => ({ ...c })) });

describe('personajes y secundarios', () => {
    test('crear, cambiar, quitar de las partidas nuevas y deshacer', async () => {
        const created = await admin.post('/characters', { name: 'Sara', sprite: 'lass', f: true });
        expect(created.status).toBe(201);
        expect(created.body.key).toBe('sara');
        expect(created.body.characters.find((c) => c.key === 'sara')).toMatchObject({ custom: true, name: 'Sara' });

        // Un predefinido cambiado y luego devuelto a lo de siempre
        const changed = await admin.put('/characters/tino', { name: 'Tinito', sprite: 'pokekid' });
        expect(changed.body.characters.find((c) => c.key === 'tino')).toMatchObject({ name: 'Tinito', modified: true });
        const undone = await admin.del('/characters/tino');
        expect(undone.body.characters.find((c) => c.key === 'tino')).toMatchObject({ name: 'Tino' });

        // Errores: aspecto que no existe, nombre vacío
        expect((await admin.post('/characters', { name: 'X', sprite: 'nadie' })).status).toBe(400);
        expect((await admin.post('/characters', { name: ' ', sprite: 'lass' })).status).toBe(400);
    });

    test('lo quitado no sale en partidas nuevas, pero sigue en las que ya lo tienen', async () => {
        const plan = generateErrandPlan(() => 0);
        const giver = plan.auria.giver;
        const res = await admin.put(`/characters/${giver}`, { name: 'Quitado', sprite: 'lass', removed: true });
        expect(res.status).toBe(200);
        for (let i = 0; i < 30; i++) {
            const fresh = generateErrandPlan();
            expect(Object.values(fresh).map((p) => p.giver)).not.toContain(giver);
        }
        // En la partida de antes sigue (con su nombre nuevo)
        expect(errandsOf({ errandPlan: plan }).find((e) => e.id === 'auria-1').giver.name).toBe('Quitado');
    });

    test('lo nuevo que ya usa alguna partida no se borra', async () => {
        await admin.post('/npcs', { name: 'el farero Iván', sprite: 'sailor' });
        const plan = generateErrandPlan();
        plan.auria.n1 = 'el-farero-ivan';
        await User.create({ username: 'ash', password: 'x', errandPlan: plan });
        const view = await admin.get('');
        expect(view.body.npcs.find((n) => n.key === 'el-farero-ivan').used).toBeGreaterThanOrEqual(1);
        expect((await admin.del('/npcs/el-farero-ivan')).status).toBe(409);
    });

    test('tiene que quedar al menos uno de cada', async () => {
        for (const key of Object.keys(ARCS).slice(1)) {
            expect((await admin.put(`/arcs/${key}`, { ...arcBody(key), disabled: true })).status).toBe(200);
        }
        expect(activeArcKeys()).toEqual([Object.keys(ARCS)[0]]);
        const last = Object.keys(ARCS)[0];
        expect((await admin.put(`/arcs/${last}`, { ...arcBody(last), disabled: true })).status).toBe(409);
        expect(activeArcKeys()).toEqual([last]);
        // Con una sola historia activa, se repite en las tres regiones
        expect(Object.values(generateErrandPlan()).map((p) => p.arc)).toEqual([last, last, last]);
    });
});

describe('historias', () => {
    test('una historia nueva sale en las partidas y se juega con sus textos', async () => {
        const body = arcBody();
        body.chapters[0] = { ...body.chapters[0], title: 'Salida de la regata', offer: 'La regata sale de {at}. ¿Me ayudas, {player}?' };
        const res = await admin.post('/arcs', body);
        expect(res.status).toBe(201);
        expect(res.body.key).toBe('la-regata');
        // Solo la nueva activa, para que le toque seguro
        for (const key of Object.keys(ARCS)) await admin.put(`/arcs/${key}`, { ...arcBody(key), disabled: true });
        const plan = generateErrandPlan();
        expect(plan.auria.arc).toBe('la-regata');
        const user = { username: 'ash', zone: plan.auria.zones.home, badges: [], champions: [], errands: {}, items: new Map(), money: 0, errandPlan: plan };
        const offer = errandsHere(user, []).offers.find((o) => o.id === 'auria-1');
        expect(offer.title).toBe('Salida de la regata');
        expect(offer.lines[0].text).toBe(`La regata sale de ${plan.auria.zones.home}. ¿Me ayudas, ash?`);
    });

    test('validación: tres capítulos, huecos que existen y pasos con zona, quién habla y tipo válidos', async () => {
        const two = { name: 'Corta', chapters: ARCS.mascota.slice(0, 2) };
        expect((await admin.post('/arcs', two)).body.error).toMatch(/3 capítulos/);
        const wrong = arcBody();
        wrong.chapters[1] = { ...wrong.chapters[1], offer: 'Hola {jugador}' };
        expect((await admin.post('/arcs', wrong)).body.error).toMatch(/\{jugador\} no existe/);
        const badStep = arcBody();
        badStep.chapters[0] = { ...badStep.chapters[0], steps: [{ zone: 'z', hint: 'x', text: 'y' }] };
        expect((await admin.post('/arcs', badStep)).body.error).toMatch(/zona/);
        const noSteps = arcBody();
        noSteps.chapters[2] = { ...noSteps.chapters[2], steps: [] };
        expect((await admin.post('/arcs', noSteps)).body.error).toMatch(/de 1 a 4 pasos/);
    });

    test('si se le quitan pasos a un capítulo, quien iba más adelante sigue con el último', async () => {
        const plan = generateErrandPlan();
        plan.auria.arc = 'mascota';
        const user = { username: 'ash', zone: plan.auria.zones.home, badges: [], champions: [], errands: {}, items: new Map(), money: 0, errandPlan: plan };
        acceptErrand(user, 'auria-1');
        user.errands['auria-1'].step = 1;
        // El capítulo 1 se queda con un solo paso (en la zona de quien lo pide)
        const body = arcBody('La mascota');
        body.chapters[0] = { ...body.chapters[0], steps: [body.chapters[0].steps[1]] };
        await admin.put('/arcs/mascota', body);
        expect(errandsView(user).active[0]).toMatchObject({ id: 'auria-1', step: 1, steps: 1 });
        expect(advanceErrand(user, 'auria-1', []).done).toBe(true);
    });
});

describe('cartas', () => {
    const user = (rest = {}) => ({ username: 'ash', badges: [], champions: [], mail: [], ...rest });

    test('el texto de una predefinida se cambia; las que se escriben solas, no', async () => {
        const view = await admin.get('');
        expect(view.body.mail.find((m) => m.id === 'first-badge')).toMatchObject({ editable: true, from: { name: 'Mamá' } });
        expect(view.body.mail.find((m) => m.id === 'welcome')).toMatchObject({ editable: false, perRegion: true });
        const res = await admin.put('/mail/first-badge', {
            subject: '¡Medalla!', body: 'Bien hecho, {player}.', from: { name: 'Papá', sprite: 'gentleman' }, items: [{ item: 'potion', quantity: 2 }],
        });
        expect(res.status).toBe(200);
        expect(dueLetters(user({ badges: [{}] })).find((l) => l.id === 'first-badge'))
            .toMatchObject({ from: 'Papá', subject: '¡Medalla!', body: 'Bien hecho, ash.', items: [{ item: 'potion', quantity: 2 }] });
        expect((await admin.put('/mail/welcome', { subject: 'x', body: 'y', from: { name: 'z' } })).status).toBe(409);
        await admin.del('/mail/first-badge');
        expect(dueLetters(user({ badges: [{}] })).find((l) => l.id === 'first-badge').subject).toBe('¡Tu primera medalla!');
    });

    test('cartas nuevas del panel: a todos, con medallas o Ligas, y desde una fecha', async () => {
        const all = await admin.post('/letters', { from: { name: 'El equipo' }, subject: 'Novedades', body: 'Hola, {player}.', when: { kind: 'all' } });
        expect(all.status).toBe(201);
        await admin.post('/letters', { from: { name: 'Liga' }, subject: 'Campeones', body: '¡Enhorabuena!', when: { kind: 'champions', count: 1 }, items: [{ item: 'ultra-ball', quantity: 5 }] });
        const later = new Date(Date.now() + 86400000).toISOString();
        await admin.post('/letters', { from: { name: 'Futuro' }, subject: 'Mañana', body: '...', since: later });
        const subjects = (u) => dueLetters(u).filter((l) => l.id.startsWith('panel-')).map((l) => l.subject);
        expect(subjects(user())).toEqual(['Novedades']);
        expect(dueLetters(user()).find((l) => l.subject === 'Novedades').body).toBe('Hola, ash.');
        expect(subjects(user({ champions: ['auria'] }))).toEqual(['Novedades', 'Campeones']);
        expect((await admin.post('/letters', { from: { name: 'X' }, subject: 'a', body: 'b', when: { kind: 'badges', count: 0 } })).status).toBe(400);
        expect((await admin.post('/letters', { from: { name: 'X' }, subject: 'a', body: 'b', items: [{ item: 'nada', quantity: 1 }] })).status).toBe(400);
        // Borrar
        expect((await admin.del(`/letters/${all.body.key}`)).status).toBe(200);
        expect(subjects(user())).toEqual([]);
    });

    test('llegan al Diario por la ruta de siempre', async () => {
        await admin.post('/letters', { from: { name: 'El equipo' }, subject: 'Novedades', body: 'Hola.' });
        await createUser({ username: 'ash', startRegion: 'auria', region: 'auria' });
        const cookie = await login('ash');
        const journal = await api().get('/api/game/journal').set('Cookie', cookie);
        expect(journal.body.mail.map((m) => m.subject)).toContain('Novedades');
    });
});

describe('rumores', () => {
    test('las frases se cambian (con {species}) y se pueden deshacer', async () => {
        expect((await admin.put('/rumors', { day: ['Sin pokemon'], night: ['x {species}'], any: ['y {species}'] })).status).toBe(400);
        const res = await admin.put('/rumors', { day: 'De día vi un {species}.', night: 'De noche vi un {species}.', any: 'Vi un {species}.\nOtro {species} más.' });
        expect(res.status).toBe(200);
        expect(res.body.rumors).toMatchObject({ modified: true, any: ['Vi un {species}.', 'Otro {species} más.'] });
        const user = { zone: 'Bosque', rumors: [], seenPokemons: [] };
        const table = [{ id: 10, name: 'caterpie', rarity: 'rare', timeProfile: null }];
        const rumor = await makeRumor(user, { name: 'Ana' }, () => 0, { table });
        expect(rumor.text).toMatch(/Caterpie/);
        expect(['Vi un Caterpie.', 'De día vi un Caterpie.', 'De noche vi un Caterpie.']).toContain(rumor.text);
        expect((await admin.del('/rumors')).body.rumors.modified).toBe(false);
    });
});

import { describe, test, expect } from '@jest/globals';
import { api, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Zone, { zoneLockReason } from '../src/models/templates/zone.js';
import Gym from '../src/models/gym.js';
import { regionOfZone, regionBadges, championRegions, availableRegions, regionAct, actLevel, actRange, actRewards, gymLevels } from '../src/regions.js';
import { rivalTeam, encounterLevel } from '../src/rival.js';
import { stepTeam, chapterFor } from '../src/villains.js';
import { leagueOf, leagueRequirement, gymTeamLevels, zoneStoryLevel, zoneLevelRange, teamMargin } from '../src/battle/service.js';
import { REGION_CONTENT } from '../content/index.js';
import { REGIONS } from '../content/regions.js';
import { allItems } from '../src/items.js';
import { namesForTitle } from '../src/trainerLines.js';
import { LEADER_SPRITES, APPEARANCES } from '../content/appearances.js';
import { RIVAL_ENCOUNTERS } from '../content/rivals.js';
import { VILLAIN_CHAPTERS } from '../content/villains.js';
import { LEGENDARIES } from '../content/legendaries.js';

describe('regiones', () => {
    test('las zonas de antes de las regiones son de la región de su generación', () => {
        expect(regionOfZone({ name: 'X' })).toBe('auria');
        expect(regionOfZone({ generations: [2] })).toBe('brumaria');
        expect(regionOfZone({ generations: [1], region: 'coralia' })).toBe('coralia');
    });

    test('medallas y Liga por región; las de antes cuentan como de Auria', () => {
        const user = { badges: [{ name: 'a' }, { name: 'b', region: 'auria' }, { name: 'c', region: 'brumaria' }], championships: 1, champions: [] };
        expect(regionBadges(user, 'auria')).toBe(2);
        expect(regionBadges(user, 'brumaria')).toBe(1);
        // Ganó la Liga antes de las regiones: campeón de Auria, y puede ir a todas
        expect(championRegions(user)).toEqual(['auria']);
        expect(availableRegions(user)).toEqual(Object.keys(REGIONS));
        expect(availableRegions({ startRegion: 'coralia', champions: [] })).toEqual(['coralia']);
        // Con viajes apuntados: las visitadas
        expect(availableRegions({ ...user, travel: { visited: ['auria', 'coralia'] } })).toEqual(['auria', 'coralia']);
    });

    test('cada región es un acto según las Ligas ganadas antes, empieces donde empieces', () => {
        const nuevo = { startRegion: 'coralia', champions: [] };
        expect(regionAct(nuevo, 'coralia')).toBe(0);
        // Campeón de Coralia: las demás son su acto II
        const uno = { startRegion: 'coralia', champions: ['coralia'] };
        expect(regionAct(uno, 'coralia')).toBe(0);
        expect(regionAct(uno, 'auria')).toBe(1);
        expect(regionAct(uno, 'brumaria')).toBe(1);
        // Gana después Auria: Auria queda en el acto II y Brumaria pasa al III
        const dos = { startRegion: 'coralia', champions: ['coralia', 'auria'] };
        expect(regionAct(dos, 'auria')).toBe(1);
        expect(regionAct(dos, 'brumaria')).toBe(2);
        expect(regionAct({ champions: ['coralia', 'auria', 'brumaria'] }, 'brumaria')).toBe(2);
        // Cuentas de antes de las regiones con la Liga ganada: Auria es su acto I
        expect(regionAct({ championships: 1, champions: [] }, 'brumaria')).toBe(1);
    });

    test('la curva: de 15 a 50, y hasta 75 y 100, con mesetas en el 4.º y 7.º gimnasio', () => {
        // Gimnasios escritos (nivel → nivel + levelBonus) y la Liga: nivel del combate → nivel máximo que dan
        const gyms = [[10, 5], [15, 5], [20, 5], [25, 5], [30, 5], [35, 5], [40, 5], [45, 15], [60, 10]];
        const table = (act) => gyms.map(([level, bonus]) => [actLevel(level, act), actLevel(level + bonus, act)]);
        expect(table(0)).toEqual([[15, 20], [20, 25], [25, 30], [30, 30], [30, 35], [35, 40], [40, 40], [40, 45], [45, 50]]);
        expect(table(1)).toEqual([[50, 50], [50, 54], [54, 58], [58, 58], [58, 63], [63, 67], [67, 67], [67, 71], [71, 75]]);
        expect(table(2)).toEqual([[75, 75], [75, 79], [79, 83], [83, 83], [83, 88], [88, 92], [92, 92], [92, 96], [96, 100]]);
        // Lo de antes del primer gimnasio, tal cual en el acto I; en los demás, al principio de su franja
        expect(actLevel(5, 0)).toBe(5);
        expect(actLevel(5, 1)).toBe(50);
        // Lo de después de la Liga sigue la curva, sin pasar de 100
        expect(actLevel(80, 0)).toBe(55);
        expect(actLevel(80, 2)).toBe(100);
        expect(actRange({ min: 12, max: 18 }, 0)).toEqual({ min: 17, max: 23 });
        expect(actRange({ min: null, max: 20 }, 1)).toEqual({ min: null, max: 54 });
    });

    test('equipos de gimnasio: el líder, de −5 al máximo con su estrella al máximo; los demás, de −10 a −5', () => {
        const gym = { maxLevel: 10 };
        // Acto I: el combate es a 20 (boost 10). Se mantiene el orden de lo escrito
        expect(gymTeamLevels(gym, [9, 10, 11], 10, true)).toEqual([19, 20, 20]);
        expect(gymTeamLevels(gym, [2, 8], 10, true)).toEqual([15, 20]);
        expect(gymTeamLevels(gym, [1, 8, 9], 10, false)).toEqual([11, 15, 15]);
        // Sin nivel en el gimnasio: lo escrito + boost
        expect(gymTeamLevels({}, [7, 9], 3, true)).toEqual([10, 12]);
    });

    test('nivel de historia de una zona: el máximo con el que se llega, según sus medallas y el acto', () => {
        expect(zoneStoryLevel({ requiredBadges: 0 })).toBe(15);
        expect(zoneStoryLevel({ requiredBadges: 3 })).toBe(30);
        expect(zoneStoryLevel({ requiredBadges: 8, requiredChampion: true })).toBe(50);
        expect(zoneStoryLevel({ requiredBadges: 0 }, 1)).toBe(50);
    });

    test('rango de salvajes y entrenadores: del gimnasio de la zona − 15 a tu nivel máximo (sin pasar a tu equipo en más de 1 a 5)', () => {
        const team = (level) => [{ level }, { level }, { level }];
        // Al empezar, el margen sobre tu equipo es pequeño: crece con tu nivel hasta 5
        expect(zoneLevelRange(team(5), { story: 20, cap: 20 })).toEqual({ min: 5, max: 6 });
        expect([5, 9, 12, 15, 40].map(teamMargin)).toEqual([1, 3, 4, 5, 5]);
        expect(zoneLevelRange(team(100), { story: 83, cap: 100 })).toEqual({ min: 68, max: 100 });
        // Justo tras subir el máximo, con el equipo por detrás
        expect(zoneLevelRange(team(50), { story: 50, cap: 75 })).toEqual({ min: 35, max: 55 });
        // Los salvajes, nunca por encima de tu pokemon más alto
        expect(zoneLevelRange([{ level: 12 }, { level: 5 }], { story: 20, cap: 20, wild: true })).toEqual({ min: 5, max: 12 });
        expect(zoneLevelRange(team(50), { story: 50, cap: 75, wild: true })).toEqual({ min: 35, max: 50 });
    });

    test('premios de historia por acto: más dinero y objetos mejores', () => {
        const rewards = { money: 800, items: [{ item: 'great-ball', quantity: 3 }, { item: 'quick-claw', quantity: 1 }] };
        expect(actRewards(rewards, 0)).toEqual(rewards);
        expect(actRewards(rewards, 1)).toEqual({ money: 1600, items: [{ item: 'ultra-ball', quantity: 3 }, { item: 'quick-claw', quantity: 1 }] });
        expect(actRewards({ money: 300, items: [{ item: 'poke-ball', quantity: 5 }] }, 2).items).toEqual([{ item: 'ultra-ball', quantity: 5 }]);
    });

    test('gimnasios: nivel al que luchan y nivel máximo que dan, según el acto', () => {
        const user = { startRegion: 'auria', champions: ['auria'] };
        expect(gymLevels(user, { region: 'auria', maxLevel: 15, rewards: { levelBonus: 5 } }, 10)).toEqual({ level: 20, levelCap: 25 });
        // El primero ya sube (de 15 a 20); el 4.º es meseta: no sube
        expect(gymLevels(user, { region: 'auria', maxLevel: 10, rewards: { levelBonus: 5 } }, 10)).toEqual({ level: 15, levelCap: 20 });
        expect(gymLevels(user, { region: 'auria', maxLevel: 25, rewards: { levelBonus: 5 } }, 10)).toEqual({ level: 30, levelCap: null });
        expect(gymLevels(user, { region: 'brumaria', maxLevel: 15 }, 10)).toEqual({ level: 50, levelCap: 58 });
        expect(gymLevels(user, { region: 'brumaria', maxLevel: 60, league: true, rewards: { levelBonus: 10 } }, 10)).toEqual({ level: 71, levelCap: 75 });
        expect(gymLevels(user, { region: 'brumaria', maxLevel: 60, league: true }, 10).levelCap).toBeNull();
    });

    test('el rival lucha al nivel del acto y viaja con veteranos de las regiones anteriores', () => {
        const encounter = RIVAL_ENCOUNTERS.find((e) => e.id === 'gen2-2');
        const rival = { key: 'alex', starter: 'charmander' };
        // Acto I (empezó en Brumaria): su nivel escrito, por la curva, y solo compañeros de Brumaria
        const local = rivalTeam(rival, encounter, { startRegion: 'brumaria', champions: [] });
        expect(encounter.level).toBe(24);
        expect(local.map((p) => p.level)).toEqual([29, 28, 31]);
        expect(local.map((p) => p.name)).toEqual(['noctowl', 'xatu', 'charmeleon']);
        // Acto II (ganó Auria): nivel de su franja, y un compañero de Auria entre los nuevos
        const user = { startRegion: 'auria', champions: ['auria'] };
        expect(encounterLevel(encounter, user)).toBe(58);
        const team = rivalTeam(rival, encounter, user);
        expect(team.map((p) => p.name)).toEqual(['noctowl', 'pidgeot', 'charizard']);
        expect(team.map((p) => p.level)).toEqual([58, 57, 60]);
    });

    test('el Equipo Ocaso lucha al nivel del acto de su región', () => {
        const chapter = VILLAIN_CHAPTERS.find((c) => c.id === 'gen3-volcan');
        const step = chapter.steps[0];
        expect(step.team.map(([, l]) => l)).toEqual([22, 22]);
        expect(stepTeam({ startRegion: 'coralia', champions: [] }, chapter, step).map(([, l]) => l)).toEqual([27, 27]);
        expect(stepTeam({ startRegion: 'auria', champions: ['auria', 'brumaria'] }, chapter, step).map(([, l]) => l)).toEqual([81, 81]);
    });

    test('el Equipo Ocaso habla según lo que has vivido: empezar en Brumaria no es «volver a verlos»', () => {
        const arrozales = VILLAIN_CHAPTERS.find((c) => c.id === 'gen2-arrozales');
        const firstTime = chapterFor({ villain: null }, arrozales);
        expect(firstTime.steps[0].before).toMatch(/Somos el Equipo Ocaso/);
        expect(firstTime.steps[0].before).not.toMatch(/nos habíamos ido/);
        expect(firstTime.steps[2].before).toMatch(/desde Auria/);
        // Ya les ganaste en Coralia: te reconocen, pero Umbra sigue en pie
        const metUser = { villain: { progress: { 'gen3-volcan': 1 } } };
        expect(chapterFor(metUser, arrozales).steps[0].before).toMatch(/nos habíamos ido/);
        expect(chapterFor(metUser, arrozales).steps[2].before).toMatch(/fuera de aquí/);
        // Umbra ya cayó en los Picos
        const umbraUser = { villain: { progress: { 'gen1-picos': 3 } } };
        expect(chapterFor(umbraUser, arrozales).steps[2].before).toMatch(/Umbra cayó/);
        // Lo de su propia región no cuenta como «de otra región»
        expect(chapterFor({ villain: { progress: { 'gen2-faro': 1 } } }, arrozales).steps[0].before).toMatch(/Somos el Equipo Ocaso/);
        // Todos los textos de todos los capítulos quedan en texto, sea cual sea lo vivido
        for (const user of [{}, metUser, umbraUser]) {
            for (const c of VILLAIN_CHAPTERS) {
                const resolved = chapterFor(user, c);
                for (const text of [resolved.story, resolved.outro, ...resolved.steps.flatMap((st) => [st.before, st.after])]) {
                    expect([c.id, typeof text]).toEqual([c.id, 'string']);
                }
            }
        }
    });

    test('los requisitos de las zonas son los de su región', () => {
        const zone = { name: 'Templo', region: 'brumaria', requiredBadges: 1, requiredChampion: true };
        const user = { maxLevel: 70, badges: [{ region: 'auria' }], champions: ['auria'] };
        expect(zoneLockReason(zone, user)).toMatch(/medalla de Brumaria/);
        expect(zoneLockReason(zone, { ...user, badges: [{ region: 'brumaria' }] })).toMatch(/Liga de Brumaria/);
        expect(zoneLockReason(zone, { ...user, badges: [{ region: 'brumaria' }], champions: ['brumaria'] })).toBeNull();
    });

    test('solo se ven las zonas de tu región; no se puede entrar en las de otra', async () => {
        await Zone.create({ name: 'Llanuras', order: 1, region: 'auria' });
        await Zone.create({ name: 'Senda', order: 1, region: 'brumaria' });
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { zone: 'Llanuras' });

        const zones = await api().get('/api/zone').set('Cookie', cookie);
        expect(zones.body.map((z) => z.name)).toEqual(['Llanuras']);
        expect((await api().put('/api/user/zone').set('Cookie', cookie).send({ zone: 'Senda' })).status).toBe(403);
    });

    test('el mapa (la lista de zonas) enseña el nivel del gimnasio para el jugador, no el escrito', async () => {
        const gym = await Gym.create({ name: 'Brisa', maxLevel: 10, region: 'brumaria', rewards: { levelBonus: 5 } });
        await Zone.create({ name: 'Senda', order: 1, region: 'brumaria', gym: gym._id });
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { zone: 'Senda', region: 'brumaria', startRegion: 'brumaria' });
        const [zone] = (await api().get('/api/zone').set('Cookie', cookie)).body;
        expect(zone.gym).toMatchObject({ name: 'Brisa', maxLevel: 10, level: 15, levelCap: 20 });
    });

    test('las regiones dicen si están preparadas (tienen zonas)', async () => {
        await Zone.create({ name: 'Llanuras', order: 1, region: 'auria' });
        await Zone.create({ name: 'Senda', order: 1, region: 'brumaria' });
        const { cookie } = await userWithSession();
        const res = await api().get('/api/game/regions').set('Cookie', cookie);
        expect(res.body.regions.map((r) => [r.key, r.ready])).toEqual([['auria', true], ['brumaria', true], ['coralia', false]]);
    });

    test('cada región tiene su Liga y sus medallas', async () => {
        const old = await Gym.create({ name: 'Liga vieja', league: true });
        const second = await Gym.create({ name: 'Liga Bruma', league: true, region: 'brumaria' });
        await Zone.create({ name: 'A', region: 'auria', gym: old._id });
        await Zone.create({ name: 'B1', region: 'brumaria', gym: second._id });
        await Zone.create({ name: 'B2', region: 'brumaria', gym: second._id });
        expect(String((await leagueOf('auria'))._id)).toBe(String(old._id));
        expect(String((await leagueOf('brumaria'))._id)).toBe(String(second._id));
        expect(await leagueOf('coralia')).toBeNull();
        expect(await leagueRequirement('brumaria')).toBe(2);
    });
});

describe('contenido de las regiones', () => {
    const items = allItems();
    test('9 zonas, 8 gimnasios y Liga en cada región; premios que existen', () => {
        for (const [region, content] of Object.entries(REGION_CONTENT)) {
            expect([region, content.zones.length]).toEqual([region, 9]);
            expect([region, content.zones.filter((z) => z.gym).length]).toEqual([region, 8]);
            const gyms = [...content.zones.filter((z) => z.gym).map((z) => z.gym), content.league];
            for (const gym of gyms) {
                for (const { item } of gym.rewards.items) expect([gym.name, item, Boolean(items[item])]).toEqual([gym.name, item, true]);
                // Cada líder tiene su aspecto
                expect([gym.leader, Boolean(APPEARANCES[LEADER_SPRITES[gym.leader]])]).toEqual([gym.leader, true]);
            }
        }
    });

    test('los entrenadores normales no llevan nombre y su título tiene tipo (frases y nombres)', () => {
        for (const content of Object.values(REGION_CONTENT)) {
            for (const zone of content.zones) {
                for (const t of zone.trainers) {
                    expect([zone.name, t.name]).toEqual([zone.name, '']);
                    expect([zone.name, t.title, Boolean(namesForTitle(t.title))]).toEqual([zone.name, t.title, true]);
                }
                for (const t of zone.gym?.trainers || []) {
                    // En los gimnasios, los que no son el líder llevan solo el título
                    if (!t.name.startsWith('Líder')) expect([zone.name, t.name, Boolean(namesForTitle(t.name))]).toEqual([zone.name, t.name, true]);
                }
            }
        }
    });

    test('el rival, el Equipo Ocaso y las leyendas están en zonas del contenido', () => {
        const zones = new Set(Object.values(REGION_CONTENT).flatMap((c) => c.zones.map((z) => z.name)));
        for (const e of RIVAL_ENCOUNTERS.filter((x) => !x.first)) expect([e.id, zones.has(e.zone)]).toEqual([e.id, true]);
        for (const c of VILLAIN_CHAPTERS) expect([c.id, zones.has(c.zone)]).toEqual([c.id, true]);
        for (const l of LEGENDARIES) expect([l.id, zones.has(l.zone), l.speciesId > 0]).toEqual([l.id, true, true]);
    });
});

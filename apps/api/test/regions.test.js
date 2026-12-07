import { describe, test, expect } from '@jest/globals';
import { api, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Zone, { zoneLockReason } from '../src/models/templates/zone.js';
import Gym from '../src/models/gym.js';
import { regionOfZone, regionBadges, championRegions, availableRegions, regionAct, actLevel, actRange, actRewards, gymLevels } from '../src/regions.js';
import { rivalTeam, encounterLevel } from '../src/rival.js';
import { stepTeam } from '../src/villains.js';
import { leagueOf, leagueRequirement } from '../src/battle/service.js';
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

    test('los niveles se trasladan a la franja del acto conservando la curva', () => {
        expect(actLevel(14, 0)).toBe(14);
        expect([5, 10, 45, 60].map((l) => actLevel(l, 1))).toEqual([60, 62, 75, 80]);
        expect([5, 10, 45, 60].map((l) => actLevel(l, 2))).toEqual([80, 82, 95, 100]);
        // Lo de después de la Liga sigue la curva, sin pasar de 100
        expect(actLevel(65, 1)).toBe(82);
        expect(actLevel(70, 2)).toBe(100);
        expect(actRange({ min: 12, max: 18 }, 1)).toEqual({ min: 63, max: 65 });
        expect(actRange({ min: null, max: 20 }, 1)).toEqual({ min: null, max: 65 });
        expect(actRange({ min: 12, max: 18 }, 0)).toEqual({ min: 12, max: 18 });
    });

    test('premios de historia por acto: más dinero y objetos mejores', () => {
        const rewards = { money: 800, items: [{ item: 'great-ball', quantity: 3 }, { item: 'quick-claw', quantity: 1 }] };
        expect(actRewards(rewards, 0)).toEqual(rewards);
        expect(actRewards(rewards, 1)).toEqual({ money: 1600, items: [{ item: 'ultra-ball', quantity: 3 }, { item: 'quick-claw', quantity: 1 }] });
        expect(actRewards({ money: 300, items: [{ item: 'poke-ball', quantity: 5 }] }, 2).items).toEqual([{ item: 'ultra-ball', quantity: 5 }]);
    });

    test('gimnasios: nivel al que luchan y nivel máximo que dan, según el acto', () => {
        const user = { startRegion: 'auria', champions: ['auria'] };
        expect(gymLevels(user, { region: 'auria', maxLevel: 10 }, 10)).toEqual({ level: 10, levelCap: 20 });
        expect(gymLevels(user, { region: 'brumaria', maxLevel: 10 }, 10)).toEqual({ level: 62, levelCap: 65 });
        expect(gymLevels(user, { region: 'brumaria', maxLevel: 60, league: true, rewards: { levelBonus: 10 } }, 10)).toEqual({ level: 80, levelCap: 84 });
        expect(gymLevels(user, { region: 'brumaria', maxLevel: 60, league: true }, 10).levelCap).toBeNull();
    });

    test('el rival lucha al nivel del acto y viaja con veteranos de las regiones anteriores', () => {
        const encounter = RIVAL_ENCOUNTERS.find((e) => e.id === 'gen2-2');
        const rival = { key: 'alex', starter: 'charmander' };
        // Acto I (empezó en Brumaria): su nivel escrito y solo compañeros de Brumaria
        const local = rivalTeam(rival, encounter, { startRegion: 'brumaria', champions: [] });
        expect(local.map((p) => p.level)).toEqual([24, 23, 26]);
        expect(local.map((p) => p.name)).toEqual(['noctowl', 'natu', 'charmeleon']);
        // Acto II (ganó Auria): nivel de su franja, y un compañero de Auria entre los nuevos
        const user = { startRegion: 'auria', champions: ['auria'] };
        expect(encounterLevel(encounter, user)).toBe(67);
        const team = rivalTeam(rival, encounter, user);
        expect(team.map((p) => p.name)).toEqual(['noctowl', 'pidgeot', 'charizard']);
        expect(team.map((p) => p.level)).toEqual([67, 66, 69]);
    });

    test('el Equipo Ocaso lucha al nivel del acto de su región', () => {
        const chapter = VILLAIN_CHAPTERS.find((c) => c.id === 'gen3-volcan');
        const step = chapter.steps[0];
        expect(stepTeam({ startRegion: 'coralia', champions: [] }, chapter, step)).toEqual(step.team);
        expect(stepTeam({ startRegion: 'auria', champions: ['auria', 'brumaria'] }, chapter, step).map(([, l]) => l)).toEqual([86, 86]);
    });

    test('los requisitos de las zonas son los de su región', () => {
        const zone = { name: 'Templo', region: 'brumaria', requiredBadges: 1, requiredChampion: true };
        const user = { maxLevel: 70, badges: [{ region: 'auria' }], champions: ['auria'] };
        expect(zoneLockReason(zone, user)).toMatch(/medalla de Brumaria/);
        expect(zoneLockReason(zone, { ...user, badges: [{ region: 'brumaria' }] })).toMatch(/Liga de Brumaria/);
        expect(zoneLockReason(zone, { ...user, badges: [{ region: 'brumaria' }], champions: ['brumaria'] })).toBeNull();
    });

    test('solo se ven las zonas de tu región; para viajar a otra hay que ganar la Liga', async () => {
        await Zone.create({ name: 'Llanuras', order: 1, region: 'auria' });
        await Zone.create({ name: 'Senda', order: 1, region: 'brumaria' });
        await Zone.create({ name: 'Arrozales', order: 2, region: 'brumaria' });
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { zone: 'Llanuras' });

        const zones = await api().get('/api/zone').set('Cookie', cookie);
        expect(zones.body.map((z) => z.name)).toEqual(['Llanuras']);
        expect((await api().put('/api/user/zone').set('Cookie', cookie).send({ zone: 'Senda' })).status).toBe(403);
        expect((await api().put('/api/user/region').set('Cookie', cookie).send({ region: 'brumaria' })).status).toBe(403);

        await User.updateOne({ _id: user._id }, { champions: ['auria'] });
        const travel = await api().put('/api/user/region').set('Cookie', cookie).send({ region: 'brumaria' });
        expect(travel.status).toBe(200);
        expect(travel.body.current).toBe('brumaria');
        const fresh = await User.findById(user._id);
        expect(fresh.zone).toBe('Senda');
        expect((await api().get('/api/zone').set('Cookie', cookie)).body.map((z) => z.name)).toEqual(['Senda', 'Arrozales']);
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

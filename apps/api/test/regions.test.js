import { describe, test, expect } from '@jest/globals';
import { api, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Zone, { zoneLockReason } from '../src/models/templates/zone.js';
import Gym from '../src/models/gym.js';
import { regionOfZone, regionBadges, championRegions, availableRegions, regionBoost } from '../src/regions.js';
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

    test('fuera de la región de inicio, los rivales se adaptan al nivel', () => {
        expect(regionBoost({ startRegion: 'auria', maxLevel: 75 }, 'auria')).toBe(0);
        expect(regionBoost({ startRegion: 'auria', maxLevel: 75 }, 'brumaria')).toBe(15);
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

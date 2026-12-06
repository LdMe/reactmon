import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import Zone from '../src/models/templates/zone.js';
import Habitat from '../src/models/templates/habitat.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import { spawnTable, pickSpawn, spawnOdds, timeProfiles, rarityAt } from '../src/spawns.js';
import { GameEvent, clearEventCache, eventSpawnOptions, eventMultiplier } from '../src/events.js';

const NOON = new Date('2026-06-01T12:00:00+02:00');
const MIDNIGHT = new Date('2026-06-01T23:30:00+02:00');

beforeEach(async () => {
    clearEventCache();
    const species = [
        // [id, nombre, tipos, ratio de captura, legendario]
        [16, 'pidgey', ['normal', 'flying'], 255],
        [92, 'gastly', ['ghost', 'poison'], 190],
        [147, 'dratini', ['dragon'], 45],
        [144, 'articuno', ['ice', 'flying'], 3, true],
        [161, 'sentret', ['normal'], 255],
        [198, 'murkrow', ['dark', 'flying'], 30],
    ];
    for (const [id, name, types, capture_rate, is_legendary = false] of species) {
        await PokemonTemplate.create({ id: String(id), name, types });
        await SpeciesTemplate.create({ id, name, capture_rate, is_legendary });
    }
    await Habitat.create({ name: 'grassland', pokemon_species: species.map(([id, name]) => ({ name, id: String(id) })) });
});

afterEach(() => clearEventCache());

describe('tabla de aparición', () => {
    test('las zonas antiguas solo tienen la 1ª generación; las nuevas, las que se elijan', async () => {
        const old = await Zone.create({ name: 'Antigua', habitat: 'grassland' });
        expect((await spawnTable(old.toObject())).map((e) => e.name)).toEqual(['pidgey', 'gastly', 'articuno', 'dratini']);
        const johto = await Zone.create({ name: 'Johto', habitat: 'grassland', generations: [2] });
        expect((await spawnTable('Johto')).map((e) => e.name)).toEqual(['sentret', 'murkrow']);
        expect(johto.generations).toEqual([2]);
    });

    test('rareza según el ratio de captura, que la zona puede cambiar', async () => {
        await Zone.create({ name: 'Z', habitat: 'grassland', generations: [1], rarity: { pidgey: 'rare' } });
        const rarity = Object.fromEntries((await spawnTable('Z')).map((e) => [e.name, e.rarity]));
        expect(rarity).toEqual({ pidgey: 'rare', gastly: 'common', dratini: 'rare', articuno: 'legendary' });
    });

    test('lo común sale mucho más que lo raro', async () => {
        await Zone.create({ name: 'Z', habitat: 'grassland', generations: [1, 2] });
        // Sin horario (igual de día que de noche) para comparar solo la rareza
        const table = (await spawnTable('Z')).map((e) => ({ ...e, timeProfile: 'both' }));
        const day = Object.fromEntries(spawnOdds(table, { now: NOON }).map((e) => [e.name, e.chance]));
        expect(day.pidgey).toBeGreaterThan(day.dratini * 5);
        expect(day.articuno).toBeLessThan(0.01);

        // Sorteo: el primer tramo es el de la primera especie
        expect(pickSpawn(table, { random: () => 0, now: NOON }).name).toBe('pidgey');
        expect(pickSpawn(table, { random: () => 0.9999, now: NOON }).name).toBe('murkrow');
    });

    test('rareza distinta de día y de noche, o que solo salga en uno de los dos', async () => {
        await Zone.create({
            name: 'Z', habitat: 'grassland', generations: [1],
            timeRarity: { day: { gastly: 'none', pidgey: 'common' }, night: { pidgey: 'none', dratini: 'common' } },
        });
        const table = await spawnTable('Z');
        const day = Object.fromEntries(spawnOdds(table, { now: NOON }).map((e) => [e.name, e.chance]));
        const night = Object.fromEntries(spawnOdds(table, { now: MIDNIGHT }).map((e) => [e.name, e.chance]));
        expect(day.gastly).toBe(0);
        expect(night.pidgey).toBe(0);
        expect(night.gastly).toBeGreaterThan(0);
        // Elegida a mano: dratini de noche sale aunque su horario automático fuese solo de día
        expect(night.dratini).toBeGreaterThan(0);
        // Nunca sale uno que a esa hora no sale
        for (let i = 0; i < 20; i++) expect(pickSpawn(table, { random: () => i / 20, now: NOON }).name).not.toBe('gastly');
        // Si a esa hora no sale ninguno, no hay salvaje
        expect(pickSpawn(table.map((e) => ({ ...e, byTime: { day: 'none', night: 'none' } })), { now: NOON })).toBeNull();
    });

    test('los eventos añaden especies (aunque sean de otra generación) y multiplicadores', async () => {
        await Zone.create({ name: 'Z', habitat: 'grassland' });
        await GameEvent.create({
            name: 'Noche de Johto', start: new Date(Date.now() - 1000), end: new Date(Date.now() + 3600e3),
            zones: ['Z'], species: ['murkrow'], speciesBoost: 4, multipliers: { xp: 2 },
        });
        await GameEvent.create({ name: 'Pasado', start: new Date(0), end: new Date(1000), multipliers: { xp: 10 } });
        const options = await eventSpawnOptions('Z');
        expect(options).toEqual({ extraNames: ['murkrow'], boosts: { murkrow: 4 }, typeBoosts: {} });
        expect((await spawnTable('Z', options)).some((e) => e.name === 'murkrow' && e.event)).toBe(true);
        expect((await eventSpawnOptions('Otra')).extraNames).toEqual([]);
        expect(await eventMultiplier('xp')).toBe(2);
    });
});

describe('día y noche', () => {
    const entry = (name, types, rarity = 'common') => ({ name, types, rarity });
    const ZONE = [
        entry('pidgey', ['normal', 'flying']), entry('rattata', ['normal']), entry('gastly', ['ghost', 'poison']),
        entry('geodude', ['rock', 'ground']), entry('caterpie', ['bug']), entry('zubat', ['poison', 'flying']),
        entry('oddish', ['grass', 'poison']), entry('machop', ['fighting']), entry('articuno', ['ice', 'flying'], 'legendary'),
    ];
    const names = Array.from({ length: 60 }, (_, i) => `Zona ${i}`);

    test('en cada zona hay especies solo de día y solo de noche, y siempre sale al menos la mitad', () => {
        for (const zone of names) {
            const profiles = [...timeProfiles(zone, ZONE).values()];
            expect(profiles).toContain('day');
            expect(profiles).toContain('night');
            const normal = ZONE.length - 1;
            expect(profiles.filter((p) => p !== 'night').length).toBeGreaterThanOrEqual(Math.ceil(normal / 2));
            expect(profiles.filter((p) => p !== 'day').length).toBeGreaterThanOrEqual(Math.ceil(normal / 2));
            // Los legendarios, a cualquier hora
            expect(timeProfiles(zone, ZONE).has('articuno')).toBe(false);
        }
    });

    test('en zonas con pocas especies, todas salen a cualquier hora (aunque más a una)', () => {
        for (const zone of names) {
            for (const list of [ZONE.slice(0, 1), ZONE.slice(0, 2), ZONE.slice(2, 4)]) {
                expect([...timeProfiles(zone, list).values()].filter((p) => p === 'day' || p === 'night')).toEqual([]);
            }
        }
    });

    test('el horario es fijo por zona y cambia de una zona a otra', () => {
        expect([...timeProfiles('Bosque', ZONE)]).toEqual([...timeProfiles('Bosque', ZONE)]);
        const pidgey = new Set(names.map((zone) => timeProfiles(zone, ZONE).get('pidgey')));
        expect(pidgey.size).toBeGreaterThan(2);
    });

    test('las especies nocturnas tiran a la noche, y las diurnas al día', () => {
        const count = (name, profile) => names.filter((zone) => timeProfiles(zone, ZONE).get(name) === profile).length;
        for (const name of ['gastly', 'zubat']) {
            expect(count(name, 'day')).toBe(0);
            expect(count(name, 'night') + count(name, 'more-night')).toBeGreaterThan(names.length / 2);
        }
        expect(count('caterpie', 'night')).toBe(0);
        expect(count('pidgey', 'day') + count('pidgey', 'more-day')).toBeGreaterThan(count('pidgey', 'night') + count('pidgey', 'more-night'));
    });

    test('una especie solo de día no sale de noche; las de "más de" salen mucho más a su hora', async () => {
        await Zone.create({ name: 'Z', habitat: 'grassland', generations: [1, 2] });
        const table = await spawnTable('Z');
        const day = spawnOdds(table, { now: NOON });
        const night = spawnOdds(table, { now: MIDNIGHT });
        table.forEach((e, i) => {
            if (e.timeProfile === 'day') expect([e.name, night[i].chance, rarityAt(e, 'night')]).toEqual([e.name, 0, 'none']);
            if (e.timeProfile === 'night') expect([e.name, day[i].chance, rarityAt(e, 'day')]).toEqual([e.name, 0, 'none']);
            if (e.timeProfile === 'more-night') expect(night[i].chance).toBeGreaterThan(day[i].chance * 3);
        });
        expect(table.find((e) => e.name === 'articuno').timeProfile).toBe('both');
    });
});

describe('iniciales', () => {
    test('no salen salvajes, pero el mercado y los sobres sí los tienen', async () => {
        await PokemonTemplate.create({ id: '1', name: 'bulbasaur', types: ['grass', 'poison'] });
        await SpeciesTemplate.create({ id: 1, name: 'bulbasaur', capture_rate: 45 });
        await PokemonTemplate.create({ id: '153', name: 'bayleef', types: ['grass'] });
        await SpeciesTemplate.create({ id: 153, name: 'bayleef', capture_rate: 45 });
        await Zone.create({ name: 'Z', generations: [1, 2], pokemon_species: ['pidgey', 'bulbasaur', 'bayleef', 'sentret'] });
        expect((await spawnTable('Z')).map((e) => e.name)).toEqual(['pidgey', 'sentret']);
        expect((await spawnTable('Z', { includeStarters: true })).map((e) => e.name)).toEqual(['bulbasaur', 'pidgey', 'bayleef', 'sentret']);
    });
});

import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import Zone from '../src/models/templates/zone.js';
import Habitat from '../src/models/templates/habitat.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import { spawnTable, pickSpawn, spawnOdds } from '../src/spawns.js';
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

    test('lo común sale mucho más que lo raro, y de noche más fantasmas', async () => {
        await Zone.create({ name: 'Z', habitat: 'grassland', generations: [1, 2] });
        const table = await spawnTable('Z');
        const day = Object.fromEntries(spawnOdds(table, { now: NOON }).map((e) => [e.name, e.chance]));
        const night = Object.fromEntries(spawnOdds(table, { now: MIDNIGHT }).map((e) => [e.name, e.chance]));
        expect(day.pidgey).toBeGreaterThan(day.dratini * 5);
        expect(day.articuno).toBeLessThan(0.01);
        expect(night.gastly).toBeGreaterThan(day.gastly * 2);
        expect(night.murkrow).toBeGreaterThan(day.murkrow * 2);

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
        // Elegida a mano: dratini de noche pesa como un común (sin ajuste por tipo)
        expect(night.dratini).toBeCloseTo(night.gastly / 3, 5); // gastly (auto, fantasma ×3) frente a dratini (común a mano)
        expect(day.dratini).toBeLessThan(night.dratini);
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
        expect(options).toEqual({ extraNames: ['murkrow'], boosts: { murkrow: 4 } });
        expect((await spawnTable('Z', options)).some((e) => e.name === 'murkrow' && e.event)).toBe(true);
        expect((await eventSpawnOptions('Otra')).extraNames).toEqual([]);
        expect(await eventMultiplier('xp')).toBe(2);
    });
});

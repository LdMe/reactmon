import { describe, test, expect, beforeEach } from '@jest/globals';
import { createType, createUser } from './helpers/factories.js';
import { applyContent } from '../src/content.js';
import { GEN1_ZONES, GEN1_LEAGUE } from '../content/gen1.js';
import Zone, { zoneLockReason } from '../src/models/templates/zone.js';
import Gym from '../src/models/gym.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import { allItems } from '../src/items.js';
import { PackType, updateDefaultPacks, DEFAULT_PACKS } from '../src/packs.js';

/** Contenido por defecto de la 1ª generación (content/gen1.js) y su aplicación sin pisar nada. */

const quiet = () => {};
beforeEach(async () => {
    // Plantillas mínimas de todas las especies que usa el contenido
    const names = new Set([
        ...GEN1_ZONES.filter((z) => z.gym).flatMap((z) => z.gym.trainers.flatMap((t) => t.pokemons.map((p) => p.name))),
        ...GEN1_LEAGUE.trainers.flatMap((t) => t.pokemons.map((p) => p.name)),
    ]);
    let id = 1;
    await PokemonTemplate.insertMany([...names].map((name) => ({ name, id: String(id++) })));
    for (const type of ['normal', 'bug', 'water', 'electric', 'rock', 'ground']) await createType(type);
});

describe('contenido de la 1ª generación', () => {
    test('los datos son coherentes: objetos que existen, niveles en orden, solo especies de la 1ª generación', () => {
        const items = allItems();
        let level = 0;
        const withGym = GEN1_ZONES.filter((z) => z.gym);
        expect(withGym).toHaveLength(8);
        for (const z of withGym) {
            expect(z.gym.maxLevel).toBeGreaterThan(level);
            level = z.gym.maxLevel;
            for (const r of z.gym.rewards.items) expect(items[r.item]).toBeDefined();
        }
        for (const r of GEN1_LEAGUE.rewards.items) expect(items[r.item]).toBeDefined();
        // Con nivel inicial 10 y lo que sube cada gimnasio, se llega justo a cada uno y a la Liga
        let max = 10;
        for (const z of withGym) {
            expect(max).toBeGreaterThanOrEqual(z.gym.maxLevel);
            max = z.gym.maxLevel + z.gym.rewards.levelBonus;
        }
        expect(max).toBe(GEN1_LEAGUE.maxLevel);
    });

    test('crea zonas, gimnasios y Liga; si se repite no duplica ni pisa lo editado', async () => {
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', description: 'Mi descripción' });
        const first = await applyContent({ zones: GEN1_ZONES, league: GEN1_LEAGUE }, quiet);
        expect(first).toMatchObject({ zonesCreated: 8, zonesFilled: 1, gymsCreated: 8, league: true });

        const llanuras = await Zone.findOne({ name: 'Llanuras Doradas' }).populate('gym');
        expect(llanuras.description).toBe('Mi descripción');
        expect(llanuras.trainers).toHaveLength(2);
        expect(llanuras.gym).toMatchObject({ name: 'Gimnasio Pradera', leader: 'Trigo', maxLevel: 10 });
        expect(llanuras.gym.trainers.at(-1).pokemons.map((p) => p.name)).toEqual(['pidgey', 'meowth', 'eevee']);
        expect((await Zone.findOne({ name: 'Metrópolis Luminosa' })).pokemon_species).toContain('magnemite');

        const again = await applyContent({ zones: GEN1_ZONES, league: GEN1_LEAGUE }, quiet);
        expect(again).toMatchObject({ zonesCreated: 0, zonesFilled: 0, gymsCreated: 0, league: false });
        expect(await Gym.countDocuments()).toBe(9);
        // El Santuario es post-juego: sin gimnasio y solo para campeones
        const santuario = await Zone.findOne({ name: 'Santuario Arcano' });
        expect(santuario.gym).toBeFalsy();
        expect(santuario.requiredChampion).toBe(true);
        // Los legendarios no salen al azar: son encuentros de la historia
        expect(santuario.pokemon_species).not.toContain('mewtwo');
    });

    test('no toca la zona que ya tiene gimnasio', async () => {
        const mine = await Gym.create({ name: 'Mi prueba', maxLevel: 5 });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', gym: mine._id });
        const summary = await applyContent({ zones: GEN1_ZONES.slice(0, 1) }, quiet);
        expect(summary.gymsCreated).toBe(0);
        expect(String((await Zone.findOne({ name: 'Llanuras Doradas' })).gym)).toBe(String(mine._id));
    });

    test('las zonas que piden ser campeón no se abren hasta ganar la Liga', async () => {
        const zone = { name: 'Johto', requiredChampion: true };
        const user = await createUser({ maxLevel: 70 });
        expect(zoneLockReason(zone, user)).toMatch(/ganar la Liga/);
        user.championships = 1;
        expect(zoneLockReason(zone, user)).toBeNull();
    });
});

describe('seed con opciones para actualizar', () => {
    test('--update-gyms: sobrescribe el gimnasio de prueba (mismo _id), quita el del Santuario y actualiza la Liga', async () => {
        const test = await Gym.create({ name: 'Mi prueba', maxLevel: 5, trainers: [] });
        const arcano = await Gym.create({ name: 'Gimnasio Arcano', maxLevel: 50, trainers: [] });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', gym: test._id });
        await Zone.create({ name: 'Santuario Arcano', habitat: 'rare', gym: arcano._id });
        await Gym.create({ name: 'Liga vieja', league: true, maxLevel: 40, trainers: [] });

        // Simulación: cuenta los cambios pero no guarda
        const dry = await applyContent({ zones: GEN1_ZONES, league: GEN1_LEAGUE }, quiet, { updateGyms: true, dryRun: true });
        expect(dry.gymsUpdated).toBe(1);
        expect(dry.gymsRemoved).toBe(1);
        expect((await Gym.findById(test._id)).name).toBe('Mi prueba');
        expect(await Gym.exists({ _id: arcano._id })).toBeTruthy();

        const summary = await applyContent({ zones: GEN1_ZONES, league: GEN1_LEAGUE }, quiet, { updateGyms: true });
        expect(summary).toMatchObject({ gymsUpdated: 1, gymsRemoved: 1, leagueUpdated: true });
        const updated = await Gym.findById(test._id);
        expect(updated).toMatchObject({ name: 'Gimnasio Pradera', leader: 'Trigo', maxLevel: 10 });
        expect(await Gym.exists({ _id: arcano._id })).toBeFalsy();
        expect((await Zone.findOne({ name: 'Santuario Arcano' })).gym).toBeFalsy();
        expect((await Gym.findOne({ league: true })).name).toBe(GEN1_LEAGUE.name);
    });

    test('--update-zones: sobrescribe descripción y entrenadores; sin la opción se respetan', async () => {
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', description: 'Mía', trainers: [{ name: 'X', title: 'Y', species: ['pidgey'] }] });
        await applyContent({ zones: GEN1_ZONES.slice(0, 1) }, quiet);
        expect((await Zone.findOne({ name: 'Llanuras Doradas' })).description).toBe('Mía');
        const s = await applyContent({ zones: GEN1_ZONES.slice(0, 1) }, quiet, { updateZones: true });
        expect(s.zonesUpdated).toBe(1);
        const zone = await Zone.findOne({ name: 'Llanuras Doradas' });
        expect(zone.description).toBe(GEN1_ZONES[0].description);
        // Los entrenadores del contenido no llevan nombre: sale uno al azar de su título
        expect(zone.trainers.map((t) => [t.title, t.name])).toEqual([['Joven', ''], ['Granjera', '']]);
    });

    test('--update-packs: los sobres por defecto vuelven a sus valores; los propios no se tocan', async () => {
        await PackType.create({ ...DEFAULT_PACKS[0], prizes: [{ item: 'potion', min: 1, max: 1, weight: 1 }] });
        await PackType.create({ key: 'mio', name: 'Mi sobre', prizes: [] });
        const actions = await updateDefaultPacks();
        expect(actions).toHaveLength(DEFAULT_PACKS.length);
        expect((await PackType.findOne({ key: DEFAULT_PACKS[0].key })).prizes).toHaveLength(DEFAULT_PACKS[0].prizes.length);
        expect(await PackType.exists({ key: 'mio' })).toBeTruthy();
    });
});

import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import { setGenerators, setRandom } from '../src/battle/service.js';
import { SPOTS, RODS, FISHERS, CATCHES, TREASURES } from '../content/fishing.js';
import { CONTENT_ZONE_REGIONS } from '../content/index.js';
import { APPEARANCES } from '../content/appearances.js';
import { RARITIES } from '../src/config/pokemon.js';
import { allItems } from '../src/items.js';
import { fishingView, claimRod, cast, reel, takeHooked, rodGift, catchTable, pickCatch, BITE_WINDOW } from '../src/fishing.js';

/** Pesca: cañas, lanzar y tirar a tiempo, y el combate con lo que pica. */

const player = (rest = {}) => ({ username: 'ash', zone: 'Costa Espumosa', badges: [], champions: [], items: new Map(), money: 0, fishing: null, ...rest });
const badges = (n, region) => Array.from({ length: n }, () => ({ region }));

describe('contenido', () => {
    test('sitios, pescadores, cañas, rarezas y objetos que existen', () => {
        const items = allItems();
        for (const [zone, region] of Object.entries(SPOTS)) expect(CONTENT_ZONE_REGIONS[zone]).toBe(region);
        for (const region of new Set(Object.values(SPOTS))) {
            expect(APPEARANCES[FISHERS[region].sprite]).toBeDefined();
            for (const list of Object.values(CATCHES[region])) for (const [, rarity] of list) expect(RARITIES[rarity]).toBeDefined();
        }
        for (const rod of RODS) expect(items[rod.key]).toMatchObject({ kind: 'rod', notForSale: true });
        for (const list of Object.values(TREASURES)) for (const [item] of list) expect(items[item]).toBeDefined();
    });
});

describe('cañas', () => {
    test('el pescador te da la vieja nada más llegar, la buena con 4 medallas y la súper con una Liga', () => {
        const user = player();
        expect(fishingView(player({ zone: 'Llanuras Doradas' }))).toBeNull();
        expect(fishingView(user)).toMatchObject({ fisher: { name: 'Pescador Ramón' }, rod: null, gift: { key: 'old-rod' } });
        expect(claimRod(user).rod.key).toBe('old-rod');
        expect(rodGift(user)).toBeNull();
        expect(() => claimRod(user)).toThrow(/nada para ti/);
        // Las medallas valen de cualquier región
        user.badges = badges(4, 'brumaria');
        expect(claimRod(user).rod.key).toBe('good-rod');
        user.champions = ['brumaria'];
        expect(claimRod(user).rod.key).toBe('super-rod');
        expect(fishingView(user)).toMatchObject({ rod: { key: 'super-rod', tier: 3 }, gift: null, species: 14, total: 14 });
    });

    test('con una caña mejor pica más variedad, y la súper hace lo raro más probable', () => {
        expect(catchTable('auria', 1).map((e) => e.name)).toEqual(['magikarp', 'goldeen', 'poliwag', 'tentacool']);
        expect(catchTable('auria', 2)).toHaveLength(9);
        const table = [{ name: 'a', rarity: 'common' }, { name: 'b', rarity: 'very-rare' }];
        const odds = (tier) => Array.from({ length: 200 }, (_, i) => pickCatch(table, tier, () => i / 200)).filter((e) => e.name === 'b').length;
        expect(odds(3)).toBeGreaterThan(odds(1));
    });
});

describe('lanzar y tirar', () => {
    const fisher = () => player({ items: new Map([['old-rod', 1]]) });

    test('sin caña o fuera de un sitio de pesca no se puede', () => {
        expect(() => cast(player())).toThrow(/caña/);
        expect(() => cast({ ...fisher(), zone: 'Llanuras Doradas' })).toThrow(/no se puede pescar/);
        expect(() => reel(fisher())).toThrow(/No has lanzado/);
    });

    test('antes de que pique o después, se escapa; a tiempo, engancha un pokemon', () => {
        const user = fisher();
        const { wait } = cast(user, 1000, () => 0);
        expect(wait).toBe(1500);
        expect(reel(user, 1000 + 1000)).toEqual({ result: 'early' });
        cast(user, 0, () => 0);
        expect(reel(user, 1500 + BITE_WINDOW + 1)).toEqual({ result: 'late' });
        cast(user, 0, () => 0);
        expect(reel(user, 1600, () => 0.9)).toEqual({ result: 'hooked' });
        expect(takeHooked(user, () => 0)).toEqual({ name: 'magikarp', levelShift: -5 });
        expect(() => takeHooked(user)).toThrow(/No ha picado/);
    });

    test('a veces sale algo del fondo', () => {
        const user = fisher();
        cast(user, 0, () => 0);
        expect(reel(user, 1600, () => 0)).toMatchObject({ result: 'item', item: 'poke-ball', quantity: 3 });
        expect(user.items.get('poke-ball')).toBe(3);
        expect(user.fishing).toBeNull();
    });
});

describe('rutas y combate', () => {
    beforeEach(() => {
        setGenerators({ fish: (name, level) => createPokemon({ name, level, id: 129, hp: 1 }) });
        setRandom(() => 0.5);
    });
    afterEach(() => {
        setGenerators(null);
        setRandom(null);
    });

    test('caña del pescador, lanzar, tirar a tiempo y combatir con lo que ha picado', async () => {
        const { user, cookie } = await userWithSession();
        await createPokemon({ owner: user, level: 20, baseStat: 120 });
        await User.updateOne({ _id: user._id }, { $set: { zone: 'Costa Espumosa' } });
        const post = (path) => api().post(path).set('Cookie', cookie);

        expect((await post('/api/game/fishing/cast')).status).toBe(409);
        const rod = await post('/api/game/fishing/rod');
        expect(rod.body).toMatchObject({ rod: { key: 'old-rod' }, fishing: { rod: { key: 'old-rod' }, gift: null } });
        expect((await api().get('/api/game/here').set('Cookie', cookie)).body.fishing.rod.key).toBe('old-rod');
        expect((await post('/api/battle/fish')).status).toBe(409);

        const thrown = await post('/api/game/fishing/cast');
        expect(thrown.body.wait).toBeGreaterThan(0);
        // Ha picado ya: se adelanta el momento en la base de datos
        const now = Date.now();
        await User.updateOne({ _id: user._id }, { $set: { 'fishing.biteAt': now - 100, 'fishing.until': now + 5000 } });
        const pulled = await post('/api/game/fishing/reel');
        expect(['hooked', 'item']).toContain(pulled.body.result);
        if (pulled.body.result === 'item') return;
        const battle = await post('/api/battle/fish');
        expect(battle.body.error).toBeUndefined();
        expect(battle.body.battle).toMatchObject({ kind: 'wild', enemy: { name: expect.any(String) } });
        expect((await User.findById(user._id)).fishing).toBeNull();
        // Al recargar, se retoma el mismo combate
        const again = await post('/api/battle/fish');
        expect(again.body).toMatchObject({ resumed: true, battle: { _id: battle.body.battle._id } });
    });
});

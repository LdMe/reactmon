import { describe, test, expect, beforeEach } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import Zone from '../src/models/templates/zone.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import { Trade } from '../src/trades.js';
import { pokemonValue, marketValue, canEvolve } from '../src/valuation.js';
import { qualityOf, gradeOf } from '../src/config/quality.js';
import { useLure } from '../src/explore.js';

const withMultiplier = (m) => ({ stats: Array.from({ length: 6 }, () => ({ multiplier: m })) });

describe('valoración y nota de calidad', () => {
    test('nota según la media de los multiplicadores', () => {
        expect(gradeOf(qualityOf(withMultiplier(0.8)))).toBe('C');
        expect(gradeOf(qualityOf(withMultiplier(1)))).toBe('B');
        expect(gradeOf(qualityOf(withMultiplier(1.1)))).toBe('A');
        expect(gradeOf(qualityOf(withMultiplier(1.2)))).toBe('S');
        expect(qualityOf({})).toBe(1);
    });

    test('vale más cuanto más raro, más nivel, mejor calidad y si es shiny', () => {
        const common = { capture_rate: 255 };
        const base = pokemonValue({ level: 10, ...withMultiplier(1) }, common);
        expect(base).toBe(200); // 100 × (1 + 10/10)
        expect(pokemonValue({ level: 10, ...withMultiplier(1) }, { capture_rate: 45 })).toBe(800);
        expect(pokemonValue({ level: 10, ...withMultiplier(1.25) }, common)).toBe(800); // ×4
        expect(pokemonValue({ level: 10, ...withMultiplier(0.75) }, common)).toBe(50); // ×0,25
        expect(pokemonValue({ level: 10, shiny: true, ...withMultiplier(1) }, common)).toBe(1000);
        expect(pokemonValue({ level: 10, ...withMultiplier(1) }, { is_legendary: true })).toBe(6000);
        // En el mercado vale 5 veces más (lo que paga el sistema no cambia)
        expect(marketValue({ level: 10, ...withMultiplier(1) }, common)).toBe(1000);
    });

    test('el equipo y el PC llegan con la nota y el precio de venta', async () => {
        const { user, cookie } = await userWithSession();
        await SpeciesTemplate.create({ id: 19, name: 'rattata', capture_rate: 255 });
        await createPokemon({ owner: user, level: 10 });
        const res = await api().get('/api/user/pokemons').set('Cookie', cookie);
        expect(res.body[0]).toMatchObject({ grade: 'B', quality: 1, sellPrice: 100, legendary: false, canEvolve: false });
    });
});

describe('puede evolucionar', () => {
    test('con la cadena nueva (from) y con la antigua (lista en orden)', () => {
        const chain = [{ name: 'charmander', id: 4, from: null }, { name: 'charmeleon', id: 5, from: 'charmander' }, { name: 'charizard', id: 6, from: 'charmeleon' }];
        expect(canEvolve({ name: 'charmeleon', evolutions: chain })).toBe(true);
        expect(canEvolve({ name: 'charizard', evolutions: chain })).toBe(false);
        // Evolución de una generación que no está en el juego
        expect(canEvolve({ name: 'pikachu', evolutions: [{ name: 'pikachu', from: null }, { name: 'raichu-x', id: 9999, from: 'pikachu' }] })).toBe(false);
        expect(canEvolve({ name: 'pidgey', evolutions: [{ name: 'pidgey' }, { name: 'pidgeotto' }] })).toBe(true);
        expect(canEvolve({ name: 'pidgeot', evolutions: [] })).toBe(false);
    });
});

describe('vender pokemon', () => {
    let user, cookie;
    beforeEach(async () => {
        ({ user, cookie } = await userWithSession());
        await SpeciesTemplate.create({ id: 19, name: 'rattata', capture_rate: 255 });
    });

    test('vender uno del PC da la mitad de su valor y devuelve el objeto equipado', async () => {
        await createPokemon({ owner: user });
        const stored = await createPokemon({ owner: user, saved: true, level: 10 });
        await Pokemon.updateOne({ _id: stored._id }, { heldItem: 'leftovers' });
        const before = (await User.findById(user._id)).money;

        const res = await api().post(`/api/user/pokemons/${stored._id}/sell`).set('Cookie', cookie);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ sold: 1, earned: 100, money: before + 100, items: 1 });
        const fresh = await User.findById(user._id);
        expect(fresh.savedPokemons).toHaveLength(0);
        expect(fresh.items.get('leftovers')).toBe(1);
        expect(await Pokemon.findById(stored._id)).toBeNull();
    });

    test('no se vende el último del equipo, un favorito ni uno en un intercambio', async () => {
        const only = await createPokemon({ owner: user });
        expect((await api().post(`/api/user/pokemons/${only._id}/sell`).set('Cookie', cookie)).body.error).toMatch(/último/);

        const fav = await createPokemon({ owner: user, saved: true });
        await Pokemon.updateOne({ _id: fav._id }, { favorite: true });
        expect((await api().post(`/api/user/pokemons/${fav._id}/sell`).set('Cookie', cookie)).body.error).toMatch(/favoritos/);

        const offered = await createPokemon({ owner: user, saved: true });
        await Trade.create({ from: user._id, to: user._id, fromPokemon: offered._id });
        expect((await api().post(`/api/user/pokemons/${offered._id}/sell`).set('Cookie', cookie)).body.error).toMatch(/intercambio/);

        expect(await Pokemon.countDocuments({ owner: user._id })).toBe(3);
    });

    test('vender varios del PC se salta los favoritos y los del equipo', async () => {
        const lead = await createPokemon({ owner: user });
        await createPokemon({ owner: user });
        const a = await createPokemon({ owner: user, saved: true, level: 10 });
        const b = await createPokemon({ owner: user, saved: true, level: 10 });
        const fav = await createPokemon({ owner: user, saved: true });
        await Pokemon.updateOne({ _id: fav._id }, { favorite: true });

        const res = await api().post('/api/user/pokemons/pc/sell').set('Cookie', cookie).send({ ids: [a._id, b._id, fav._id, lead._id] });
        expect(res.body).toMatchObject({ sold: 2, skipped: 2, earned: 200 });
        const fresh = await User.findById(user._id);
        expect(fresh.savedPokemons.map(String)).toEqual([String(fav._id)]);
        expect(fresh.pokemons).toHaveLength(2);
    });
});

describe('vender objetos', () => {
    test('a la mitad del precio de la tienda; la Master Ball y las MO no', async () => {
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { money: 0, items: { potion: 3, 'master-ball': 1, 'hm-cut': 1 } });
        const res = await api().post('/api/bag/sell').set('Cookie', cookie).send({ item: 'potion', quantity: 2 });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ earned: 200, money: 200 });
        expect(res.body.bag.items.potion).toBe(1);

        expect((await api().post('/api/bag/sell').set('Cookie', cookie).send({ item: 'potion', quantity: 5 })).status).toBe(409);
        expect((await api().post('/api/bag/sell').set('Cookie', cookie).send({ item: 'master-ball' })).status).toBe(409);
        expect((await api().post('/api/bag/sell').set('Cookie', cookie).send({ item: 'hm-cut' })).status).toBe(409);

        const items = await api().get('/api/shop/items').set('Cookie', cookie);
        const byKey = Object.fromEntries(items.body.map((i) => [i.key, i]));
        expect(byKey.potion.sellPrice).toBe(100);
        expect(byKey['master-ball'].sellPrice).toBeNull();
    });
});

describe('Incienso y Cebo', () => {
    let user, cookie;
    beforeEach(async () => {
        for (const [id, name, types] of [[16, 'pidgey', ['normal', 'flying']], [92, 'gastly', ['ghost', 'poison']]]) {
            await PokemonTemplate.create({ id: String(id), name, types });
            await SpeciesTemplate.create({ id, name, capture_rate: 255 });
        }
        await Zone.create({ name: 'Llanuras', pokemon_species: [{ name: 'pidgey' }, { name: 'gastly' }] });
        ({ user, cookie } = await userWithSession());
        await User.updateOne({ _id: user._id }, { zone: 'Llanuras', items: { incense: 2, lure: 1 } });
    });

    test('el Incienso suma encuentros de rastro en la zona', async () => {
        const use = () => api().post('/api/bag/use').set('Cookie', cookie).send({ item: 'incense' });
        expect((await use()).body.event).toMatchObject({ type: 'incense', left: 5 });
        expect((await use()).body.event.left).toBe(10);
        const fresh = await User.findById(user._id);
        expect(fresh.trail).toEqual({ zone: 'Llanuras', left: 10 });
        expect(fresh.items.get('incense')).toBe(0);
    });

    test('el Cebo solo acepta tipos de la zona y se gasta con cada encuentro', async () => {
        const types = await api().get('/api/bag/lure-types').set('Cookie', cookie);
        expect(types.body.types).toEqual(['flying', 'ghost', 'normal', 'poison']);

        const wrong = await api().post('/api/bag/use').set('Cookie', cookie).send({ item: 'lure', type: 'fire' });
        expect(wrong.status).toBe(409);
        const ok = await api().post('/api/bag/use').set('Cookie', cookie).send({ item: 'lure', type: 'ghost' });
        expect(ok.body.event).toMatchObject({ type: 'lure', lureType: 'ghost', left: 10 });

        const fresh = await User.findById(user._id);
        expect(useLure(fresh)).toBe('ghost');
        expect(fresh.lure.left).toBe(9);
        fresh.zone = 'Otra';
        expect(useLure(fresh)).toBeNull();
    });
});

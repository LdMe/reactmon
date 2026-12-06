import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, createMove, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Pokemon from '../src/models/pokemon.js';
import Zone from '../src/models/templates/zone.js';
import PokemonTemplate from '../src/models/templates/pokemon.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import { Listing, setMarketGenerator, setMarketRandom } from '../src/market.js';

let generatorOptions = [];
const badges = (n) => Array.from({ length: n }, (_, i) => ({ name: `g${i}`, zone: 'z' }));

beforeEach(async () => {
    await SpeciesTemplate.create({ id: 19, name: 'rattata', capture_rate: 255 });
    setMarketRandom(() => 0.5);
});
afterEach(() => {
    setMarketGenerator(null);
    setMarketRandom(null);
});

describe('ofertas del sistema', () => {
    beforeEach(async () => {
        await PokemonTemplate.create({ id: '19', name: 'rattata', types: ['normal'] });
        await Zone.create({ name: 'Llanuras', pokemon_species: [{ name: 'rattata' }] });
        // El movimiento de los pokemon de prueba, antes: si no, las dos peticiones a la vez lo crearían dos veces
        await createMove();
        generatorOptions = [];
        setMarketGenerator((name, options) => { generatorOptions.push(options); return createPokemon({ name, level: options.level }).then(async (p) => {
            const { stats } = options;
            await Pokemon.updateOne({ _id: p._id }, { $set: { stats: p.stats.map((s, i) => ({ ...s.toObject?.() ?? s, multiplier: stats[i].multiplier })) } });
            return Pokemon.findById(p._id);
        }); });
    });

    test('salen las del periodo una sola vez, aunque entren dos jugadores a la vez', async () => {
        const { cookie } = await userWithSession();
        const [a, b] = await Promise.all([
            api().get('/api/market').set('Cookie', cookie),
            api().get('/api/market').set('Cookie', cookie),
        ]);
        expect(a.status).toBe(200);
        expect(b.status).toBe(200);
        expect(await Listing.countDocuments({ seller: null })).toBe(4);
        // Ningún pokemon de más: uno por oferta
        expect(await Pokemon.countDocuments({ owner: null })).toBe(4);
        const offer = a.body.offers.find((o) => o.system) || b.body.offers.find((o) => o.system);
        expect(offer.pokemon.name).toBe('rattata');
        // Nivel 5 + mitad del rango (5-40) con azar 0,5
        expect(offer.pokemon.level).toBe(23);
        expect(offer.price).toBeGreaterThan(0);
        // La forma que toca a su nivel, como los salvajes (nada de un Dragonite de nivel 1)
        expect(generatorOptions.every((o) => o.adjustForm === true)).toBe(true);
    });

    test('las caducadas se borran con su pokemon', async () => {
        const { cookie } = await userWithSession();
        await api().get('/api/market').set('Cookie', cookie);
        const offer = await Listing.findOne({ seller: null });
        await Listing.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
        await api().get('/api/market').set('Cookie', cookie);
        expect((await Listing.findById(offer._id)).status).toBe('expired');
        expect(await Pokemon.findById(offer.pokemon)).toBeNull();
    });
});

describe('ventas entre jugadores', () => {
    let ash, ashCookie, gary, garyCookie, stored;
    beforeEach(async () => {
        ({ user: ash, cookie: ashCookie } = await userWithSession());
        ({ user: gary, cookie: garyCookie } = await userWithSession({ username: 'gary' }));
        await User.updateOne({ _id: ash._id }, { badges: badges(1), money: 0 });
        await User.updateOne({ _id: gary._id }, { money: 5000, maxLevel: 50 });
        await createPokemon({ owner: ash });
        await createPokemon({ owner: gary });
        stored = await createPokemon({ owner: ash, saved: true, level: 10 }); // vale 1.000 en el mercado (200 × 5)
    });
    const sell = (price, id = stored._id, cookie = ashCookie) => api().post('/api/market/listings').set('Cookie', cookie).send({ pokemonId: id, price });
    // La oferta del sistema no cuenta: solo jugadores en estos tests
    const playerOffers = (body) => body.offers.filter((o) => !o.system);

    test('poner a la venta: medallas, solo del PC, entre 0,5 y 3 veces su valor; el objeto vuelve a la mochila', async () => {
        const quote = await api().get(`/api/market/quote/${stored._id}`).set('Cookie', ashCookie);
        expect(quote.body).toMatchObject({ value: 1000, min: 500, max: 3000 });
        expect((await sell(400)).status).toBe(400);
        expect((await sell(3500)).status).toBe(400);

        const lead = (await User.findById(ash._id)).pokemons[0];
        expect((await sell(1500, lead)).body.error).toMatch(/del PC/);
        await Pokemon.updateOne({ _id: stored._id }, { heldItem: 'leftovers' });

        const res = await sell(1500);
        expect(res.status).toBe(200);
        expect(res.body.mine[0]).toMatchObject({ price: 1500, status: 'open', mine: true });
        expect((await Pokemon.findById(stored._id))).toMatchObject({ listed: true, heldItem: null });
        expect((await User.findById(ash._id)).items.get('leftovers')).toBe(1);
        expect((await sell(1500)).body.error).toMatch(/Ya está a la venta/);

        const noBadges = await createPokemon({ owner: gary, saved: true });
        expect((await sell(1000, noBadges._id, garyCookie)).status).toBe(403);
    });

    test('a la venta no se puede sacar del PC, soltar, vender al sistema, intercambiar ni dejar en la guardería', async () => {
        await sell(1500);
        const as = (path, method = 'post', body) => api()[method](path).set('Cookie', ashCookie).send(body);
        expect((await as(`/api/user/pokemons/pc/${stored._id}`, 'delete')).body.error).toMatch(/a la venta/);
        expect((await as(`/api/user/pokemons/${stored._id}`, 'delete')).body.error).toMatch(/a la venta/);
        expect((await as(`/api/user/pokemons/${stored._id}/sell`)).body.error).toMatch(/a la venta/);
        expect((await as('/api/trades', 'post', { to: 'gary', pokemonId: stored._id })).body.error).toMatch(/a la venta/);
        expect((await as('/api/daycare/deposit', 'post', { pokemonId: stored._id })).body.error).toMatch(/a la venta/);
        expect(await Pokemon.findById(stored._id)).not.toBeNull();
    });

    test('comprar: el vendedor cobra el precio menos la comisión y el pokemon cambia de dueño', async () => {
        await sell(1500);
        const market = await api().get('/api/market').set('Cookie', garyCookie);
        const offer = playerOffers(market.body)[0];
        expect(offer).toMatchObject({ seller: 'ash', price: 1500 });

        const res = await api().post(`/api/market/listings/${offer._id}/buy`).set('Cookie', garyCookie);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ bought: { name: 'rattata', price: 1500, where: 'team' }, money: 3500 });
        const [seller, buyer, pokemon] = await Promise.all([User.findById(ash._id), User.findById(gary._id), Pokemon.findById(stored._id)]);
        expect(seller.money).toBe(1350);
        expect(seller.savedPokemons).toHaveLength(0);
        expect(buyer.pokemons.map(String)).toContain(String(stored._id));
        expect(pokemon).toMatchObject({ listed: false });
        expect(String(pokemon.owner)).toBe(String(gary._id));
        expect((await Listing.findById(offer._id))).toMatchObject({ status: 'sold', earned: 1350 });

        // El vendedor ve el aviso hasta que lo marca como visto
        const sales = await api().get('/api/market/sales').set('Cookie', ashCookie);
        expect(sales.body).toEqual([expect.objectContaining({ name: 'rattata', price: 1500, earned: 1350 })]);
        await api().post('/api/market/sales/seen').set('Cookie', ashCookie);
        expect((await api().get('/api/market/sales').set('Cookie', ashCookie)).body).toEqual([]);
    });

    test('no se compra lo propio, sin dinero ni por encima del nivel máximo; si dos compran a la vez, solo uno', async () => {
        await sell(1500);
        const listing = await Listing.findOne({ seller: ash._id });
        expect((await api().post(`/api/market/listings/${listing._id}/buy`).set('Cookie', ashCookie)).body.error).toMatch(/propia/);

        await User.updateOne({ _id: gary._id }, { maxLevel: 5 });
        expect((await api().post(`/api/market/listings/${listing._id}/buy`).set('Cookie', garyCookie)).body.error).toMatch(/nivel máximo/);
        await User.updateOne({ _id: gary._id }, { maxLevel: 50, money: 100 });
        expect((await api().post(`/api/market/listings/${listing._id}/buy`).set('Cookie', garyCookie)).body.error).toMatch(/dinero/);

        const { user: misty, cookie: mistyCookie } = await userWithSession({ username: 'misty' });
        await createPokemon({ owner: misty });
        await User.updateMany({ username: { $in: ['gary', 'misty'] } }, { money: 2000, maxLevel: 50 });
        const results = await Promise.all([garyCookie, mistyCookie].map((c) => api().post(`/api/market/listings/${listing._id}/buy`).set('Cookie', c)));
        expect(results.filter((r) => r.status === 200)).toHaveLength(1);
        const moneys = (await User.find({ username: { $in: ['gary', 'misty'] } })).map((u) => u.money).sort((a, b) => a - b);
        expect(moneys).toEqual([500, 2000]);
    });

    test('retirar la oferta deja el pokemon libre; reiniciar la partida cierra las ofertas', async () => {
        await sell(1500);
        const listing = await Listing.findOne({ seller: ash._id });
        const res = await api().delete(`/api/market/listings/${listing._id}`).set('Cookie', ashCookie);
        expect(res.status).toBe(200);
        expect((await Pokemon.findById(stored._id)).listed).toBe(false);
        expect((await Listing.findById(listing._id)).status).toBe('cancelled');

        await sell(1500);
        await api().put('/api/user/reset').set('Cookie', ashCookie).send({});
        expect(await Listing.countDocuments({ seller: ash._id, status: 'open' })).toBe(0);
    });

    test('como mucho 5 a la venta a la vez', async () => {
        const extra = await Promise.all(Array.from({ length: 5 }, () => createPokemon({ owner: ash, saved: true, level: 10 })));
        for (const p of extra) expect((await sell(1000, p._id)).status).toBe(200);
        expect((await sell(1000)).body.error).toMatch(/Como mucho 5/);
    });
});

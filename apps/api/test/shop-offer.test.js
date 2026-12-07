import { describe, test, expect, afterEach } from '@jest/globals';
import { api, createUser, login, userWithSession } from './helpers/factories.js';
import { GameEvent, clearEventCache } from '../src/events.js';
import User from '../src/models/user.js';
import { dailyOffer, SPECIAL_KINDS, OFFER_MARKUP, ITEMS, endOfGameDay } from '../src/items.js';

afterEach(() => clearEventCache());

const shopOf = async (cookie) => (await api().get('/api/shop').set('Cookie', cookie)).body;
const buy = (cookie, item, quantity = 1, offer) => api().post('/api/shop/buy').set('Cookie', cookie).send({ item, quantity, offer });

describe('oferta del día', () => {
    test('la tienda tiene lo básico siempre y un solo objeto especial: la oferta, más cara', async () => {
        const { cookie } = await userWithSession();
        const catalog = await shopOf(cookie);
        const specials = catalog.filter((item) => SPECIAL_KINDS.includes(item.kind));
        expect(specials).toHaveLength(1);
        const [offer] = specials;
        expect(catalog[0].key).toBe(offer.key);
        expect(offer.offer).toMatchObject({ source: 'daily', limit: 1, bought: 0 });
        expect(new Date(offer.offer.until).getTime()).toBe(endOfGameDay().getTime());
        expect(offer.price).toBeGreaterThanOrEqual(ITEMS[offer.key].price * OFFER_MARKUP);
        expect(catalog.some((item) => item.key === 'potion')).toBe(true);
        expect(catalog.some((item) => item.key === 'poke-ball')).toBe(true);
    });

    test('se compra una vez al día y al precio de oferta; los demás especiales no se venden', async () => {
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { money: 100000 });
        const offer = dailyOffer();

        expect((await buy(cookie, offer.key, 2)).status).toBe(400);
        const ok = await buy(cookie, offer.key);
        expect(ok.status).toBe(200);
        expect(ok.body.items[offer.key]).toBe(1);
        expect(ok.body.money).toBe(100000 - offer.price);
        expect((await shopOf(cookie))[0].offer.bought).toBe(1);
        expect((await buy(cookie, offer.key)).status).toBe(409);

        const other = Object.keys(ITEMS).find((key) => SPECIAL_KINDS.includes(ITEMS[key].kind) && !ITEMS[key].notForSale && key !== offer.key);
        const refused = await buy(cookie, other);
        expect(refused.status).toBe(409);
        expect(refused.body.error).toMatch(/oferta/);
    });

    test('es la misma todo el día, cambia de un día a otro y casi siempre es una MT', () => {
        expect(dailyOffer('2026-12-04').key).toBe(dailyOffer('2026-12-04').key);
        const offers = Array.from({ length: 365 }, (_, i) => dailyOffer(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)));
        const tms = offers.filter((o) => o.kind === 'tm').length;
        expect(tms / offers.length).toBeGreaterThan(0.45);
        expect(tms / offers.length).toBeLessThan(0.75);
        expect(new Set(offers.map((o) => o.key)).size).toBeGreaterThan(20);
        // Solo objetos que se pueden vender (las MT de gimnasio no salen)
        expect(offers.every((o) => !ITEMS[o.key].notForSale)).toBe(true);
    });

    test('no repite el mismo objeto muchos días seguidos', () => {
        // Antes, fechas seguidas daban casi el mismo número: la Piedra Fuego salía 12 días seguidos
        const keys = Array.from({ length: 730 }, (_, i) => dailyOffer(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)).key);
        let streak = 1;
        let longest = 1;
        let repeats = 0;
        for (let i = 1; i < keys.length; i++) {
            streak = keys[i] === keys[i - 1] ? streak + 1 : 1;
            if (streak > 1) repeats += 1;
            longest = Math.max(longest, streak);
        }
        expect(longest).toBeLessThanOrEqual(3);
        expect(repeats / keys.length).toBeLessThan(0.08);
    });

    test('el día del juego acaba a medianoche en Madrid', () => {
        // 5 dic 2026, 22:30 en Madrid (21:30 UTC) -> acaba a las 23:00 UTC
        expect(endOfGameDay(new Date('2026-12-05T21:30:00Z')).toISOString()).toBe('2026-12-05T23:00:00.000Z');
    });
});

describe('productos estrella de los eventos', () => {
    const hour = 60 * 60 * 1000;
    const event = (shopItems, { start = -hour, end = 48 * hour } = {}) => GameEvent.create({
        name: 'Feria', start: new Date(Date.now() + start), end: new Date(Date.now() + end), shopItems,
    });

    test('se venden mientras dura el evento, a su precio y con su límite', async () => {
        await event([{ item: 'tm-thunderbolt', price: 20000, limit: 2 }, { item: 'potion', price: 100, limit: 0 }]);
        const { user, cookie } = await userWithSession();
        await User.updateOne({ _id: user._id }, { money: 100000 });

        const catalog = await shopOf(cookie);
        const tm = catalog.find((i) => i.key === 'tm-thunderbolt');
        expect(tm).toMatchObject({ price: 20000, offer: { source: 'event', event: 'Feria', limit: 2, bought: 0, regularPrice: null } });
        // La poción sigue en lo de siempre, y además rebajada en el evento
        const potions = catalog.filter((i) => i.key === 'potion');
        expect(potions).toHaveLength(2);
        expect(potions[0].offer).toMatchObject({ regularPrice: ITEMS.potion.price, limit: 0 });
        expect(potions[1].offer).toBeUndefined();

        // Una MT de gimnasio: sin la oferta no se vende
        expect((await buy(cookie, 'tm-thunderbolt')).status).toBe(409);
        expect((await buy(cookie, 'tm-thunderbolt', 3, tm.offer.id)).status).toBe(400);
        const ok = await buy(cookie, 'tm-thunderbolt', 2, tm.offer.id);
        expect(ok.status).toBe(200);
        expect(ok.body.money).toBe(100000 - 40000);
        expect((await buy(cookie, 'tm-thunderbolt', 1, tm.offer.id)).status).toBe(409);

        // Sin límite y al precio del evento; sin la oferta, al de siempre
        expect((await buy(cookie, 'potion', 10, potions[0].offer.id)).body.money).toBe(60000 - 1000);
        expect((await buy(cookie, 'potion', 1)).body.money).toBe(59000 - ITEMS.potion.price);
        // Una oferta que no existe o ya ha terminado
        expect((await buy(cookie, 'potion', 1, 'event:000000000000000000000000:potion')).body.error).toMatch(/terminado/);
    });

    test('los eventos que no han empezado o ya acabaron no venden nada', async () => {
        await event([{ item: 'tm-earthquake', price: 9000 }], { start: hour, end: 2 * hour });
        await event([{ item: 'tm-psychic', price: 9000 }], { start: -2 * hour, end: -hour });
        const { cookie } = await userWithSession();
        const keys = (await shopOf(cookie)).map((i) => i.key);
        expect(keys).not.toContain('tm-earthquake');
        expect(keys).not.toContain('tm-psychic');
    });

    test('el panel valida los productos del evento y el mapa los anuncia', async () => {
        await createUser({ username: 'oak', role: 'admin' });
        const adminCookie = await login('oak');
        const create = (shopItems) => api().post('/api/admin/events').set('Cookie', adminCookie).send({
            name: 'Rebajas', start: new Date(Date.now() - hour).toISOString(), end: new Date(Date.now() + hour).toISOString(), shopItems,
        });
        expect((await create([{ item: 'no-existe', price: 10 }])).status).toBe(400);
        expect((await create([{ item: 'potion', price: 0 }])).status).toBe(400);
        expect((await create([{ item: 'potion', price: 10, limit: -1 }])).status).toBe(400);
        expect((await create([{ item: 'potion', price: 10 }, { item: 'potion', price: 20 }])).status).toBe(400);
        expect((await create([{ item: 'master-ball', price: 99999, limit: 1 }])).status).toBe(201);

        const { cookie } = await userWithSession();
        const events = (await api().get('/api/game/events').set('Cookie', cookie)).body;
        expect(events[0].shopItems).toEqual([{ item: 'master-ball', name: 'Master Ball' }]);
    });
});

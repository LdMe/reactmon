import { describe, test, expect } from '@jest/globals';
import { api, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import { dailyOffer, SPECIAL_KINDS, OFFER_MARKUP, ITEMS } from '../src/items.js';

const shopOf = async (cookie) => (await api().get('/api/shop').set('Cookie', cookie)).body;
const buy = (cookie, item, quantity = 1) => api().post('/api/shop/buy').set('Cookie', cookie).send({ item, quantity });

describe('oferta del día', () => {
    test('la tienda tiene lo básico siempre y un solo objeto especial: la oferta, más cara', async () => {
        const { cookie } = await userWithSession();
        const catalog = await shopOf(cookie);
        const specials = catalog.filter((item) => SPECIAL_KINDS.includes(item.kind));
        expect(specials).toHaveLength(1);
        const [offer] = specials;
        expect(catalog[0].key).toBe(offer.key);
        expect(offer.offer).toEqual({ bought: false });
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
        expect((await shopOf(cookie))[0].offer).toEqual({ bought: true });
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
});

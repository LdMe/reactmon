import { describe, test, expect } from '@jest/globals';
import { api, createUser, login } from './helpers/factories.js';
import User from '../src/models/user.js';
import EconomyDay from '../src/models/economyDay.js';
import { addMoney, dayKey } from '../src/economy.js';

/** Libro de cuentas de la economía y su panel. */

const today = async (user) => EconomyDay.findOne({ user: user._id, day: dayKey() }).lean();

describe('libro de cuentas', () => {
    test('el dinero inicial se apunta al crear el usuario', async () => {
        const ash = await createUser({ username: 'ash' });
        const row = await today(ash);
        expect(row.earned.start).toBe(ash.money);
    });

    test('addMoney apunta ganancias y gastos por origen al guardar', async () => {
        const created = await createUser({ username: 'misty' });
        const user = await User.findById(created._id);
        addMoney(user, 120, 'battle');
        addMoney(user, 30, 'battle');
        addMoney(user, -50, 'shop');
        await user.save();
        const row = await today(user);
        expect(row.earned.battle).toBe(150);
        expect(row.spent.shop).toBe(50);
    });

    test('lo que cambia sin origen se apunta como "otros"', async () => {
        const created = await createUser({ username: 'brock' });
        const user = await User.findById(created._id);
        user.money += 77;
        await user.save();
        expect((await today(user)).earned.other).toBe(77);
        // Guardar otra vez sin cambios no apunta nada más
        await user.save();
        expect((await today(user)).earned.other).toBe(77);
    });
});

describe('panel de economía', () => {
    test('solo administradores; totales, origen, serie y jugadores', async () => {
        await createUser({ username: 'oak', role: 'admin' });
        const created = await createUser({ username: 'gary' });
        const user = await User.findById(created._id);
        addMoney(user, 500, 'gym');
        addMoney(user, -200, 'style');
        await user.save();

        const cookie = await login('gary');
        expect((await api().get('/api/admin/economy').set('Cookie', cookie)).status).toBe(403);

        const res = await api().get('/api/admin/economy?days=7').set('Cookie', await login('oak'));
        expect(res.status).toBe(200);
        expect(res.body.days).toBe(7);
        expect(res.body.series).toHaveLength(7);
        expect(res.body.sources).toContainEqual(expect.objectContaining({ key: 'gym', earned: 500 }));
        expect(res.body.sources).toContainEqual(expect.objectContaining({ key: 'style', spent: 200 }));
        const gary = res.body.players.find((p) => p.username === 'gary');
        expect(gary).toMatchObject({ spent: 200, money: user.money });
        expect(gary.earned).toBeGreaterThanOrEqual(500);
        expect(res.body.supply.total).toBeGreaterThanOrEqual(user.money);
        expect(res.body.richest[0].money).toBeGreaterThanOrEqual(user.money);
    });
});

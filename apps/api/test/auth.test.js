import { describe, test, expect } from '@jest/globals';
import { api, createUser, login } from './helpers/factories.js';

describe('auth', () => {
    test('registro y login devuelven la cookie de sesión', async () => {
        const reg = await api().post('/api/user/register')
            .send({ username: 'misty', password: 'staryu1234', passwordConfirm: 'staryu1234' });
        expect(reg.status).toBe(200);

        const cookie = await login('misty', 'staryu1234');
        expect(cookie).toMatch(/^token=/);
    });

    test('rutas protegidas: 401 sin cookie, 200 con cookie', async () => {
        await createUser();
        const sinCookie = await api().get('/api/user/pokemons');
        expect(sinCookie.status).toBe(401);

        const cookie = await login();
        const conCookie = await api().get('/api/user/pokemons').set('Cookie', cookie);
        expect(conCookie.status).toBe(200);
        expect(conCookie.body).toEqual([]);
    });
});

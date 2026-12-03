import { describe, test, expect } from '@jest/globals';
import { api, createUser, login } from './helpers/factories.js';
import { SignJWT } from 'jose';
import { signToken, verifyToken } from '../src/utils/jwt.js';

const tokenOf = (setCookie = []) => [].concat(setCookie).find((c) => c.startsWith('token='));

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

    test('la sesión dura un día', async () => {
        await createUser();
        const res = await api().post('/api/user/login').send({ username: 'ash', password: 'pikachu123' });
        const cookie = tokenOf(res.headers['set-cookie']);
        expect(cookie).toMatch(/Max-Age=86400/);
        const payload = await verifyToken(cookie.split(';')[0].slice('token='.length));
        expect(payload.exp - payload.iat).toBe(86400);
    });

    test('cada acción renueva la sesión si el token ya tiene un rato', async () => {
        const user = await createUser();
        const claims = { username: user.username, id: String(user._id), role: user.role };
        // Token firmado hace 20 minutos: se renueva
        const now = Math.floor(Date.now() / 1000);
        const old = await new SignJWT(claims).setProtectedHeader({ alg: 'HS256' })
            .setIssuedAt(now - 20 * 60).setExpirationTime(now + 60 * 60)
            .sign(new TextEncoder().encode(process.env.JWT_SECRET));
        const renewed = await api().get('/api/user/pokemons').set('Cookie', `token=${old}`);
        expect(renewed.status).toBe(200);
        const cookie = tokenOf(renewed.headers['set-cookie']);
        expect(cookie).toMatch(/Max-Age=86400/);
        const payload = await verifyToken(cookie.split(';')[0].slice('token='.length));
        expect(payload.username).toBe(user.username);
        expect(payload.exp * 1000).toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000);

        // Token recién firmado: no hace falta otro
        const fresh = await signToken(claims, '24h');
        const same = await api().get('/api/user/pokemons').set('Cookie', `token=${fresh}`);
        expect(tokenOf(same.headers['set-cookie'])).toBeUndefined();
    });
});

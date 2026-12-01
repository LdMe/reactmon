import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { api, createPokemon, createUser, login, userWithSession } from './helpers/factories.js';
import Pokemon from '../src/models/pokemon.js';
import User from '../src/models/user.js';
import Zone from '../src/models/templates/zone.js';
import Gym from '../src/models/gym.js';

/** Enemigo generado para `user` (como hace /fetch/random). */
const createEnemy = async (user, opts = {}) => {
    const { origin = 'wild', ...rest } = opts;
    const enemy = await createPokemon(rest);
    enemy.origin = origin;
    await enemy.save();
    await User.updateOne({ _id: user._id }, { $push: { enemies: enemy._id } });
    return enemy;
};

afterEach(() => {
    jest.restoreAllMocks();
});

describe('pokemon de otros usuarios', () => {
    let ash, cookie, garyPokemon;

    beforeEach(async () => {
        ({ user: ash, cookie } = await userWithSession());
        await createPokemon({ owner: ash });
        const gary = await createUser({ username: 'gary' });
        garyPokemon = await createPokemon({ owner: gary, name: 'eevee', id: 133 });
    });

    test('no se puede robar un pokemon ajeno con POST /user/pokemons', async () => {
        const res = await api().post('/api/user/pokemons').set('Cookie', cookie).send({ pokemon: String(garyPokemon._id) });
        expect(res.status).toBeGreaterThanOrEqual(400);
        const stillGary = await Pokemon.findById(garyPokemon._id);
        expect(String(stillGary.owner)).not.toBe(String(ash._id));
    });

    test('PUT /user/pokemons (editar pokemon a mano) ya no existe', async () => {
        const res = await api().put('/api/user/pokemons').set('Cookie', cookie)
            .send([{ _id: String(garyPokemon._id), level: 100 }]);
        expect(res.status).toBe(404);
        expect((await Pokemon.findById(garyPokemon._id)).level).toBe(5);
    });

    test('PvP: se puede atacar al equipo de otro jugador solo si está conectado', async () => {
        const [mine] = (await User.findById(ash._id)).pokemons;
        const send = () => api().post('/api/pokemon/attack').set('Cookie', cookie)
            .send({ pokemon1: String(mine), pokemon2: String(garyPokemon._id) });
        expect((await send()).status).toBe(403);

        await User.updateOne({ username: 'gary' }, { isConnected: true });
        expect((await send()).status).toBe(200);

        // pero no en sentido contrario (atacar con el pokemon del rival)
        const reves = await api().post('/api/pokemon/attack').set('Cookie', cookie)
            .send({ pokemon1: String(garyPokemon._id), pokemon2: String(mine) });
        expect(reves.status).toBe(403);
    });

    test('no se puede atacar a un pokemon de otro jugador desconectado', async () => {
        const [mine] = (await User.findById(ash._id)).pokemons;
        const res = await api().post('/api/pokemon/attack').set('Cookie', cookie)
            .send({ pokemon1: String(mine), pokemon2: String(garyPokemon._id) });
        expect(res.status).toBe(403);
    });

    test('no se puede subir de nivel un pokemon ajeno', async () => {
        await createEnemy(ash, { hp: 0, level: 50 });
        const res = await api().put('/api/pokemon/level').set('Cookie', cookie).send({ pokemon: String(garyPokemon._id) });
        expect(res.status).toBe(403);
    });
});

describe('inicial', () => {
    test('solo uno de los tres iniciales y solo con la cuenta vacía', async () => {
        const { user, cookie } = await userWithSession();
        const mewtwo = await api().post('/api/user/pokemons').set('Cookie', cookie).send({ pokemon: 150 });
        expect(mewtwo.status).toBe(400);

        await createPokemon({ owner: user });
        const segundo = await api().post('/api/user/pokemons').set('Cookie', cookie).send({ pokemon: 1 });
        expect(segundo.status).toBe(409);
    });
});

describe('combate', () => {
    let ash, cookie, mine;

    beforeEach(async () => {
        ({ user: ash, cookie } = await userWithSession());
        mine = await createPokemon({ owner: ash, level: 5 });
    });

    test('ataque entre mi pokemon y mi rival, en los dos sentidos', async () => {
        const enemy = await createEnemy(ash);
        const ida = await api().post('/api/pokemon/attack').set('Cookie', cookie)
            .send({ pokemon1: String(mine._id), pokemon2: String(enemy._id) });
        expect(ida.status).toBe(200);
        expect(ida.body.defender.hp).toBeLessThan(enemy.hp);

        const vuelta = await api().post('/api/pokemon/attack').set('Cookie', cookie)
            .send({ pokemon1: String(enemy._id), pokemon2: String(mine._id) });
        expect(vuelta.status).toBe(200);
    });

    test('no se sube de nivel sin derrotar a nadie', async () => {
        await createEnemy(ash, { level: 50 }); // vivo
        const res = await api().put('/api/pokemon/level').set('Cookie', cookie).send({ pokemon: String(mine._id) });
        expect(res.status).toBe(409);
        expect((await Pokemon.findById(mine._id)).level).toBe(5);
    });

    test('salvaje derrotado de más nivel: +1 nivel y el rival se consume', async () => {
        const enemy = await createEnemy(ash, { hp: 0, level: 6 });
        const res = await api().put('/api/pokemon/level').set('Cookie', cookie).send({ pokemon: String(mine._id) });
        expect(res.status).toBe(200);
        expect(res.body.level).toBe(6);
        expect(await Pokemon.findById(enemy._id)).toBeNull();

        const otraVez = await api().put('/api/pokemon/level').set('Cookie', cookie).send({ pokemon: String(mine._id) });
        expect(otraVez.status).toBe(409);
    });

    test('salvaje derrotado de menos nivel no da nivel; entrenador sí', async () => {
        await createEnemy(ash, { hp: 0, level: 3 });
        const salvaje = await api().put('/api/pokemon/level').set('Cookie', cookie).send({ pokemon: String(mine._id) });
        expect(salvaje.status).toBe(409);

        await createEnemy(ash, { hp: 0, level: 3, origin: 'trainer' });
        const entrenador = await api().put('/api/pokemon/level').set('Cookie', cookie).send({ pokemon: String(mine._id) });
        expect(entrenador.status).toBe(200);
        expect(entrenador.body.level).toBe(6);
    });

    test('captura: decide el servidor y solo con salvajes propios', async () => {
        const ajeno = await createPokemon({});
        ajeno.origin = 'wild'; await ajeno.save();
        const res1 = await api().post('/api/pokemon/capture').set('Cookie', cookie).send({ pokemon: String(ajeno._id) });
        expect(res1.status).toBe(403);

        const deEntrenador = await createEnemy(ash, { origin: 'trainer' });
        const res2 = await api().post('/api/pokemon/capture').set('Cookie', cookie).send({ pokemon: String(deEntrenador._id) });
        expect(res2.status).toBe(403);

        const salvaje = await createEnemy(ash);
        jest.spyOn(Math, 'random').mockReturnValue(0.99); // vida llena: probabilidad 0,05
        const falla = await api().post('/api/pokemon/capture').set('Cookie', cookie).send({ pokemon: String(salvaje._id) });
        expect(falla.body).toEqual({ captured: false });

        Math.random.mockReturnValue(0);
        const ok = await api().post('/api/pokemon/capture').set('Cookie', cookie).send({ pokemon: String(salvaje._id) });
        expect(ok.body.captured).toBe(true);
        expect(String((await Pokemon.findById(salvaje._id)).owner)).toBe(String(ash._id));
        const user = await User.findById(ash._id);
        expect(user.pokemons.map(String)).toContain(String(salvaje._id));
        expect(user.enemies.map(String)).not.toContain(String(salvaje._id));
    });
});

describe('zonas y gimnasios', () => {
    let ash, cookie, gym;

    beforeEach(async () => {
        ({ user: ash, cookie } = await userWithSession());
        await createPokemon({ owner: ash });
        gym = await Gym.create({ name: 'Gimnasio Llanura', maxLevel: 10, trainers: [] });
        const hardGym = await Gym.create({ name: 'Gimnasio Cueva', maxLevel: 40, trainers: [] });
        await Zone.create({ name: 'Llanuras Doradas', habitat: 'grassland', gym: gym._id });
        await Zone.create({ name: 'Gruta Cristalina', habitat: 'cave', gym: hardGym._id });
    });

    test('no se puede entrar en una zona bloqueada', async () => {
        const res = await api().put('/api/user/zone').set('Cookie', cookie).send({ zone: 'Gruta Cristalina' });
        expect(res.status).toBe(403);
        expect((await User.findById(ash._id)).zone).toBe('Llanuras Doradas');
    });

    test('PUT /user/maxlevel ya no existe', async () => {
        const res = await api().put('/api/user/maxlevel').set('Cookie', cookie).send({ maxLevel: 100 });
        expect(res.status).toBe(404);
    });

    test('completar gimnasio: solo el de la zona actual', async () => {
        const otro = await Gym.findOne({ name: 'Gimnasio Cueva' });
        const mal = await api().put('/api/user/gym/complete').set('Cookie', cookie).send({ gymId: String(otro._id) });
        expect(mal.status).toBe(403);

        const bien = await api().put('/api/user/gym/complete').set('Cookie', cookie).send({ gymId: String(gym._id) });
        expect(bien.status).toBe(200);
        expect(bien.body.maxLevel).toBe(20);
    });

    test('el gimnasio solo genera los pokemon que tiene definidos', async () => {
        await Gym.updateOne({ _id: gym._id }, { trainers: [{ name: 'Brock', pokemons: [{ id: '74', name: 'geodude', level: 12 }] }] });
        const res = await api().get('/api/pokemon/fetch/150').query({ level: 70, trainer: true, save: true }).set('Cookie', cookie);
        expect(res.status).toBe(403);
    });
});

describe('reset (Iron Man)', () => {
    test('borra equipo, PC y rivales en una sola operación', async () => {
        const { user, cookie } = await userWithSession();
        const a = await createPokemon({ owner: user });
        const b = await createPokemon({ owner: user, saved: true });
        const res = await api().put('/api/user/reset').set('Cookie', cookie);
        expect(res.status).toBe(200);
        const after = await User.findById(user._id);
        expect(after.pokemons).toHaveLength(0);
        expect(after.savedPokemons).toHaveLength(0);
        expect(after.maxLevel).toBe(10);
        expect(await Pokemon.countDocuments({ _id: { $in: [a._id, b._id] } })).toBe(0);
    });
});

describe('auth', () => {
    test('el registro no devuelve el hash y valida la contraseña', async () => {
        const corta = await api().post('/api/user/register').send({ username: 'brock', password: '123', passwordConfirm: '123' });
        expect(corta.status).toBe(400);
        const ok = await api().post('/api/user/register').send({ username: 'brock', password: 'onix12345', passwordConfirm: 'onix12345' });
        expect(ok.status).toBe(200);
        expect(ok.body.password).toBeUndefined();
    });

    test('mismo error para usuario inexistente y contraseña incorrecta', async () => {
        await createUser();
        const noExiste = await api().post('/api/user/login').send({ username: 'nadie', password: 'x' });
        const malPass = await api().post('/api/user/login').send({ username: 'ash', password: 'mal' });
        expect(noExiste.status).toBe(401);
        expect(malPass.status).toBe(401);
        expect(noExiste.body).toEqual(malPass.body);
    });

    test('la sesión funciona aunque haya otras cookies', async () => {
        await createUser();
        const cookie = await login();
        const res = await api().get('/api/user/pokemons').set('Cookie', `_ga=GA1.2.3; ${cookie}; theme=dark`);
        expect(res.status).toBe(200);
    });

    test('/admin/users: 403 para usuarios normales y nunca devuelve contraseñas', async () => {
        const { cookie } = await userWithSession();
        expect((await api().get('/api/admin/users').set('Cookie', cookie)).status).toBe(403);

        await createUser({ username: 'oak', role: 'admin' });
        const adminCookie = await login('oak');
        const res = await api().get('/api/admin/users').set('Cookie', adminCookie);
        expect(res.status).toBe(200);
        expect(res.body.every((u) => u.password === undefined)).toBe(true);
    });
});


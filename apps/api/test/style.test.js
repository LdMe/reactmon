import { describe, test, expect, beforeEach } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import User from '../src/models/user.js';
import Gym from '../src/models/gym.js';
import { trainerSprite, featuredAppearance } from '../src/style.js';
import { APPEARANCES } from '../content/appearances.js';
import { rollPack } from '../src/packs.js';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const get = (cookie) => api().get('/api/style').set('Cookie', cookie);
const byKey = (body) => Object.fromEntries(body.appearances.map((a) => [a.key, a]));

describe('armario', () => {
    let user, cookie;
    beforeEach(async () => {
        ({ user, cookie } = await userWithSession());
        await User.updateOne({ _id: user._id }, { money: 30000 });
    });

    test('los iniciales son gratis; los demás se compran por rareza; los premios no se venden', async () => {
        const res = await get(cookie);
        const all = byKey(res.body);
        expect(all.red).toMatchObject({ owned: true, rarity: 'starter' });
        expect(all.youngster).toMatchObject({ owned: false, price: 5000 });
        expect(all.acetrainer).toMatchObject({ owned: false, price: 25000 });
        expect(all.cynthia).toMatchObject({ owned: false, price: null, unlock: 'Gana la Liga de Auria' });
        // Los de personajes del juego no salen en el armario
        expect(all.cyrus).toBeUndefined();

        const bought = await api().post('/api/style/buy').set('Cookie', cookie).send({ kind: 'appearance', key: 'youngster' });
        expect(bought.status).toBe(200);
        expect(byKey(bought.body).youngster.owned).toBe(true);
        expect((await User.findById(user._id)).money).toBe(25000);
        expect((await api().post('/api/style/buy').set('Cookie', cookie).send({ kind: 'appearance', key: 'youngster' })).status).toBe(409);
        expect((await api().post('/api/style/buy').set('Cookie', cookie).send({ kind: 'appearance', key: 'cynthia' })).body.error).toMatch(/premio/);
        expect((await api().post('/api/style/buy').set('Cookie', cookie).send({ kind: 'appearance', key: 'veteran' })).body.error).toMatch(/dinero/);
    });

    test('solo te puedes poner lo que tienes; el aspecto se ve en la clasificación', async () => {
        expect((await api().put('/api/style').set('Cookie', cookie).send({ appearance: 'acetrainer' })).status).toBe(409);
        const res = await api().put('/api/style').set('Cookie', cookie).send({ appearance: 'dawn', title: 'novato' });
        expect(res.body).toMatchObject({ appearance: 'dawn', title: 'novato' });
        expect((await api().put('/api/style').set('Cookie', cookie).send({ title: 'campeon' })).status).toBe(409);

        const players = await api().get('/api/style/players?u=ash,nadie').set('Cookie', cookie);
        expect(players.body).toEqual({ ash: { appearance: 'dawn', title: 'Novato' } });
    });

    test('los premios y logros se ganan con el progreso, aunque fuera de antes', async () => {
        const gym = await Gym.create({ name: 'Gimnasio Pradera', leader: 'Trigo' });
        await Gym.create({ name: 'Gimnasio Enramada', leader: 'Hiedra', sprite: 'nessa' });
        await User.updateOne({ _id: user._id }, { badges: [{ gym: gym._id, name: gym.name }], championships: 1 });
        const all = byKey((await get(cookie)).body);
        // Trigo -> cheren por su nombre; Hiedra lleva otro sprite elegido en el panel
        expect(all.cheren.owned).toBe(true);
        expect(all.nessa).toMatchObject({ owned: false, unlock: 'Gana la medalla del Gimnasio Enramada' });
        expect(all.cynthia.owned).toBe(true);
        // Premios de gimnasios que no existen: no se enseñan
        expect(all.candice).toBeUndefined();
        const titles = Object.fromEntries((await get(cookie)).body.titles.map((t) => [t.key, t]));
        expect(titles.campeon.owned).toBe(true);
        expect(titles.medallas.owned).toBe(false);
    });

    test('el destacado del día sale más barato', async () => {
        const featured = featuredAppearance();
        expect(['rare', 'epic']).toContain(APPEARANCES[featured.key].rarity);
        await User.updateOne({ _id: user._id }, { money: featured.price });
        const res = await api().post('/api/style/buy').set('Cookie', cookie).send({ kind: 'appearance', key: featured.key });
        expect(res.status).toBe(200);
        expect((await User.findById(user._id)).money).toBe(0);
    });

    test('reiniciar la partida quita lo comprado y conserva un aspecto inicial', async () => {
        await createPokemon({ owner: user });
        await User.updateOne({ _id: user._id }, { wardrobe: ['youngster'], titles: ['aventurero'], appearance: 'dawn', title: 'aventurero' });
        await api().put('/api/user/reset').set('Cookie', cookie).send({});
        const fresh = await User.findById(user._id);
        expect(fresh).toMatchObject({ appearance: 'dawn', title: null });
        expect(fresh.wardrobe).toHaveLength(0);
    });
});

describe('sprites de los personajes', () => {
    test('por título, rival, líder y Equipo Ocaso', () => {
        expect(trainerSprite('Pescador Tomás')).toBe('fisherman');
        expect(trainerSprite('Domador de dragones Elio')).toBe('dragontamer');
        expect(trainerSprite('Álex')).toBe('silver');
        expect(trainerSprite('Trigo')).toBe('cheren');
        expect(trainerSprite('Umbra, jefe de Ocaso')).toBe('cyrus');
        expect(trainerSprite('Científica de Ocaso')).toBe('scientistf');
        expect(['galacticgrunt', 'galacticgruntf']).toContain(trainerSprite('Recluta de Ocaso', { seed: 'x' }));
        expect(trainerSprite('Alguien raro')).toBe('acetrainer');
    });

    test('todos los sprites que se usan están en el catálogo (y se descargan)', () => {
        const names = ['Pescador Tomás', 'Joven Dani', 'Granjera Lola', 'Buceadora Mar', 'Médium Luna', 'Psíquica Lucía', 'Ornitóloga Irene',
            'Grajo, administrador de Ocaso', 'Sílex, exadministradora de Ocaso', 'Marga, administradora de Ocaso', 'Cobalto, administrador de Ocaso',
            'Noa', 'Bruma', 'Vera', 'Campeona Aurora', 'Veterano Iker'];
        for (const name of names) expect(APPEARANCES[trainerSprite(name)]).toBeTruthy();
    });
});

describe('aspectos en sobres', () => {
    test('un sobre puede traer un aspecto de su rareza; si ya lo tiene, la mitad de su precio', async () => {
        const { user } = await userWithSession();
        const fresh = await User.findById(user._id);
        const pack = { tier: 'common', money: { min: 0, max: 0 }, draws: { min: 0, max: 0 }, prizes: [], appearance: { chance: 100 } };
        const first = await rollPack(pack, fresh, { random: () => 0 });
        const card = first.find((c) => c.kind === 'appearance');
        expect(APPEARANCES[card.key].rarity).toBe('common');
        expect(fresh.wardrobe).toContain(card.key);
        const again = await rollPack(pack, fresh, { random: () => 0 });
        expect(again.find((c) => c.kind === 'appearance').converted).toBe(2500);
    });
});

describe('imágenes', () => {
    test('cada aspecto del catálogo tiene su sprite descargado (npm run fetch-trainers)', () => {
        const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/public/trainers');
        const missing = Object.keys(APPEARANCES).filter((key) => !existsSync(path.join(dir, `${key}.png`)));
        expect(missing).toEqual([]);
    });
});

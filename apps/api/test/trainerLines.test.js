import { describe, test, expect } from '@jest/globals';
import { api, createUser, login } from './helpers/factories.js';
import { pickLines, typeKeyFor, withOwnLines, trainerFullName, namesForTitle } from '../src/trainerLines.js';
import { trainerSprite } from '../src/style.js';
import { TRAINER_TYPES, defaultNames } from '../content/trainerLines.js';

describe('tipos y frases', () => {
    test('el tipo sale del título más largo con el que empieza el nombre', () => {
        expect(typeKeyFor('Pescador Tomás')).toBe('pescador');
        expect(typeKeyFor('Domador de dragones Elio')).toBe('dragones');
        expect(typeKeyFor('Domadora Nerea')).toBe('domador');
        expect(typeKeyFor('Excursionista Rosa')).toBe('montanero');
        expect(typeKeyFor('Alguien')).toBeNull();
    });

    test('una frase al azar de cada lista, con el nombre del jugador', () => {
        const lines = pickLines('Joven Dani', { random: () => 0 });
        expect(lines).toEqual({ intro: TRAINER_TYPES.joven.intro[0], win: TRAINER_TYPES.joven.win[0], lose: TRAINER_TYPES.joven.lose[0] });
        // Sin tipo: el genérico; {jugador} se cambia por el nombre
        const generic = pickLines('Alguien', { user: { username: 'ash' }, random: () => 0.45 });
        expect(generic.intro).toBe(TRAINER_TYPES.entrenador.intro[4].replace('{jugador}', 'ash'));
        expect(generic.intro).toContain('ash');
    });

    test('las frases propias mandan; las que faltan, del tipo', () => {
        const lines = withOwnLines({ intro: 'Hola, {jugador}', lose: '' }, 'Karateka Kai', { user: { username: 'ash' }, random: () => 0 });
        expect(lines).toEqual({ intro: 'Hola, ash', win: TRAINER_TYPES.karateka.win[0], lose: TRAINER_TYPES.karateka.lose[0] });
    });

    test('las frases no nombran especies (los entrenadores salen en todas las regiones)', async () => {
        const { RIVALS } = await import('../content/rivals.js');
        const { REGION_CONTENT } = await import('../content/index.js');
        // Especies que salen en el contenido (las de 4 letras o menos chocan con palabras: "abra"...)
        const species = new Set([
            ...Object.values(RIVALS).flatMap((r) => [r.companions, ...Object.values(r.companionsByRegion || {})].flat(2).filter((x) => typeof x === 'string')),
            ...Object.values(REGION_CONTENT).flatMap((c) => c.zones.flatMap((z) => [...(z.species || z.pokemon_species || []), ...(z.trainers || []).flatMap((t) => t.species || [])])),
            'rattata', 'caterpie', 'metapod', 'pidgey', 'magikarp', 'geodude', 'gastly', 'dratini',
        ].map((n) => String(n?.name ?? n).toLowerCase()).filter((n) => n.length > 4));
        const pattern = new RegExp(`\\b(${[...species].join('|')})\\b`, 'i');
        for (const [key, type] of Object.entries(TRAINER_TYPES)) {
            for (const kind of ['intro', 'win', 'lose']) {
                for (const line of type[kind]) expect([key, line, pattern.test(line)]).toEqual([key, line, false]);
            }
        }
    });

    test('cada tipo predefinido tiene al menos 10 frases por lista y un sprite del catálogo', async () => {
        const { APPEARANCES } = await import('../content/appearances.js');
        for (const [key, type] of Object.entries(TRAINER_TYPES)) {
            for (const kind of ['intro', 'win', 'lose']) expect([key, kind, type[kind].length >= 10]).toEqual([key, kind, true]);
            expect([key, Boolean(APPEARANCES[type.sprite])]).toEqual([key, true]);
        }
    });
});

describe('nombres', () => {
    test('uno al azar de los de la zona (separados por comas) o, si no hay, de los de su título', () => {
        expect(trainerFullName('Pescador', 'Tomás, Jon, Iker', () => 0.5)).toBe('Pescador Jon');
        expect(trainerFullName('Pescador', 'Tomás', () => 0.9)).toBe('Pescador Tomás');
        const pool = namesForTitle('Pescadora');
        expect(pool).toEqual(defaultNames('Pescadora'));
        expect(trainerFullName('Pescadora', '', () => 0)).toBe(`Pescadora ${pool[0]}`);
        // Títulos de chica con nombres de chica, y distintos de los de chico
        expect(defaultNames('Pescadora').some((n) => defaultNames('Pescador').includes(n))).toBe(false);
        expect(defaultNames('Pescador')).toHaveLength(10);
    });
});

describe('panel', () => {
    test('crear un tipo, cambiar uno predefinido y deshacerlo', async () => {
        await createUser({ username: 'oak', role: 'admin' });
        const admin = await login('oak');
        const as = (method, path, body) => api()[method](`/api/admin${path}`).set('Cookie', admin).send(body);

        const Zone = (await import('../src/models/templates/zone.js')).default;
        await Zone.create({ name: 'Costa', trainers: [{ title: 'Pescador', name: 'Tomás', species: ['magikarp'] }] });
        const list = await as('get', '/trainer-types');
        expect(list.body.find((t) => t.key === 'pescador').usedBy).toEqual([{ name: 'Pescador Tomás', where: 'Costa' }]);

        const created = await as('post', '/trainer-types', {
            name: 'Bailarina', titles: 'Bailarina, Bailarín', sprite: 'idol',
            intro: '¡A bailar!\n¡Un, dos, tres!', win: ['¡Bravo!'], lose: ['Me he tropezado...'],
        });
        expect(created.status).toBe(201);
        expect(created.body.key).toBe('bailarina');
        expect(pickLines('Bailarina Ana', { random: () => 0 })).toEqual({ intro: '¡A bailar!', win: '¡Bravo!', lose: 'Me he tropezado...' });
        expect(trainerSprite('Bailarín Leo')).toBe('idol');

        const edited = await as('put', '/trainer-types/pescador', { ...TRAINER_TYPES.pescador, intro: ['¡Solo esta!'], sprite: 'sailor' });
        expect(edited.body.find((t) => t.key === 'pescador')).toMatchObject({ modified: true, intro: ['¡Solo esta!'] });
        expect(pickLines('Pescador Tomás', { random: () => 0.9 }).intro).toBe('¡Solo esta!');
        expect(trainerSprite('Pescador Tomás')).toBe('sailor');

        // Nombres por título
        const named = await as('put', '/trainer-types/pescador', { ...TRAINER_TYPES.pescador, names: { Pescador: 'Bartolo\nPaco', Pescadora: [] } });
        expect(named.body.find((t) => t.key === 'pescador').names).toEqual({ Pescador: ['Bartolo', 'Paco'], Pescadora: defaultNames('Pescadora') });
        expect(trainerFullName('Pescador', '', () => 0.9)).toBe('Pescador Paco');

        await as('delete', '/trainer-types/pescador');
        expect(pickLines('Pescador Tomás', { random: () => 0 }).intro).toBe(TRAINER_TYPES.pescador.intro[0]);
        expect(trainerSprite('Pescador Tomás')).toBe('fisherman');
        expect((await as('delete', '/trainer-types/pescador')).status).toBe(404);
        expect((await as('post', '/trainer-types', { name: 'X', titles: '', sprite: 'idol' })).status).toBe(400);
    });
});

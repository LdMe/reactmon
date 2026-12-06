import { describe, test, expect } from '@jest/globals';
import { exploreStep, personFor, placeOf } from '../src/explore.js';
import { APPEARANCES } from '../content/appearances.js';
import Zone from '../src/models/templates/zone.js';
import { createUser, createPokemon } from './helpers/factories.js';
import User from '../src/models/user.js';

/** Explorar: la gente que te encuentras (quién regala o cura según la zona). */

const seq = (...values) => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };

describe('entorno de la zona', () => {
    test('por su hábitat o, si no tiene, por su nombre', () => {
        expect(placeOf({ name: 'Llanuras Doradas', habitat: 'grassland' })).toBe('grassland');
        expect(placeOf({ name: 'Costa Caracola' })).toBe('sea');
        expect(placeOf({ name: 'Cumbre del Dragón Dormido' })).toBe('mountain');
        expect(placeOf({ name: 'Ciudad Dinamo' })).toBe('urban');
        expect(placeOf({ name: 'Templo de las Campanas' })).toBe('rare');
        expect(placeOf({ name: 'Zona rara' })).toBeNull();
    });
});

describe('quién aparece', () => {
    test('siempre con nombre, sprite que existe y frase', () => {
        for (const zone of [{ name: 'Costa Caracola' }, { name: 'Gruta Cristalina', habitat: 'cave' }, { name: 'X' }, null]) {
            for (let i = 0; i < 30; i++) {
                for (const kind of ['gift', 'heal']) {
                    const p = personFor(kind, zone);
                    expect(APPEARANCES[p.sprite]).toBeDefined();
                    expect(p.name).toMatch(/\S/);
                    expect(p.text).toMatch(/\S/);
                }
            }
        }
    });

    test('la gente del sitio: en la costa, gente de costa', () => {
        // 0.1: elige la gente del entorno (en la costa, solo la socorrista cura)
        const person = personFor('heal', { name: 'Costa Caracola' }, seq(0.1, 0, 0));
        expect(['Socorrista']).toContain(person.title);
    });

    test('a veces regala algo un entrenador de la zona, con el sprite de su tipo', () => {
        const zone = { name: 'Llanuras Doradas', trainers: [{ title: 'Granjera', name: 'Rosa' }] };
        const person = personFor('gift', zone, seq(0.1, 0, 0, 0));
        expect(person).toMatchObject({ name: 'Granjera Rosa', sprite: 'cowgirl' });
    });
});

describe('explorar', () => {
    test('el regalo y la cura traen a su personaje', async () => {
        await Zone.create({ name: 'Costa Caracola' });
        const created = await createUser({ username: 'ash' });
        const user = await User.findById(created._id);
        user.zone = 'Costa Caracola';
        const hurt = await createPokemon({ owner: user, hp: 1 });
        // Hay evento (0); 0.7 cae en la cura (con el equipo herido); luego, quién
        const heal = await exploreStep(user, [hurt], seq(0, 0.7, 0.1, 0, 0));
        expect(heal.event).toMatchObject({ type: 'healer', healer: expect.any(String), sprite: expect.any(String), text: expect.any(String) });
    });
});

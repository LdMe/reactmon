import { describe, test, expect } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import Pokemon from '../src/models/pokemon.js';
import User from '../src/models/user.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import { genderFor, inheritStats, MAX_MULTIPLIER, MIN_MULTIPLIER } from '../src/config/breeding.js';
import { pairInfo, ensureGenders } from '../src/breeding.js';

const withStats = (...m) => ({ stats: m.map((multiplier) => ({ multiplier })) });
/** Azar fijo que se repite en ciclo. */
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

describe('sexo', () => {
    test('según el gender_rate: -1 sin sexo, 0 siempre macho, 8 siempre hembra', () => {
        expect(genderFor(-1)).toBeNull();
        expect(genderFor(0, () => 0)).toBe('male');
        expect(genderFor(8, () => 0.99)).toBe('female');
        expect(genderFor(4, () => 0.4)).toBe('female');
        expect(genderFor(4, () => 0.6)).toBe('male');
    });

    test('a los pokemon de antes se les asigna una vez y se guarda', async () => {
        await SpeciesTemplate.create({ id: 19, name: 'rattata', gender_rate: 8 });
        const old = await createPokemon();
        const [doc] = await ensureGenders([await Pokemon.findById(old._id)]);
        expect(doc.gender).toBe('female');
        expect((await Pokemon.findById(old._id)).gender).toBe('female');
    });
});

describe('herencia de stats', () => {
    const a = withStats(0.8, 0.8, 0.8, 0.8, 0.8, 0.8);
    const b = withStats(1.2, 1.2, 1.2, 1.2, 1.2, 1.2);

    test('de un padre, del otro o la media, con un poco de ruido', () => {
        // roll 0,1 -> padre a; ruido 0 (0,5 -> 0); sin mutación (0,9)
        expect(inheritStats(a, b, { random: seq(0.1, 0.5, 0.9) })).toEqual([0.8, 0.8, 0.8, 0.8, 0.8, 0.8]);
        expect(inheritStats(a, b, { random: seq(0.5, 0.5, 0.9) })).toEqual([1.2, 1.2, 1.2, 1.2, 1.2, 1.2]);
        expect(inheritStats(a, b, { random: seq(0.9, 0.5, 0.9) })).toEqual([1, 1, 1, 1, 1, 1]);
        // Ruido máximo hacia arriba: +0,03
        expect(inheritStats(a, b, { random: seq(0.9, 1, 0.9) })[0]).toBeCloseTo(1.03);
    });

    test('las mutaciones pueden pasar de 1,25 pero nunca del tope', () => {
        const top = withStats(1.28, 1.28, 1.28, 1.28, 1.28, 1.28);
        // mutación (0,01 < 5 %) hacia arriba (0,9)
        const child = inheritStats(top, top, { random: seq(0.1, 1, 0.01, 0.9) });
        expect(Math.max(...child)).toBe(MAX_MULTIPLIER);
        const low = inheritStats(withStats(0.76, 0.76, 0.76, 0.76, 0.76, 0.76), a, { random: seq(0.1, 0, 0.01, 0.1) });
        expect(Math.min(...low)).toBe(MIN_MULTIPLIER);
    });

    test('Lazo destino: las dos mejores del padre pasan tal cual; Piedra eterna: sin azar negativo', () => {
        const knot = withStats(1.25, 0.8, 1.2, 0.8, 0.8, 0.8);
        // Todo lo demás, del otro padre (roll 0,5) con el ruido más negativo (0)
        const child = inheritStats(knot, a, { random: seq(0.5, 0, 0.9), knot });
        expect(child[0]).toBe(1.25);
        expect(child[2]).toBe(1.2);
        expect(child[1]).toBeCloseTo(0.77);
        const smooth = inheritStats(knot, a, { random: seq(0.5, 0, 0.01, 0.1), smooth: true });
        expect(smooth.every((m) => m === 0.8)).toBe(true);
    });
});

describe('parejas', () => {
    const species = { capture_rate: 255 };
    const mon = (name, gender, base = name, extra = {}) => ({ name, gender, base, species: { ...species, ...extra } });

    test('macho y hembra de la misma familia', () => {
        expect(pairInfo(mon('rattata', 'male'), mon('raticate', 'female', 'rattata'))).toEqual({ ok: true, species: 'rattata' });
        expect(pairInfo(mon('rattata', 'male'), mon('rattata', 'male')).reason).toMatch(/macho y una hembra/);
        expect(pairInfo(mon('rattata', 'male'), mon('pidgey', 'female')).reason).toMatch(/familia/);
    });

    test('con Ditto cría cualquiera (también sin sexo); dos Ditto y los legendarios, no', () => {
        expect(pairInfo(mon('ditto', null), mon('magnemite', null))).toEqual({ ok: true, species: 'magnemite' });
        expect(pairInfo(mon('magnemite', null), mon('magnemite', null)).reason).toMatch(/Ditto/);
        expect(pairInfo(mon('ditto', null), mon('ditto', null)).ok).toBe(false);
        expect(pairInfo(mon('ditto', null), mon('mew', null, 'mew', { is_mythical: true })).reason).toMatch(/Mew no puede/);
    });
});

describe('objetos', () => {
    test('las vitaminas suben un poco la stat, solo hasta la media', async () => {
        const { user, cookie } = await userWithSession();
        const mon = await createPokemon({ owner: user, level: 50 });
        // PS con 0,98: floor(50 × 0,98) = 49 -> floor(0,01 × 2 × 49 × 50) + 10 + 50 = 109
        await Pokemon.updateOne({ _id: mon._id }, { $set: { 'stats.0.multiplier': 0.98, 'stats.1.multiplier': 1.1, maxHp: 109, hp: 109 } });
        await User.updateOne({ _id: user._id }, { items: { 'hp-up': 2, protein: 1 } });
        const use = (item) => api().post('/api/bag/use').set('Cookie', cookie).send({ item, pokemonId: mon._id });

        const first = await use('hp-up');
        expect(first.body.event).toMatchObject({ type: 'vitamin', from: 0.98, to: 1 });
        const after = await Pokemon.findById(mon._id);
        expect(after.stats[0].multiplier).toBe(1);
        expect(after.maxHp).toBe(110);
        expect(after.hp).toBe(after.maxHp);
        expect((await use('hp-up')).status).toBe(409);
        expect((await use('protein')).status).toBe(409);
    });

    test('los objetos de cría se equipan como cualquier otro', async () => {
        const { user, cookie } = await userWithSession();
        const mon = await createPokemon({ owner: user });
        await User.updateOne({ _id: user._id }, { items: { 'destiny-knot': 1 } });
        const res = await api().post('/api/bag/use').set('Cookie', cookie).send({ item: 'destiny-knot', pokemonId: mon._id });
        expect(res.body.event).toMatchObject({ type: 'equip', item: 'destiny-knot' });
        expect((await Pokemon.findById(mon._id)).heldItem).toBe('destiny-knot');
    });
});

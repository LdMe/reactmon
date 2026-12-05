import { describe, test, expect } from '@jest/globals';
import { api, createPokemon, userWithSession } from './helpers/factories.js';
import Pokemon from '../src/models/pokemon.js';
import User from '../src/models/user.js';
import SpeciesTemplate from '../src/models/templates/species.js';
import { genderFor, inheritStats, inheritedMoves, MAX_MULTIPLIER, MIN_MULTIPLIER } from '../src/config/breeding.js';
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

describe('parejas (como en Oro y Plata)', () => {
    const mon = (name, gender, groups = ['field'], extra = {}) => ({ name, gender, base: name, species: { capture_rate: 255, egg_groups: groups.map((g) => ({ name: g })), ...extra } });

    test('macho y hembra con un grupo huevo en común, aunque sean de especies distintas; el huevo es de la madre', () => {
        const pair = pairInfo(mon('rattata', 'male', ['field']), mon('pikachu', 'female', ['field', 'fairy']));
        expect(pair).toMatchObject({ ok: true, species: 'pikachu' });
        expect(pair.father.name).toBe('rattata');
        expect(pairInfo(mon('rattata', 'male'), mon('rattata', 'male')).reason).toMatch(/macho y una hembra/);
        expect(pairInfo(mon('rattata', 'male', ['field']), mon('goldeen', 'female', ['water2'])).reason).toMatch(/no son compatibles/);
    });

    test('con Ditto cría cualquiera (también sin sexo); dos Ditto y los legendarios, no', () => {
        const ditto = mon('ditto', null, ['ditto']);
        expect(pairInfo(ditto, mon('magnemite', null, ['mineral']))).toMatchObject({ ok: true, species: 'magnemite', father: null });
        expect(pairInfo(ditto, mon('rattata', 'male')).father.name).toBe('rattata');
        expect(pairInfo(mon('magnemite', null, ['mineral']), mon('magnemite', null, ['mineral'])).reason).toMatch(/Ditto/);
        expect(pairInfo(ditto, ditto).ok).toBe(false);
        expect(pairInfo(ditto, mon('mew', null, ['no-eggs'], { is_mythical: true })).reason).toMatch(/Mew no puede/);
    });

    test('movimientos heredados: los huevo del padre y los que saben los dos', () => {
        const baby = [
            { name: 'tackle', method: 'level-up', methods: ['level-up'] },
            { name: 'bite', method: 'level-up', methods: ['level-up'] },
            { name: 'reversal', method: 'egg', methods: ['egg'] },
            // Plantilla antigua: solo el primer método
            { name: 'flail', method: 'egg' },
            { name: 'surf', method: 'machine', methods: ['machine', 'egg'] },
        ];
        expect(inheritedMoves(baby, ['reversal', 'flail', 'bite', 'growl'], ['bite', 'tackle'])).toEqual(['reversal', 'flail', 'bite']);
        expect(inheritedMoves(baby, ['surf'], [])).toEqual(['surf']);
        // Sin padre (Ditto + hembra): solo los que saben los dos, que aquí no hay
        expect(inheritedMoves(baby, null, ['reversal'])).toEqual([]);
        expect(inheritedMoves(baby, ['reversal', 'flail', 'surf', 'bite', 'tackle'], ['bite', 'tackle'])).toHaveLength(4);
    });

    test('antes de dejar el segundo, la guardería dice con cuáles podría criar', async () => {
        const { user, cookie } = await userWithSession();
        await SpeciesTemplate.create({ id: 19, name: 'rattata', capture_rate: 255, gender_rate: 4, egg_groups: [{ name: 'field' }] });
        await SpeciesTemplate.create({ id: 118, name: 'goldeen', capture_rate: 225, gender_rate: 4, egg_groups: [{ name: 'water2' }] });
        const mom = await createPokemon({ owner: user });
        const dad = await createPokemon({ owner: user });
        const fish = await createPokemon({ owner: user, name: 'goldeen', id: 118 });
        await Pokemon.updateOne({ _id: mom._id }, { gender: 'female' });
        await Pokemon.updateOne({ _id: dad._id }, { gender: 'male' });
        await Pokemon.updateOne({ _id: fish._id }, { gender: 'male' });
        expect((await api().get('/api/daycare/compatibility').set('Cookie', cookie)).body).toEqual({ partner: null, candidates: {} });

        await api().post('/api/daycare/deposit').set('Cookie', cookie).send({ pokemonId: mom._id });
        const res = await api().get('/api/daycare/compatibility').set('Cookie', cookie);
        expect(res.body.partner).toBe('rattata');
        expect(res.body.candidates[String(dad._id)]).toEqual({ ok: true, mother: 'rattata' });
        expect(res.body.candidates[String(fish._id)]).toMatchObject({ ok: false });
        expect(res.body.candidates[String(fish._id)].reason).toMatch(/no son compatibles/);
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

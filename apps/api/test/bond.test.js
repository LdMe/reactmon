import { describe, test, expect } from '@jest/globals';
import { api, createUser, createPokemon, userWithSession } from './helpers/factories.js';
import { resolveTurn } from '../src/battle/engine.js';
import { evolve } from '../src/controllers/pokemon/evolutionController.js';
import { bondInfo, addBond, BOND_START, BOND_MAX } from '../src/bond.js';
import { gainXp } from '../src/battle/experience.js';
import { setCompanion, companionLine, companionIn } from '../src/companion.js';
import { exploreStep } from '../src/explore.js';
import Pokemon from '../src/models/pokemon.js';
import User from '../src/models/user.js';
import Zone from '../src/models/templates/zone.js';

/** Vínculo (amistad) y compañero. */

const always = () => 0;
const never = () => 0.999;
const move = (o = {}) => ({
    name: 'tackle', label: 'Placaje', power: 40, accuracy: 100, priority: 0, pp: 35, ppLeft: 35,
    type: 'normal', damageClass: 'physical', target: 'selected-pokemon', relations: { double: [], half: [], none: ['ghost'] }, ...o,
});
const mon = (o = {}) => ({
    id: 'x', name: 'rattata', level: 20, hp: 100, maxHp: 100, types: ['normal'],
    stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 50 }, moves: [move()], volatile: {}, ...o,
});
const fast = (o = {}) => mon({ name: 'jolteon', stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 200 }, ...o });

describe('vínculo', () => {
    test('tramos de la ficha', () => {
        expect(bondInfo(undefined)).toMatchObject({ value: BOND_START, hearts: 1 });
        expect(bondInfo(0).hearts).toBe(0);
        expect(bondInfo(150).hearts).toBe(3);
        expect(bondInfo(255)).toMatchObject({ hearts: 5, label: 'Sois inseparables' });
    });

    test('con vínculo muy alto, a veces aguanta con 1 PS un golpe que le debilitaría', () => {
        const hit = (bond) => resolveTurn({ player: fast(), enemy: mon({ hp: 50, bond }), playerMove: move({ power: 500 }), enemyMove: null, rng: always });
        const bonded = hit(230);
        expect(bonded.enemy.hp).toBe(1);
        expect(bonded.events).toContainEqual(expect.objectContaining({ type: 'endure', by: 'bond' }));
        expect(hit(150).enemy.hp).toBe(0);
        expect(hit(undefined).enemy.hp).toBe(0);
    });

    test('con vínculo alto, a veces se quita el problema de estado al final del turno', () => {
        const run = (bond, rng) => resolveTurn({ player: fast({ status: 'burn', bond }), enemy: mon(), playerMove: null, enemyMove: null, rng });
        const cured = run(200, always);
        expect(cured.player.status).toBeNull();
        expect(cured.events).toContainEqual(expect.objectContaining({ type: 'status-cured', side: 'player', bond: true }));
        expect(run(200, never).player.status).toBe('burn');
        expect(run(100, always).player.status).toBe('burn');
    });

    test('los que evolucionan por amistad lo hacen al subir de nivel con vínculo alto (a su hora)', () => {
        const chain = [
            { name: 'eevee', from: null, trigger: 'level-up', level: 0 },
            { name: 'espeon', from: 'eevee', trigger: 'friendship', timeOfDay: 'day' },
            { name: 'umbreon', from: 'eevee', trigger: 'friendship', timeOfDay: 'night' },
            { name: 'vaporeon', from: 'eevee', trigger: 'use-item', item: { name: 'water-stone' } },
        ];
        const eevee = (friendship, owner = 'ash') => ({ name: 'eevee', level: 20, owner, friendship, evolutions: chain });
        expect(evolve(eevee(230), Math.random, { time: 'day' })).toBe('espeon');
        expect(evolve(eevee(230), Math.random, { time: 'night' })).toBe('umbreon');
        expect(evolve(eevee(150), Math.random, { time: 'day' })).toBe('eevee');
        // Los salvajes (sin dueño) no
        expect(evolve(eevee(255, null), Math.random, { time: 'day' })).toBe('eevee');
    });

    test('sube al combatir y más al subir de nivel, sin pasar del máximo', async () => {
        const ash = await createUser();
        const pokemon = await createPokemon({ owner: ash, level: 5 });
        await gainXp(pokemon._id, 1, []);
        expect((await Pokemon.findById(pokemon._id)).friendship).toBe(BOND_START + 1);
        await gainXp(pokemon._id, 75, []); // sube un nivel
        expect((await Pokemon.findById(pokemon._id)).friendship).toBe(BOND_START + 1 + 4);
        await addBond(pokemon._id, 1000);
        expect((await Pokemon.findById(pokemon._id)).friendship).toBe(BOND_MAX);
    });
});

describe('compañero', () => {
    test('tiene que estar en el equipo', async () => {
        const ash = await createUser();
        const mine = await createPokemon({ owner: ash });
        const inPc = await createPokemon({ owner: ash, saved: true });
        const user = await User.findById(ash._id);
        expect(() => setCompanion(user, inPc._id)).toThrow(/equipo/);
        setCompanion(user, mine._id);
        expect(companionIn(user, [mine, inPc])?._id).toEqual(mine._id);
        // Si deja el equipo, ya no va contigo
        expect(companionIn(user, [inPc])).toBeNull();
        expect(setCompanion(user, null)).toBeNull();
    });

    test('comenta lo que pasa: la vida, un rumor, el sitio según su tipo, vuestro vínculo', () => {
        const user = { zone: 'Bahía', rumors: [{ species: 'lapras', zone: 'Bahía', time: null, found: null }] };
        const squirtle = { name: 'squirtle', types: [{ name: 'water' }], friendship: 70 };
        expect(companionLine(user, squirtle, { hurt: true })).toMatch(/Centro Pokémon/);
        expect(companionLine(user, squirtle, {}, always)).toMatch(/Lapras del rumor/);
        const calm = { zone: 'Bahía', rumors: [] };
        expect(companionLine(calm, squirtle, { place: 'sea' }, always)).toMatch(/Squirtle .*(agua|orilla)/);
        expect(companionLine(calm, { ...squirtle, friendship: 255 }, { place: 'cave' }, always)).toMatch(/gran equipo/);
        expect(companionLine(calm, { ...squirtle, friendship: 0 }, {}, always)).toMatch(/no se fía/);
    });

    test('al explorar juntos sube el vínculo y, si es alto, a veces encuentra algo', async () => {
        await Zone.create({ name: 'Llanura' });
        const ash = await createUser();
        const buddy = await createPokemon({ owner: ash, name: 'pikachu', id: 25 });
        await Pokemon.updateOne({ _id: buddy._id }, { friendship: 200 });
        const user = await User.findById(ash._id);
        user.zone = 'Llanura';
        setCompanion(user, buddy._id);
        const team = [await Pokemon.findById(buddy._id)];
        // Hay evento (0) y cae en el último (el compañero encuentra algo)
        let calls = 0;
        const { event } = await exploreStep(user, team, () => (calls++ === 0 ? 0 : 0.99));
        expect(event).toMatchObject({ type: 'companion-find', pokemon: 'pikachu', item: expect.any(String) });
        expect((await Pokemon.findById(buddy._id)).friendship).toBe(201);
    });

    test('rutas: elegirlo y ver qué dice', async () => {
        const { user, cookie } = await userWithSession();
        const mine = await createPokemon({ owner: user, name: 'pikachu', id: 25 });
        expect((await api().get('/api/game/companion').set('Cookie', cookie)).body).toEqual({ pokemon: null, line: null });
        const chosen = await api().put('/api/user/companion').set('Cookie', cookie).send({ pokemonId: String(mine._id) });
        expect(chosen.body).toEqual({ companion: String(mine._id) });
        const view = await api().get('/api/game/companion').set('Cookie', cookie);
        expect(view.body.pokemon).toMatchObject({ name: 'pikachu', bond: { hearts: 1 } });
        expect(view.body.line).toMatch(/Pikachu/);
        expect((await api().put('/api/user/companion').set('Cookie', cookie).send({ pokemonId: '0123456789abcdef01234567' })).status).toBe(400);
    });
});

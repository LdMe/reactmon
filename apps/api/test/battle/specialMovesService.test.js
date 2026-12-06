import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { api, createPokemon, createType, userWithSession } from '../helpers/factories.js';
import { setGenerators, setRandom } from '../../src/battle/service.js';
import Pokemon from '../../src/models/pokemon.js';
import Battle from '../../src/models/battle.js';
import Move from '../../src/models/templates/move.js';
import Type from '../../src/models/templates/type.js';

/** Movimientos que necesitan al servidor: Relevo, Día de pago, objetos, Persecución, Mal de ojo, Campana cura. */

let enemySpec = [];
const nextEnemy = () => (enemySpec.length > 1 ? enemySpec.shift() : enemySpec[0]) || {};
const fakeGenerators = {
    random: (level) => createPokemon({ level, ...nextEnemy() }),
    bySpecies: (id, level) => createPokemon({ id: Number(id), level, ...nextEnemy() }),
    trainerSpecies: (name, level) => createPokemon({ level, ...nextEnemy(), name }),
};

let ash, cookie;
const post = (path, body) => api().post(path).set('Cookie', cookie).send(body);
const act = (battleId, body) => post(`/api/battle/${battleId}/action`, body);
const types = (res) => res.body.events.map((e) => e.type);

const makeMove = async (name, { power = 0, damageClass = 'status', priority = 0 } = {}) => {
    const type = await Type.findOne({ name: 'normal' }) || await createType('normal');
    return await Move.findOne({ name }) || Move.create({ name, power, accuracy: 100, pp: 10, priority, damage_class: { name: damageClass }, type: type._id, names: [] });
};
const team = async (...specs) => {
    const created = [];
    for (const spec of specs) created.push(await createPokemon({ owner: ash, baseStat: 80, level: 5, name: 'pikachu', id: 25, ...spec }));
    return created;
};

beforeEach(async () => {
    setGenerators(fakeGenerators);
    setRandom(() => 0.5);
    enemySpec = [{ name: 'rattata', level: 3 }];
    ({ user: ash, cookie } = await userWithSession());
});
afterEach(() => {
    setGenerators(null);
    setRandom(null);
});

describe('Relevo', () => {
    test('elige quién sale y le pasa las etapas', async () => {
        const batonPass = await makeMove('baton-pass');
        const [first, second] = await team({ moves: [batonPass] }, { name: 'bulbasaur', id: 1 });
        const { body } = await post('/api/battle/wild');
        await Battle.updateOne({ _id: body.battle._id }, { $set: { stages: { [String(first._id)]: { attack: 2 } } } });
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(types(r1)).toContain('baton-pass');
        expect(r1.body.battle.pending).toBe('replace');
        expect(r1.body.events.find((e) => e.type === 'choose-next')).toMatchObject({ baton: true });
        const r2 = await act(body.battle._id, { type: 'switch', pokemonId: String(second._id) });
        expect(r2.body.battle.team[0].name).toBe('bulbasaur');
        const battle = await Battle.findById(body.battle._id);
        expect(battle.stages[String(second._id)].attack).toBe(2);
        expect(battle.baton).toBeNull();
    });
    test('sin nadie más en el equipo, falla', async () => {
        await team({ moves: [await makeMove('baton-pass')] });
        const { body } = await post('/api/battle/wild');
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r1.body.battle.pending).toBeNull();
        expect(r1.body.events.find((e) => e.type === 'move' && e.side === 'player').noEffect).toBe(true);
    });
});

describe('Día de pago', () => {
    test('las monedas se recogen al ganar', async () => {
        await team({ moves: [await makeMove('pay-day', { power: 200, damageClass: 'physical' })] });
        const { body } = await post('/api/battle/wild');
        const money = (await post('/api/battle/wild')).body.battle.bag.money;
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r1.body.battle.status).toBe('won');
        expect(r1.body.events.find((e) => e.type === 'money' && e.payDay)).toMatchObject({ amount: 25 });
        expect(r1.body.battle.bag.money).toBeGreaterThan(money + 25);
    });
});

describe('objetos', () => {
    test('Desarme del rival: el objeto vuelve al acabar el combate', async () => {
        const [mine] = await team({});
        await Pokemon.updateOne({ _id: mine._id }, { $set: { heldItem: 'leftovers' } });
        enemySpec = [{ name: 'rattata', level: 3, moves: [await makeMove('knock-off', { power: 20, damageClass: 'physical' })] }];
        const { body } = await post('/api/battle/wild');
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(types(r1)).toContain('knocked-off');
        expect((await Pokemon.findById(mine._id)).heldItem).toBe('leftovers');
        const battle = await Battle.findById(body.battle._id);
        expect(battle.items[String(mine._id)]).toBeNull();
    });
    test('Ladrón a un salvaje: se queda el objeto', async () => {
        const [mine] = await team({ moves: [await makeMove('thief', { power: 1, damageClass: 'physical' })] });
        const { body } = await post('/api/battle/wild');
        await Pokemon.updateOne({ _id: body.battle.enemy._id }, { $set: { heldItem: 'oran-berry' } });
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(types(r1)).toContain('item-stolen');
        expect((await Pokemon.findById(mine._id)).heldItem).toBe('oran-berry');
    });
});

describe('objetos que se ven en el combate', () => {
    test('el rival se come su baya: deja de verse que la lleva', async () => {
        await team({});
        const { body } = await post('/api/battle/trainer');
        // Justo por encima de la mitad: el primer golpe la deja por debajo y se come la baya
        await Pokemon.updateOne({ _id: body.battle.enemy._id }, { $set: { heldItem: 'sitrus-berry', maxHp: 400, hp: 201 } });
        const res = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(types(res)).toContain('item-used');
        expect(res.body.battle.enemy.heldItem).toBeNull();
    });
    test('Desarme: el objeto perdido no se ve durante el combate (aunque vuelva al acabar)', async () => {
        const [mine] = await team({});
        await Pokemon.updateOne({ _id: mine._id }, { $set: { heldItem: 'leftovers' } });
        enemySpec = [{ name: 'rattata', level: 3, moves: [await makeMove('knock-off', { power: 20, damageClass: 'physical' })] }];
        const { body } = await post('/api/battle/wild');
        const r1 = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(types(r1)).toContain('knocked-off');
        expect(r1.body.battle.team[0].heldItem).toBeNull();
    });
});

describe('Persecución y Mal de ojo', () => {
    test('Persecución golpea al que se retira', async () => {
        const [first, second] = await team({}, { name: 'bulbasaur', id: 1 });
        enemySpec = [{ name: 'rattata', level: 3, moves: [await makeMove('pursuit', { power: 40, damageClass: 'physical' })] }];
        const { body } = await post('/api/battle/trainer');
        const r1 = await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) });
        expect(types(r1)).toContain('pursuit');
        expect(types(r1).indexOf('pursuit')).toBeLessThan(types(r1).indexOf('swap'));
        const outgoing = await Pokemon.findById(first._id);
        expect(outgoing.hp).toBeLessThan(outgoing.maxHp);
        // El rival no vuelve a atacar al que entra
        expect((await Pokemon.findById(second._id)).hp).toBe((await Pokemon.findById(second._id)).maxHp);
    });
    test('Mal de ojo impide huir y cambiar', async () => {
        const [first, second] = await team({}, { name: 'bulbasaur', id: 1 });
        const { body } = await post('/api/battle/wild');
        await Battle.updateOne({ _id: body.battle._id }, { $set: { volatiles: { [String(first._id)]: { cantEscape: String(body.battle.enemy._id) } } } });
        expect((await act(body.battle._id, { type: 'run' })).status).toBe(409);
        expect((await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) })).status).toBe(409);
    });
});

describe('Campana cura', () => {
    test('cura a todo el equipo', async () => {
        const [, second] = await team({ moves: [await makeMove('heal-bell')] }, { name: 'bulbasaur', id: 1 });
        await Pokemon.updateOne({ _id: second._id }, { $set: { status: 'burn' } });
        const { body } = await post('/api/battle/wild');
        await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect((await Pokemon.findById(second._id)).status).toBeNull();
    });
});

describe('personalidad del entrenador', () => {
    test('cada entrenador tiene una y se ve en el combate', async () => {
        await team({});
        const { body } = await post('/api/battle/trainer');
        const battle = await Battle.findById(body.battle._id);
        expect(Object.keys(battle.ai)).toEqual(['personality', 'skill']);
        expect(body.battle.trainer.personality).toEqual(expect.any(String));
        expect(battle.ai.skill).toBeLessThan(0.9);
    });
});

describe('habilidades fuera del motor', () => {
    test('Sombra Trampa del salvaje impide huir y cambiar; con Fuga sí se huye', async () => {
        const [first, second] = await team({}, { name: 'bulbasaur', id: 1 });
        const { body } = await post('/api/battle/wild');
        await Pokemon.updateOne({ _id: body.battle.enemy._id }, { $set: { ability: 'shadow-tag' } });
        expect((await act(body.battle._id, { type: 'run' })).status).toBe(409);
        expect((await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) })).status).toBe(409);
        await Pokemon.updateOne({ _id: first._id }, { $set: { ability: 'run-away' } });
        setRandom(() => 0);
        const run = await act(body.battle._id, { type: 'run' });
        expect(run.status).toBe(200);
        expect(run.body.battle.status).toBe('fled');
    });

    test('Cura Natural: se cura al retirarse', async () => {
        const [first, second] = await team({}, { name: 'bulbasaur', id: 1 });
        await Pokemon.updateOne({ _id: first._id }, { $set: { ability: 'natural-cure', status: 'poison' } });
        const { body } = await post('/api/battle/wild');
        const r = await act(body.battle._id, { type: 'swap', pokemonId: String(second._id) });
        expect(r.status).toBe(200);
        expect((await Pokemon.findById(first._id)).status).toBeNull();
    });

    test('Recogida: a veces encuentra un objeto al ganar', async () => {
        const [mine] = await team({ moves: [await makeMove('mega-kick', { power: 250, damageClass: 'physical' })] });
        await Pokemon.updateOne({ _id: mine._id }, { $set: { ability: 'pickup' } });
        const { body } = await post('/api/battle/wild');
        setRandom(() => 0.05);
        const r = await act(body.battle._id, { type: 'move', moveIndex: 0 });
        expect(r.body.battle.status).toBe('won');
        expect(r.body.events).toContainEqual(expect.objectContaining({ type: 'pickup', item: expect.any(String), itemName: expect.any(String) }));
    });
});

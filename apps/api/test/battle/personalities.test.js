import { describe, test, expect } from '@jest/globals';
import { chooseEnemyMove, scoreMove, moveRole, PERSONALITIES } from '../../src/battle/engine.js';
import { trainerStyle, gymStyle, rivalStyle, villainStyle, towerStyle, personalityForName, personalityLabel } from '../../src/battle/personalities.js';

/** Personalidades de los entrenadores: cómo eligen y quién tiene cuál. */

const move = (o = {}) => ({ name: 'tackle', power: 40, accuracy: 100, priority: 0, pp: 35, ppLeft: 35, type: 'normal', damageClass: 'physical',
    target: 'selected-pokemon', relations: { double: [], half: [], none: ['ghost'] }, ...o });
const status = (name, o = {}) => move({ name, power: 0, damageClass: 'status', ...o });
const mon = (o = {}) => ({ id: 'e', name: 'rattata', level: 20, hp: 100, maxHp: 100, types: ['normal'],
    stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 50 }, stages: {}, moves: [move()], volatile: {}, ...o });
const tank = () => mon({ hp: 999, maxHp: 999 });
const seqOf = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };

const toxic = status('toxic', { type: 'poison', ailment: 'poison', accuracy: 90 });
const recover = status('recover', { healing: 50, target: 'user' });
const medium = move({ name: 'strength', power: 70 });

describe('cómo elige cada personalidad', () => {
    const pickWith = (personality, user, target = mon()) => chooseEnemyMove(user, target, () => 0.3, { smart: true, personality }).name;
    test('el agresivo ataca donde el astuto envenena', () => {
        const user = mon({ moves: [toxic, medium] });
        expect(pickWith('agresivo', user)).toBe('strength');
        expect(pickWith('astuto', user)).toBe('toxic');
    });
    test('el cauto se cura antes que el agresivo', () => {
        const user = mon({ hp: 62, moves: [recover, medium] });
        expect(pickWith('cauto', user)).toBe('recover');
        expect(pickWith('agresivo', user)).toBe('strength');
    });
    test('al agresivo no le asusta el Hiperrayo', () => {
        const hyperBeam = move({ name: 'hyper-beam', power: 150, accuracy: 90 });
        const user = mon({ moves: [hyperBeam, medium] });
        expect(scoreMove(user, tank(), hyperBeam, { personality: 'agresivo' })).toBeGreaterThan(scoreMove(user, tank(), hyperBeam, { personality: 'experto' }));
    });
    test('el novato se equivoca mucho más que el experto', () => {
        const user = mon({ moves: [move({ name: 'pound', power: 10 }), medium] });
        const misses = (personality) => [0.1, 0.3, 0.5, 0.7, 0.9].filter((r) =>
            chooseEnemyMove(user, tank(), seqOf(r, 0.1), { smart: true, personality }).name !== 'strength').length;
        expect(misses('novato')).toBeGreaterThan(misses('experto'));
        expect(PERSONALITIES.novato.skill).toBeLessThan(PERSONALITIES.experto.skill);
    });
    test('papeles de los movimientos', () => {
        expect(moveRole(medium)).toBe('damage');
        expect(moveRole(toxic)).toBe('afflict');
        expect(moveRole(recover)).toBe('heal');
        expect(moveRole(status('swords-dance', { statChanges: [{ stat: 'attack', change: 2 }], statTarget: 'user' }))).toBe('setup');
        expect(moveRole(status('taunt'))).toBe('disrupt');
        expect(moveRole(status('spikes'))).toBe('field');
        expect(moveRole(status('reflect'))).toBe('defense');
    });
});

describe('quién tiene cada personalidad', () => {
    test('según su tipo de entrenador, casi siempre', () => {
        expect(personalityForName('Karateka Bruno', () => 0.1)).toBe('agresivo');
        expect(personalityForName('Médium Ana', () => 0.1)).toBe('astuto');
        expect(personalityForName('Joven Luis', () => 0.1)).toBe('novato');
    });
    test('los entrenadores normales son menos hábiles que los de gimnasio, y estos que los líderes', () => {
        const normal = trainerStyle('Karateka Bruno', () => 0.1);
        const junior = gymStyle('Karateka Bruno', {}, () => 0.1);
        const leader = gymStyle('Brock', { leader: true });
        expect(normal.skill).toBeLessThan(junior.skill);
        expect(junior.skill).toBeLessThan(leader.skill);
        expect(leader.personality).toBe('experto');
        expect(gymStyle('Alto Mando', { league: true }).personality).toBe('experto');
        // En los gimnasios no hay novatos
        expect(gymStyle('Joven Luis', {}, () => 0.1).personality).not.toBe('novato');
    });
    test('rival, Equipo Ocaso y Torre', () => {
        expect(rivalStyle('Arrogante')).toMatchObject({ personality: 'agresivo', skill: 0.85 });
        expect(rivalStyle('Misterioso', { first: true })).toMatchObject({ personality: 'astuto', skill: 0.5 });
        expect(villainStyle({ boss: true }).personality).toBe('experto');
        expect(towerStyle(30, () => 0.1).skill).toBeGreaterThan(towerStyle(0, () => 0.1).skill);
        expect(personalityLabel({ personality: 'cauto' })).toBe('Cauto');
        expect(personalityLabel(null)).toBeNull();
    });
});

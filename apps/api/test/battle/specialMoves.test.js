import { describe, test, expect } from '@jest/globals';
import { resolveTurn, pickPlayerMove, moveRestrictions, batonPassOf, chooseEnemyMove, scoreMove } from '../../src/battle/engine.js';

/** Movimientos con efecto propio: Premonición, Tóxico, Saña, Rodar, Maldición, Aguante, Atracción... */

const always = () => 0;
const never = () => 0.999;

const move = (overrides = {}) => ({
    name: 'tackle', label: 'Placaje', power: 40, accuracy: 100, priority: 0, pp: 35, ppLeft: 35,
    type: 'normal', damageClass: 'physical', target: 'selected-pokemon',
    relations: { double: [], half: [], none: ['ghost'] },
    ...overrides,
});
const status = (name, overrides = {}) => move({ name, label: name, power: 0, damageClass: 'status', ...overrides });
const mon = (overrides = {}) => ({
    id: 'e', name: 'rattata', level: 20, hp: 100, maxHp: 100, types: ['normal'],
    stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 50 },
    moves: [move()], volatile: {},
    ...overrides,
});
const fast = (o = {}) => mon({ id: 'p', name: 'jolteon', stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 200 }, ...o });
const tank = (o = {}) => mon({ hp: 999, maxHp: 999, ...o });
const turn = (playerMove, enemyMove, { player = fast(), enemy = mon(), rng = always, field = null, canSwitch = null, endTurn = true } = {}) =>
    resolveTurn({ player, enemy, playerMove, enemyMove, rng, field, allowFlee: false, canSwitch, endTurn });
const types = (events) => events.map((e) => e.type);
const moveEvent = (r, side = 'player') => r.events.find((e) => e.type === 'move' && e.side === side);
const psychic = { relations: { double: [], half: [], none: [] }, type: 'psychic', damageClass: 'special' };

describe('Premonición / Deseo oculto', () => {
    const futureSight = move({ name: 'future-sight', label: 'Premonición', power: 120, ...psychic });
    test('no hace daño al usarla: golpea al final del segundo turno siguiente', () => {
        let r = turn(futureSight, null, { enemy: tank() });
        expect(r.enemy.hp).toBe(999);
        expect(types(r.events)).toContain('foresee');
        r = turn(null, null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(r.enemy.hp).toBe(999);
        r = turn(null, null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(r.events.find((e) => e.type === 'future-hit')).toMatchObject({ side: 'enemy' });
        expect(r.enemy.hp).toBeLessThan(999);
    });
    test('falla si ya hay una premonición en camino', () => {
        const r = turn(futureSight, null, { enemy: tank() });
        const r2 = turn(futureSight, null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(moveEvent(r2).failed).toBe(true);
    });
});

describe('condiciones para funcionar', () => {
    test('Comesueños falla si el rival no duerme y funciona si duerme', () => {
        const dreamEater = move({ name: 'dream-eater', power: 100, drain: 50, ...psychic });
        expect(moveEvent(turn(dreamEater, null)).failed).toBe(true);
        const r = turn(dreamEater, null, { player: fast({ hp: 10 }), enemy: tank({ status: 'sleep', sleepTurns: 3 }) });
        expect(r.enemy.hp).toBeLessThan(999);
        expect(r.player.hp).toBeGreaterThan(10);
    });
    test('Sorpresa solo funciona en el primer turno', () => {
        const fakeOut = move({ name: 'fake-out', power: 40, priority: 3, flinchChance: 100 });
        const r = turn(fakeOut, move(), { enemy: tank() });
        expect(r.events.find((e) => e.type === 'cant-move')).toMatchObject({ side: 'enemy', reason: 'flinch' });
        const r2 = turn(fakeOut, null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(moveEvent(r2).failed).toBe(true);
    });
    test('Ronquido solo despierto falla; dormido ataca', () => {
        const snore = move({ name: 'snore', power: 40, damageClass: 'special' });
        expect(moveEvent(turn(snore, null)).failed).toBe(true);
        const r = turn(snore, null, { player: fast({ status: 'sleep', sleepTurns: 3 }), enemy: tank() });
        expect(r.enemy.hp).toBeLessThan(999);
    });
    test('Sonámbulo usa otro movimiento propio mientras duerme', () => {
        const sleepTalk = status('sleep-talk');
        const player = fast({ status: 'sleep', sleepTurns: 3, moves: [sleepTalk, move({ name: 'strength', label: 'Fuerza', power: 80 })] });
        const r = turn(sleepTalk, null, { player, enemy: tank() });
        expect(r.enemy.hp).toBeLessThan(999);
    });
    test('Falsotortazo deja al rival con 1 PS', () => {
        const r = turn(move({ name: 'false-swipe', power: 200 }), null, { enemy: mon({ hp: 5 }) });
        expect(r.enemy.hp).toBe(1);
    });
});

describe('Tóxico', () => {
    test('envenena gravemente y el daño crece cada turno', () => {
        const toxic = status('toxic', { type: 'poison', ailment: 'poison', accuracy: 90 });
        let r = turn(toxic, null, { enemy: tank({ hp: 160, maxHp: 160 }) });
        expect(r.enemy.status).toBe('poison');
        expect(r.events.find((e) => e.type === 'status')).toMatchObject({ badly: true });
        expect(r.enemy.hp).toBe(150); // 1/16
        r = turn(null, null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(r.enemy.hp).toBe(130); // 2/16
    });
});

describe('potencia que crece o cambia', () => {
    test('Saña se repite 2-3 turnos y luego confunde a quien la usa', () => {
        const thrash = move({ name: 'thrash', power: 120 });
        let r = turn(thrash, null, { enemy: tank() });
        expect(r.player.volatile.rampage).toMatchObject({ move: 'thrash' });
        r = turn(thrash, null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(types(r.events)).toContain('fatigue');
        expect(r.player.volatile.confusion).toBeGreaterThan(0);
        expect(r.player.volatile.rampage).toBeUndefined();
    });
    test('Rodar dobla la potencia con cada golpe seguido', () => {
        const rollout = move({ name: 'rollout', type: 'rock', power: 30, relations: { double: [], half: [], none: [] } });
        const r = turn(rollout, null, { enemy: tank() });
        const r2 = turn(rollout, null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(moveEvent(r2).damage).toBeGreaterThan(moveEvent(r).damage * 1.5);
    });
    test('Corte furia crece y se reinicia al usar otro movimiento', () => {
        const furyCutter = move({ name: 'fury-cutter', type: 'bug', power: 10, relations: { double: [], half: [], none: [] } });
        const r = turn(furyCutter, null, { enemy: tank() });
        expect(r.player.volatile.furyCutter).toBe(1);
        const r2 = turn(furyCutter, null, { player: r.player, enemy: r.enemy });
        expect(moveEvent(r2).damage).toBeGreaterThan(moveEvent(r).damage);
        const r3 = turn(move(), null, { player: r2.player, enemy: r2.enemy });
        expect(r3.player.volatile.furyCutter).toBeUndefined();
    });
    test('Triple patada golpea tres veces', () => {
        const r = turn(move({ name: 'triple-kick', type: 'fighting', power: 10, relations: { double: [], half: [], none: [] } }), null, { enemy: tank() });
        expect(moveEvent(r).hits).toBe(3);
    });
    test('Imagen dobla con estado y Meteorobola cambia de tipo con clima', () => {
        const facade = move({ name: 'facade', power: 70 });
        const normal = moveEvent(turn(facade, null, { enemy: tank() })).damage;
        const poisonedHit = moveEvent(turn(facade, null, { player: fast({ status: 'poison' }), enemy: tank() })).damage;
        expect(poisonedHit).toBeGreaterThan(normal * 1.5);
        const weatherBall = move({ name: 'weather-ball', power: 50, damageClass: 'special' });
        const r = turn(weatherBall, null, { enemy: tank(), field: { weather: { type: 'sun', turns: 5 }, player: {}, enemy: {} } });
        expect(moveEvent(r).moveType).toBe('fire');
    });
    test('Patada salto: si falla, se hace daño a sí mismo', () => {
        const jumpKick = move({ name: 'jump-kick', type: 'fighting', power: 100, accuracy: 95 });
        const r = turn(jumpKick, null, { enemy: mon({ types: ['ghost'] }) });
        expect(types(r.events)).toContain('crash');
        expect(r.player.hp).toBe(50);
    });
});

describe('Maldición', () => {
    const curse = status('curse', { type: 'ghost' });
    test('sin ser fantasma: baja velocidad y sube ataque y defensa', () => {
        const r = turn(curse, null);
        expect(r.player.stages).toMatchObject({ speed: -1, attack: 1, defense: 1 });
    });
    test('un fantasma paga media vida y maldice: 1/4 de vida al rival cada turno', () => {
        const r = turn(curse, null, { player: fast({ types: ['ghost'] }) });
        expect(r.player.hp).toBe(50);
        expect(r.enemy.volatile.curse).toBe(true);
        expect(r.enemy.hp).toBe(75);
    });
});

describe('Aguante, Campana cura, Atracción, Mal de ojo, Fijar blanco, Giro rápido', () => {
    test('Aguante deja con 1 PS ante un golpe que debilitaría', () => {
        const r = turn(status('endure', { priority: 4 }), move({ power: 250 }), { player: fast({ hp: 10 }) });
        expect(r.player.hp).toBe(1);
        expect(types(r.events)).toContain('braced');
    });
    test('Campana cura quita el estado de quien la usa', () => {
        const r = turn(status('heal-bell'), null, { player: fast({ status: 'burn' }) });
        expect(r.player.status).toBeNull();
        expect(r.events.find((e) => e.type === 'heal-bell')).toMatchObject({ side: 'player' });
    });
    test('Atracción solo funciona con sexos distintos y puede impedir atacar', () => {
        const attract = status('attract', { ailment: 'infatuation' });
        const r = turn(attract, null, { player: fast({ gender: 'male' }), enemy: mon({ gender: 'female' }) });
        expect(r.enemy.volatile.attract).toBe('p');
        const same = turn(attract, null, { player: fast({ gender: 'male' }), enemy: mon({ gender: 'male' }) });
        expect(same.enemy.volatile.attract).toBeUndefined();
        const r2 = turn(null, move(), { player: r.player, enemy: r.enemy, rng: always });
        expect(r2.events.find((e) => e.type === 'cant-move')).toMatchObject({ side: 'enemy', reason: 'attract' });
    });
    test('Mal de ojo impide escapar al rival', () => {
        const r = turn(status('mean-look'), null);
        expect(r.enemy.volatile.cantEscape).toBe('p');
    });
    test('Fijar blanco hace que el siguiente movimiento acierte seguro', () => {
        const r = turn(status('lock-on'), null, { enemy: tank() });
        expect(r.player.volatile.lockOn).toBeTruthy();
        const zapCannon = move({ name: 'zap-cannon', accuracy: 50, power: 100 });
        const r2 = turn(zapCannon, null, { player: r.player, enemy: r.enemy, rng: never });
        expect(r2.enemy.hp).toBeLessThan(999);
        expect(r2.player.volatile.lockOn).toBeUndefined();
    });
    test('Giro rápido libera de Drenadoras y ataduras', () => {
        const player = fast({ volatile: { leechSeed: true, trap: { turns: 3, move: 'Atadura', by: 'e' } } });
        const r = turn(move({ name: 'rapid-spin', power: 20 }), null, { player, enemy: tank() });
        expect(r.player.volatile.leechSeed).toBeUndefined();
        expect(r.player.volatile.trap).toBeUndefined();
    });
    test('Sol matinal cura más con sol', () => {
        const morningSun = status('morning-sun', { healing: 50, target: 'user' });
        const r = turn(morningSun, null, { player: fast({ hp: 1, maxHp: 300 }), field: { weather: { type: 'sun', turns: 5 }, player: {}, enemy: {} } });
        expect(r.player.hp).toBe(201);
        const r2 = turn(morningSun, null, { player: fast({ hp: 1, maxHp: 300 }), field: { weather: { type: 'rain', turns: 5 }, player: {}, enemy: {} } });
        expect(r2.player.hp).toBe(76);
    });
});

describe('Mofa, Otra vez, Tormento, Rencor', () => {
    const growl = status('growl', { statChanges: [{ stat: 'attack', change: -1 }] });
    test('Mofa impide los movimientos de estado unos turnos', () => {
        const enemy = mon({ moves: [move(), growl] });
        const r = turn(status('taunt'), growl, { enemy });
        expect(r.enemy.volatile.taunt).toBeTruthy();
        expect(r.events.find((e) => e.type === 'cant-move')).toMatchObject({ side: 'enemy', reason: 'taunt' });
        expect(moveRestrictions(r.enemy)).toEqual({ growl: 'taunt' });
        let next = turn(null, null, { player: r.player, enemy: r.enemy });
        next = turn(null, null, { player: next.player, enemy: next.enemy });
        expect(next.enemy.volatile.taunt).toBeUndefined();
    });
    test('Otra vez obliga a repetir el último movimiento del rival', () => {
        const scratch = move({ name: 'scratch', label: 'Arañazo' });
        const enemy = mon({ moves: [scratch, growl], volatile: { lastMove: 'growl' } });
        const r = turn(status('encore'), null, { enemy });
        expect(r.enemy.volatile.encore).toMatchObject({ move: 'growl' });
        // Elige Arañazo, pero usa Gruñido
        const r2 = turn(null, scratch, { player: r.player, enemy: r.enemy });
        expect(r2.events.find((e) => e.type === 'move' && e.side === 'enemy').move).toBe('growl');
        expect(() => pickPlayerMove(r2.enemy, 0)).toThrow(/Otra vez/);
    });
    test('Otra vez falla si el rival aún no ha hecho nada', () => {
        expect(moveEvent(turn(status('encore'), null)).noEffect).toBe(true);
    });
    test('Tormento: no puede repetir el mismo movimiento seguido', () => {
        const r = turn(status('torment'), move(), { enemy: tank() });
        expect(r.enemy.volatile.torment).toBe(true);
        const r2 = turn(null, move(), { player: r.player, enemy: r.enemy });
        expect(r2.events.find((e) => e.type === 'cant-move')).toMatchObject({ side: 'enemy', reason: 'torment' });
    });
    test('Rencor quita PP al último movimiento del rival', () => {
        const enemy = mon({ moves: [move({ ppLeft: 10 })], volatile: { lastMove: 'tackle' } });
        const r = turn(status('spite'), null, { enemy });
        expect(r.enemy.moves[0].ppLeft).toBe(8);
        expect(r.events.find((e) => e.type === 'spite')).toMatchObject({ amount: 2 });
    });
});

describe('Mismo destino y Legado', () => {
    test('si le debilitan tras usar Mismo destino, el atacante cae también', () => {
        const r = turn(status('destiny-bond'), move({ power: 250 }), { player: fast({ hp: 10 }), enemy: tank() });
        expect(r.player.hp).toBe(0);
        expect(r.enemy.hp).toBe(0);
        expect(types(r.events)).toContain('destiny-bond');
    });
    test('Mismo destino se pasa en cuanto vuelve a moverse', () => {
        const r = turn(status('destiny-bond'), null);
        const r2 = turn(move(), null, { player: r.player, enemy: r.enemy });
        expect(r2.player.volatile.destinyBond).toBeUndefined();
    });
    test('Legado deja sin PP el movimiento que le debilita', () => {
        const r = turn(status('grudge'), move({ power: 250 }), { player: fast({ hp: 10 }), enemy: tank() });
        expect(r.player.hp).toBe(0);
        expect(r.enemy.moves[0].ppLeft).toBe(0);
    });
});

describe('Reserva, Escupir, Tragar, Deseo, Más psique', () => {
    test('Reserva acumula hasta 3; Escupir pega más cuantas más haya y las gasta', () => {
        let r = turn(status('stockpile'), null, { enemy: tank() });
        r = turn(status('stockpile'), null, { player: r.player, enemy: r.enemy });
        expect(r.player.volatile.stockpile).toBe(2);
        const spitUp = move({ name: 'spit-up', power: null, damageClass: 'special' });
        const one = moveEvent(turn(spitUp, null, { player: fast({ volatile: { stockpile: 1 } }), enemy: tank() })).damage;
        const r2 = turn(spitUp, null, { player: r.player, enemy: r.enemy });
        expect(moveEvent(r2).damage).toBeGreaterThan(one * 1.5);
        expect(r2.player.volatile.stockpile).toBeUndefined();
        expect(moveEvent(turn(spitUp, null)).failed).toBe(true);
    });
    test('Tragar cura según las Reservas', () => {
        const r = turn(status('swallow'), null, { player: fast({ hp: 1, volatile: { stockpile: 2 } }) });
        expect(r.player.hp).toBe(51);
        expect(r.player.volatile.stockpile).toBeUndefined();
    });
    test('Deseo cura al final del turno siguiente a quien esté luchando', () => {
        const r = turn(status('wish'), null, { player: fast({ hp: 10 }) });
        expect(r.player.hp).toBe(10);
        const r2 = turn(null, null, { player: { ...r.player, name: 'pikachu', hp: 20 }, enemy: r.enemy, field: r.field });
        expect(r2.player.hp).toBe(70);
        expect(types(r2.events)).toContain('wish-granted');
    });
    test('Más psique copia las etapas del rival', () => {
        const r = turn(status('psych-up'), null, { enemy: mon({ stages: { attack: 2, speed: -1 } }) });
        expect(r.player.stages).toMatchObject({ attack: 2, speed: -1 });
    });
});

describe('Relevo y Púas', () => {
    test('Relevo solo funciona si hay a quién sacar, y pasa etapas y efectos', () => {
        expect(moveEvent(turn(status('baton-pass'), null)).noEffect).toBe(true);
        const player = fast({ stages: { attack: 2 }, volatile: { focusEnergy: true, toxic: 2 } });
        const r = turn(status('baton-pass'), null, { player, canSwitch: { player: true } });
        expect(r.batonPass).toBe('player');
        const baton = batonPassOf(r.player);
        expect(baton.stages.attack).toBe(2);
        expect(baton.volatile).toEqual({ focusEnergy: true });
    });
    test('Púas: hasta 3 capas; hieren al que entra (no a los voladores)', () => {
        let r = turn(status('spikes'), null);
        expect(r.field.enemy.spikes).toBe(1);
        r = turn(status('spikes'), null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(r.field.enemy.spikes).toBe(2);
        // No caducan con los turnos
        r = turn(null, null, { player: r.player, enemy: r.enemy, field: r.field });
        expect(r.field.enemy.spikes).toBe(2);
        const entering = turn(null, null, { enemy: mon({ name: 'geodude', hp: 120, maxHp: 120 }), field: r.field });
        expect(entering.events.find((e) => e.type === 'spikes-damage')).toMatchObject({ side: 'enemy', damage: 20 });
        const flyer = turn(null, null, { enemy: mon({ types: ['flying'] }), field: r.field });
        expect(types(flyer.events)).not.toContain('spikes-damage');
    });
});

describe('objetos: Ladrón, Desarme, Truco, Reciclaje', () => {
    test('Ladrón se queda el objeto del rival si no lleva ninguno', () => {
        const r = turn(move({ name: 'thief', type: 'dark', power: 40 }), null, { enemy: tank({ heldItem: 'leftovers' }) });
        expect(r.player.heldItem).toBe('leftovers');
        expect(r.enemy.heldItem).toBeNull();
    });
    test('Desarme quita el objeto al rival', () => {
        const r = turn(move({ name: 'knock-off', type: 'dark', power: 20 }), null, { enemy: tank({ heldItem: 'leftovers' }) });
        expect(r.enemy.heldItem).toBeNull();
        expect(types(r.events)).toContain('knocked-off');
    });
    test('Truco intercambia los objetos', () => {
        const r = turn(status('trick'), null, { player: fast({ heldItem: 'choice-band' }), enemy: mon({ heldItem: 'leftovers' }) });
        expect(r.player.heldItem).toBe('leftovers');
        expect(r.enemy.heldItem).toBe('choice-band');
    });
    test('Reciclaje recupera el objeto gastado', () => {
        const r = turn(status('recycle'), null, { player: fast({ heldItem: null, volatile: { usedItem: 'oran-berry' } }) });
        expect(r.player.heldItem).toBe('oran-berry');
        expect(moveEvent(turn(status('recycle'), null)).noEffect).toBe(true);
    });
    test('Día de pago deja monedas', () => {
        const r = turn(move({ name: 'pay-day', power: 40 }), null, { enemy: tank() });
        expect(r.events.find((e) => e.type === 'pay-day')).toMatchObject({ side: 'player', amount: 100 });
    });
});

describe('Furia, Alboroto, Puño certero, Persecución', () => {
    test('Furia: cada golpe que recibe le sube el ataque', () => {
        const rage = move({ name: 'rage', power: 20 });
        const r = turn(rage, move(), { player: fast({ hp: 300, maxHp: 300 }), enemy: tank() });
        expect(types(r.events)).toContain('rage');
        expect(r.player.stages.attack).toBe(1);
    });
    test('Alboroto despierta, impide dormir y ata unos turnos', () => {
        const uproar = move({ name: 'uproar', power: 50, damageClass: 'special' });
        const hypnosis = status('hypnosis', { ailment: 'sleep', type: 'psychic' });
        const r = turn(uproar, hypnosis, { player: fast({ moves: [uproar] }), enemy: tank({ status: 'sleep', sleepTurns: 3, stats: { attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 10 } }) });
        expect(r.player.volatile.uproar).toBeTruthy();
        expect(r.enemy.status).toBeNull();
        expect(r.player.status).toBeNull();
        expect(r.events.find((e) => e.type === 'blocked')).toMatchObject({ reason: 'uproar' });
        expect(pickPlayerMove(r.player, 0).name).toBe('uproar');
    });
    test('Puño certero falla si le golpean antes', () => {
        const focusPunch = move({ name: 'focus-punch', type: 'fighting', power: 150, priority: -3 });
        const r = turn(focusPunch, move(), { enemy: tank() });
        expect(types(r.events)).toContain('focus');
        expect(types(r.events)).toContain('focus-lost');
        expect(r.player.hp).toBeLessThan(100); // el Placaje del rival pega primero...
        expect(r.enemy.hp).toBe(999); // ...y el Puño no llega
        expect(r.events.filter((e) => e.type === 'move' && e.side === 'player')).toHaveLength(0);
        const calm = turn(focusPunch, null, { enemy: tank() });
        expect(moveEvent(calm).damage).toBeGreaterThan(0);
    });
    test('sin final de turno (Persecución): ni venenos ni clima', () => {
        const r = turn(null, move({ name: 'pursuit', type: 'dark', power: 80 }), { player: fast({ status: 'poison' }), endTurn: false });
        expect(types(r.events)).not.toContain('residual');
        expect(r.player.hp).toBeLessThan(100);
    });
});

describe('inteligencia del rival', () => {
    const mid = () => 0.5; // sin el 12 % de elección al azar
    const pick = (user, target, ctx = {}) => chooseEnemyMove(user, target, mid, { smart: true, ...ctx }).name;
    const sleepPowder = status('sleep-powder', { ailment: 'sleep', accuracy: 75, type: 'grass' });
    const toxic = status('toxic', { type: 'poison', ailment: 'poison', accuracy: 90 });
    const recover = status('recover', { healing: 50, target: 'user' });
    const swordsDance = status('swords-dance', { statChanges: [{ stat: 'attack', change: 2 }], statTarget: 'user', target: 'user' });
    const strong = move({ name: 'strength', label: 'Fuerza', power: 80 });

    test('remata si puede debilitar, aunque tenga movimientos de estado', () => {
        const user = mon({ moves: [sleepPowder, toxic, strong] });
        expect(pick(user, fast({ hp: 5 }))).toBe('strength');
    });
    test('si el rival está sano, prefiere dormirlo o envenenarlo antes que dar un golpe flojo', () => {
        const user = mon({ moves: [sleepPowder, move({ power: 20 })] });
        expect(pick(user, tank())).toBe('sleep-powder');
        // Ya dormido: dormir no sirve
        expect(scoreMove(user, tank({ status: 'sleep' }), sleepPowder)).toBe(0);
        expect(scoreMove(user, tank({ types: ['poison'] }), toxic)).toBe(0);
    });
    test('se cura con poca vida y no con mucha', () => {
        const user = mon({ moves: [recover, move({ power: 20 })] });
        expect(pick({ ...user, hp: 30 }, tank())).toBe('recover');
        expect(pick(user, tank())).toBe('tackle');
    });
    test('sube su ataque solo mientras esté bajo', () => {
        const user = mon({ moves: [swordsDance, move({ power: 20 })] });
        expect(pick(user, tank())).toBe('swords-dance');
        expect(pick({ ...user, stages: { attack: 4 } }, tank())).toBe('tackle');
    });
    test('no usa lo que falla ahora: Comesueños despierto, Sorpresa tarde, Escupir sin Reservas', () => {
        const dreamEater = move({ name: 'dream-eater', power: 100, drain: 50 });
        const fakeOut = move({ name: 'fake-out', power: 40, priority: 3, flinchChance: 100 });
        expect(scoreMove(mon(), tank(), dreamEater)).toBe(0);
        expect(scoreMove(mon({ volatile: { activeTurns: 2 } }), tank(), fakeOut)).toBe(0);
        expect(scoreMove(mon(), tank(), move({ name: 'spit-up', power: null }))).toBe(0);
        // El primer turno, Sorpresa sí
        expect(pick(mon({ moves: [fakeOut, move({ power: 30 })] }), tank())).toBe('fake-out');
    });
    test('Púas si al rival le quedan pokemon; Relevo con subidas y alguien a quien pasarlas', () => {
        const spikes = status('spikes');
        const weak = move({ power: 20 });
        expect(pick(mon({ moves: [spikes, weak] }), tank(), { targetTeamLeft: 3 })).toBe('spikes');
        expect(pick(mon({ moves: [spikes, weak] }), tank(), { targetTeamLeft: 0 })).toBe('tackle');
        const passer = mon({ stages: { attack: 2, speed: 2 }, moves: [status('baton-pass'), weak] });
        expect(pick(passer, tank(), { canSwitch: true })).toBe('baton-pass');
        expect(pick(passer, tank(), { canSwitch: false })).toBe('tackle');
    });
    test('Mismo destino cuando está a punto de caer y es más rápido', () => {
        const user = fast({ hp: 10, moves: [status('destiny-bond'), move({ power: 20 })] });
        expect(pick(user, tank())).toBe('destiny-bond');
    });
    test('dormido, Sonámbulo', () => {
        const user = mon({ status: 'sleep', sleepTurns: 2, moves: [status('sleep-talk'), strong] });
        expect(pick(user, tank())).toBe('sleep-talk');
    });
    test('los salvajes eligen al azar, pero no lo que no sirve', () => {
        const user = mon({ moves: [move({ name: 'dream-eater', power: 100 }), move()] });
        for (const r of [0, 0.5, 0.99]) expect(chooseEnemyMove(user, tank(), () => r).name).toBe('tackle');
    });
});

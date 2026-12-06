import { describe, test, expect } from '@jest/globals';
import { createMove } from './helpers/factories.js';
import { changeBadMoveForGoodMove } from '../src/controllers/pokemon/moveController.js';

/** Movimientos de los entrenadores: los flojos se cambian por buenos, pero se queda un buen movimiento de estado. */

const learnset = (...names) => names.map((name) => ({ name, level: 1, method: 'level-up' }));

describe('movimientos de los entrenadores', () => {
    test('conserva un buen movimiento de estado aunque haya ataques mejores', async () => {
        const toxic = await createMove({ name: 'toxic', power: 0 });
        const growl = await createMove({ name: 'growl', power: 0 });
        const tackle = await createMove({ name: 'tackle', power: 40 });
        const scratch = await createMove({ name: 'scratch', power: 40 });
        for (const name of ['strength', 'slam', 'headbutt']) await createMove({ name, power: 80 });
        const moves = learnset('toxic', 'growl', 'tackle', 'scratch', 'strength', 'slam', 'headbutt');
        const result = await changeBadMoveForGoodMove([toxic, growl, tackle, scratch], moves, 10, () => 0.9);
        const names = result.map((m) => m.name);
        expect(names).toContain('toxic');
        expect(names).not.toContain('growl');
    });

    test('sin ninguno, a veces aprende uno de los suyos en lugar del más flojo', async () => {
        await createMove({ name: 'thunder-wave', power: 0 });
        const tackle = await createMove({ name: 'tackle', power: 40 });
        const others = [];
        for (const name of ['strength', 'slam', 'headbutt']) others.push(await createMove({ name, power: 80 }));
        const moves = learnset('thunder-wave', 'tackle', 'strength', 'slam', 'headbutt');
        const result = await changeBadMoveForGoodMove([tackle, ...others], moves, 10, () => 0.1);
        expect(result.map((m) => m.name)).toEqual(expect.arrayContaining(['thunder-wave', 'strength', 'slam', 'headbutt']));
        const unlucky = await changeBadMoveForGoodMove([tackle, ...others], moves, 10, () => 0.9);
        expect(unlucky.map((m) => m.name)).not.toContain('thunder-wave');
    });
});

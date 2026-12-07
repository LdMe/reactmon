/** Vínculo: guardar lo que se gana (las reglas y los tramos, en config/bond.js). */
import Pokemon from './models/pokemon.js';
import { BOND_START, BOND_MAX } from './config/bond.js';

export * from './config/bond.js';

/** Suma vínculo a uno o varios pokemon (sin pasar de BOND_MAX). Guarda directamente. */
export const addBond = async (ids, amount) => {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    if (list.length === 0 || !amount) return;
    await Pokemon.updateMany({ _id: { $in: list } }, [{
        $set: { friendship: { $max: [0, { $min: [BOND_MAX, { $add: [{ $ifNull: ['$friendship', BOND_START] }, amount] }] }] } },
    }]);
};

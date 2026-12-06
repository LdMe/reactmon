/**
 * Equipo y PC: cuántos pokemon caben.
 *
 * Capacidad del PC = huecos gratis + cajas compradas.
 *   - Gratis: `base` + `perBadge` por medalla, hasta `maxFree`.
 *   - Compradas: cajas de `boxSize` huecos, hasta `maxBoxes`. La primera cuesta `boxPrice` y cada una
 *     siguiente, `priceGrowth` veces la anterior.
 * Las compradas van aparte de las de medallas: ganar medallas después no hace perder lo comprado.
 * Todo se ajusta en el panel (settings.pc).
 *
 * user.pcBoxes = cajas compradas.
 */
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import { addMoney } from './economy.js';

export const MAX_TEAM = 6;

const config = () => getSettings().pc;

const badgeCount = (user) => (user.badges || []).length;
const boxesBought = (user) => Math.max(0, Number(user.pcBoxes) || 0);

/** Huecos del PC que se tienen sin pagar (por medallas). */
export const freePcSlots = (user) => {
    const { base, perBadge, maxFree } = config();
    return Math.min(maxFree, base + perBadge * badgeCount(user));
};

/** Cuántos pokemon caben en el PC del usuario. */
export const pcCapacity = (user) => freePcSlots(user) + boxesBought(user) * config().boxSize;

/** Precio de la siguiente caja, o null si ya no se pueden comprar más. */
export const nextBoxPrice = (user) => {
    const { maxBoxes, boxPrice, priceGrowth } = config();
    const bought = boxesBought(user);
    if (bought >= maxBoxes) return null;
    return Math.round(boxPrice * priceGrowth ** bought);
};

/** ¿Cabe uno más en el PC? */
export const pcHasRoom = (user, extra = 1) => (user.savedPokemons?.length || 0) + extra <= pcCapacity(user);
export const teamHasRoom = (user) => (user.pokemons?.length || 0) < MAX_TEAM;
/** Equipo y PC llenos: no cabe ni uno más. */
export const storageFull = (user) => !teamHasRoom(user) && !pcHasRoom(user);

/** Lo que necesita el cliente para mostrar el PC. */
export const pcInfo = (user) => {
    const { boxSize, maxBoxes, perBadge, maxFree } = config();
    return {
        used: user.savedPokemons?.length || 0,
        capacity: pcCapacity(user),
        free: freePcSlots(user),
        // Huecos que aún darían las medallas (0 si ya se ha llegado al máximo gratis)
        perBadge: freePcSlots(user) < maxFree ? perBadge : 0,
        boxes: boxesBought(user),
        maxBoxes,
        boxSize,
        nextBoxPrice: nextBoxPrice(user),
        maxTeam: MAX_TEAM,
    };
};

/** Compra una caja más para el PC (no guarda: lo hace quien llama). */
export const buyPcBox = (user) => {
    const price = nextBoxPrice(user);
    if (price === null) throw new HttpError(409, 'Ya tienes todas las cajas que se pueden comprar');
    if ((user.money || 0) < price) throw new HttpError(409, `Necesitas ${price} monedas`);
    addMoney(user, -price, 'storage');
    user.pcBoxes = boxesBought(user) + 1;
    return pcInfo(user);
};

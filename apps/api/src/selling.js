/**
 * Vender al sistema: pokemon (por su valoración, ver valuation.js) y objetos (una parte de su precio).
 * Lo que se vende desaparece. No se pueden vender favoritos, pokemon en un intercambio abierto ni el
 * último del equipo.
 */
import Pokemon from './models/pokemon.js';
import HttpError from './utils/httpError.js';
import { Trade } from './trades.js';
import { allItems, addItems, countOf, getItem, shopEntry } from './items.js';
import { sellPrices } from './valuation.js';
import { getSettings } from './settings.js';
import { pcInfo } from './storage.js';
import { addMoney } from './economy.js';

/**
 * Vende pokemon del usuario. `from`: 'pc' (solo del PC, para vender varios) o 'any' (equipo o PC).
 * Con `strict`, cualquier pokemon que no se pueda vender da error; si no, se salta.
 * Devuelve { sold, skipped, money, earned, items, pc }. Guarda el usuario.
 */
export const sellPokemons = async (user, ids, { from = 'pc', strict = false } = {}) => {
    if (!Array.isArray(ids) || ids.length === 0) throw new HttpError(400, 'No has elegido ningún pokemon');
    const wanted = [...new Set(ids.map(String))];
    const inTeam = new Set(user.pokemons.map(String));
    const inPc = new Set(user.savedPokemons.map(String));
    const allowed = wanted.filter((id) => inPc.has(id) || (from === 'any' && inTeam.has(id)));
    const fail = (message) => { if (strict) throw new HttpError(409, message); };
    if (allowed.length < wanted.length) fail('Ese pokemon no es tuyo');

    const docs = await Pokemon.find({ _id: { $in: allowed }, owner: user._id });
    const busy = new Set((await Trade.find({ status: { $in: ['offered', 'answered'] }, $or: [{ fromPokemon: { $in: allowed } }, { toPokemon: { $in: allowed } }] }, { fromPokemon: 1, toPokemon: 1 }).lean())
        .flatMap((t) => [String(t.fromPokemon), String(t.toPokemon)]));
    let teamLeft = user.pokemons.length;
    const selling = [];
    for (const p of docs) {
        const id = String(p._id);
        if (p.favorite) { fail('Es uno de tus favoritos: quítale la marca antes de venderlo'); continue; }
        if (p.listed) { fail('Está a la venta en el mercado: retira la oferta antes'); continue; }
        if (busy.has(id)) { fail('Ese pokemon está en un intercambio'); continue; }
        if (inTeam.has(id)) {
            if (teamLeft <= 1) { fail('No puedes vender a tu último pokemon'); continue; }
            teamLeft -= 1;
        }
        selling.push(p);
    }

    const prices = await sellPrices(selling);
    const items = allItems();
    let earned = 0;
    let returned = 0;
    for (const p of selling) {
        earned += prices.get(String(p._id)) || 0;
        if (p.heldItem && items[p.heldItem]) {
            addItems(user, p.heldItem, 1);
            returned += 1;
        }
    }
    const sold = new Set(selling.map((p) => String(p._id)));
    await Pokemon.deleteMany({ _id: { $in: [...sold] } });
    user.pokemons = user.pokemons.filter((p) => !sold.has(String(p)));
    user.savedPokemons = user.savedPokemons.filter((p) => !sold.has(String(p)));
    addMoney(user, earned, 'sell');
    await user.save();
    return { sold: sold.size, skipped: wanted.length - sold.size, earned, money: user.money, items: returned, pc: pcInfo(user) };
};

/** Precio al que el sistema compra un objeto, o null si no se puede vender. */
export const itemSellPrice = (key) => {
    const item = allItems()[key];
    if (!item || item.noSell || item.kind === 'hm') return null;
    const entry = shopEntry(key);
    const price = entry.enabled && !item.notForSale ? entry.price : item.price;
    return Math.max(1, Math.floor((price || 0) * getSettings().economy.itemSellRate));
};

/** Vende `quantity` unidades de un objeto de la mochila. No guarda el usuario. */
export const sellItem = (user, key, quantity = 1) => {
    const item = getItem(key);
    const n = Number(quantity);
    if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'Cantidad no válida');
    const price = itemSellPrice(key);
    if (price === null) throw new HttpError(409, `${item.name} no se puede vender`);
    const have = countOf(user, key);
    if (have < n) throw new HttpError(409, `Solo tienes ${have}`);
    user.items.set(key, have - n);
    addMoney(user, price * n, 'sell');
    return { item: key, quantity: n, earned: price * n, money: user.money };
};

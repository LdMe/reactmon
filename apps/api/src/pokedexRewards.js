/**
 * Premios por completar la Pokédex: al registrar (capturar) cierto número de especies distintas.
 * user.pokedexRewards = [10, 25, ...] los ya cobrados.
 */
import HttpError from './utils/httpError.js';
import { addItems, allItems, MAX_ITEM_STACK, countOf } from './items.js';
import { MAX_POKEMON } from './config/pokemon.js';
import { givePack, packSources } from './packs.js';
import { addMoney } from './economy.js';

export const MILESTONES = [
    { count: 10, money: 1000, items: { 'great-ball': 5 } },
    { count: 25, money: 2500, items: { 'ultra-ball': 3, 'super-potion': 3 } },
    { count: 50, money: 5000, items: { 'ultra-ball': 5, revive: 2 } },
    { count: 75, money: 7500, items: { 'soothe-bell': 1, 'hyper-potion': 3 } },
    { count: 100, money: 10000, items: { 'link-cable': 1, 'ultra-ball': 10 } },
    { count: 151, money: 15000, items: { 'sun-stone': 1, 'moon-stone': 1, revive: 5 } },
    { count: 200, money: 20000, items: { 'kings-rock': 1, 'metal-coat': 1 } },
    { count: 251, money: 30000, items: { 'dragon-scale': 1, 'up-grade': 1, 'ultra-ball': 20 } },
    { count: 300, money: 40000, items: { 'deep-sea-tooth': 1, 'deep-sea-scale': 1 } },
    { count: 386, money: 60000, items: { 'prism-scale': 1, 'hyper-potion': 10, revive: 10 } },
].filter((m) => m.count <= MAX_POKEMON);

const capturedCount = (user) => new Set(user.capturedPokemons || []).size;

export const pokedexRewardsView = (user) => {
    const captured = capturedCount(user);
    const claimed = user.pokedexRewards || [];
    return {
        captured,
        total: MAX_POKEMON,
        milestones: MILESTONES.map((m) => ({
            ...m,
            itemList: Object.entries(m.items).map(([key, qty]) => ({ key, qty, name: allItems()[key]?.name || key })),
            reached: captured >= m.count,
            claimed: claimed.includes(m.count),
        })),
    };
};

export const claimPokedexReward = async (user, count) => {
    const milestone = MILESTONES.find((m) => m.count === Number(count));
    if (!milestone) throw new HttpError(404, 'Ese premio no existe');
    if ((user.pokedexRewards || []).includes(milestone.count)) throw new HttpError(409, 'Ya has cobrado este premio');
    if (capturedCount(user) < milestone.count) throw new HttpError(409, `Te faltan especies: necesitas ${milestone.count}`);
    addMoney(user, milestone.money, 'pokedex');
    for (const [key, qty] of Object.entries(milestone.items)) {
        addItems(user, key, Math.min(qty, MAX_ITEM_STACK - countOf(user, key)) || 0);
    }
    user.pokedexRewards = [...(user.pokedexRewards || []), milestone.count];
    givePack(user, packSources().pokedex);
    await user.save();
    return pokedexRewardsView(user);
};

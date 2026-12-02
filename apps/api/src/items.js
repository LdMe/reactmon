import Pokemon from './models/pokemon.js';
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import { eventMultiplierSync } from './events.js';
import pokemonController from './controllers/pokemon/pokemonController.js';
import evolutionController from './controllers/pokemon/evolutionController.js';

/**
 * Catálogo de objetos. `kind`:
 *   heal    cura `amount` PS (no a un pokemon debilitado)
 *   cure    quita el estado alterado
 *   revive  revive con la mitad de los PS
 *   ball    para capturar; `multiplier` sobre la probabilidad
 *   evolve  hace evolucionar a los pokemon que evolucionan con ese objeto. `trigger`:
 *           (ninguno)   piedras: evolución "use-item" con ese objeto
 *           trade       Cable de enlace: evolución por intercambio sin objeto
 *           trade-item  evolución por intercambio llevando ese objeto (Roca del rey...)
 *           friendship  Campana alivio: evolución por amistad (Eevee: Espeon de día, Umbreon de noche)
 */
export const ITEMS = {
    'potion': { name: 'Poción', price: 200, kind: 'heal', amount: 20, description: 'Cura 20 PS.' },
    'super-potion': { name: 'Superpoción', price: 600, kind: 'heal', amount: 60, description: 'Cura 60 PS.' },
    'hyper-potion': { name: 'Hiperpoción', price: 1200, kind: 'heal', amount: 200, description: 'Cura 200 PS.' },
    'full-heal': { name: 'Cura total', price: 400, kind: 'cure', description: 'Cura cualquier estado alterado.' },
    'revive': { name: 'Revivir', price: 1500, kind: 'revive', description: 'Revive a un pokemon debilitado con la mitad de sus PS.' },
    'poke-ball': { name: 'Poké Ball', price: 200, kind: 'ball', multiplier: 1, description: 'Para capturar pokemon salvajes.' },
    'great-ball': { name: 'Super Ball', price: 600, kind: 'ball', multiplier: 1.5, description: 'Captura mejor que una Poké Ball.' },
    'ultra-ball': { name: 'Ultra Ball', price: 1200, kind: 'ball', multiplier: 2, description: 'Captura mucho mejor que una Poké Ball.' },
    'fire-stone': { name: 'Piedra fuego', price: 2100, kind: 'evolve', description: 'Hace evolucionar a algunos pokemon.' },
    'water-stone': { name: 'Piedra agua', price: 2100, kind: 'evolve', description: 'Hace evolucionar a algunos pokemon.' },
    'thunder-stone': { name: 'Piedra trueno', price: 2100, kind: 'evolve', description: 'Hace evolucionar a algunos pokemon.' },
    'leaf-stone': { name: 'Piedra hoja', price: 2100, kind: 'evolve', description: 'Hace evolucionar a algunos pokemon.' },
    'moon-stone': { name: 'Piedra lunar', price: 2100, kind: 'evolve', description: 'Hace evolucionar a algunos pokemon.' },
    'sun-stone': { name: 'Piedra solar', price: 2100, kind: 'evolve', description: 'Hace evolucionar a algunos pokemon (Gloom, Sunkern).' },
    'link-cable': { name: 'Cable de enlace', price: 3000, kind: 'evolve', trigger: 'trade', description: 'Hace evolucionar a los pokemon que evolucionan por intercambio.' },
    'soothe-bell': { name: 'Campana alivio', price: 2500, kind: 'evolve', trigger: 'friendship', description: 'Hace evolucionar a los pokemon que evolucionan por amistad (Golbat, Chansey, Eevee...).' },
    'kings-rock': { name: 'Roca del rey', price: 3000, kind: 'evolve', trigger: 'trade-item', description: 'Poliwhirl y Slowpoke evolucionan por intercambio con ella.' },
    'metal-coat': { name: 'Revestimiento metálico', price: 3000, kind: 'evolve', trigger: 'trade-item', description: 'Onix y Scyther evolucionan por intercambio con él.' },
    'dragon-scale': { name: 'Escama dragón', price: 3000, kind: 'evolve', trigger: 'trade-item', description: 'Seadra evoluciona por intercambio con ella.' },
    'up-grade': { name: 'Mejora', price: 3000, kind: 'evolve', trigger: 'trade-item', description: 'Porygon evoluciona por intercambio con ella.' },
    'deep-sea-tooth': { name: 'Diente marino', price: 3000, kind: 'evolve', trigger: 'trade-item', description: 'Clamperl evoluciona en Huntail por intercambio con él.' },
    'deep-sea-scale': { name: 'Escama marina', price: 3000, kind: 'evolve', trigger: 'trade-item', description: 'Clamperl evoluciona en Gorebyss por intercambio con ella.' },
    'prism-scale': { name: 'Escama bella', price: 3000, kind: 'evolve', trigger: 'trade-item', description: 'Feebas evoluciona en Milotic con ella.' },
};

export const MAX_ITEM_STACK = 99;

/** Lo que recibe un usuario nuevo (o al reiniciar): se configura en Ajustes del panel de administración. */
export const startingItems = () => ({ ...getSettings().startingItems });
export const startingMoney = () => getSettings().startingMoney;

/** Precio actual y si está a la venta (Ajustes > Tienda; si no, el del catálogo). */
export const shopEntry = (key) => {
    const item = getItem(key);
    const custom = getSettings().shop?.[key];
    return { price: custom?.price ?? item.price, enabled: custom?.enabled ?? true };
};

/** Catálogo de la tienda con los precios actuales (solo lo que está a la venta). */
export const shopCatalog = () => Object.entries(ITEMS)
    .map(([key, item]) => ({ key, ...item, ...shopEntry(key) }))
    .filter((item) => item.enabled);

/** Dinero por debilitar a un rival y bonus por ganar un gimnasio. */
const withMoneyMultiplier = (amount) => Math.round(amount * getSettings().multipliers.money * eventMultiplierSync('money'));
export const moneyForKo = (enemyLevel, kind) => withMoneyMultiplier(enemyLevel * (kind === 'wild' ? 15 : 30));
export const moneyForGym = (gymMaxLevel) => withMoneyMultiplier((gymMaxLevel || 10) * 100);

/** Bonus de captura por estado alterado. */
export const statusCaptureBonus = (status) =>
    (['sleep', 'freeze'].includes(status) ? 2 : ['paralysis', 'poison', 'burn'].includes(status) ? 1.5 : 1);

export const getItem = (key) => {
    const item = ITEMS[key];
    if (!item) throw new HttpError(400, 'Ese objeto no existe');
    return item;
};

export const countOf = (user, key) => user.items?.get(key) || 0;

/** Gasta un objeto de la mochila del usuario (sin guardar). */
export const consume = (user, key) => {
    const count = countOf(user, key);
    if (count <= 0) throw new HttpError(409, `No te quedan ${getItem(key).name}`);
    user.items.set(key, count - 1);
};

export const addItems = (user, key, quantity) => {
    getItem(key);
    const total = countOf(user, key) + quantity;
    if (total > MAX_ITEM_STACK) throw new HttpError(409, `No puedes llevar más de ${MAX_ITEM_STACK}`);
    user.items.set(key, total);
};

/** Compra en la tienda. */
export const buy = async (user, key, quantity) => {
    getItem(key);
    const { price, enabled } = shopEntry(key);
    if (!enabled) throw new HttpError(409, 'Ese objeto no está a la venta');
    const n = Number(quantity);
    if (!Number.isInteger(n) || n < 1 || n > MAX_ITEM_STACK) throw new HttpError(400, 'Cantidad no válida');
    const cost = price * n;
    if ((user.money || 0) < cost) throw new HttpError(409, 'No tienes dinero suficiente');
    addItems(user, key, n);
    user.money -= cost;
    await user.save();
};

/** Siguiente evolución que se consigue con este objeto, o null (ver evolutionController). */
export const evolutionWithItem = (pokemon, key) => evolutionController.evolutionWithItem(pokemon, key, getItem(key));

/**
 * Usa un objeto de curación sobre un documento Pokemon (sin guardar).
 * Devuelve el evento para el combate/la interfaz. Lanza si no tiene efecto.
 */
export const applyHealingItem = (pokemon, key) => {
    const item = getItem(key);
    if (item.kind === 'heal') {
        if (pokemon.hp <= 0) throw new HttpError(409, `${pokemon.name} está debilitado`);
        const amount = Math.min(item.amount, pokemon.maxHp - pokemon.hp);
        if (amount <= 0) throw new HttpError(409, `${pokemon.name} ya tiene todos sus PS`);
        pokemon.hp += amount;
        return { type: 'item', item: key, itemName: item.name, pokemon: pokemon.name, amount, hp: pokemon.hp };
    }
    if (item.kind === 'cure') {
        if (pokemon.hp <= 0) throw new HttpError(409, `${pokemon.name} está debilitado`);
        if (!pokemon.status) throw new HttpError(409, `${pokemon.name} no tiene ningún estado alterado`);
        pokemon.status = null;
        pokemon.sleepTurns = 0;
        return { type: 'item', item: key, itemName: item.name, pokemon: pokemon.name, cured: true };
    }
    if (item.kind === 'revive') {
        if (pokemon.hp > 0) throw new HttpError(409, `${pokemon.name} no está debilitado`);
        pokemon.hp = Math.max(1, Math.floor(pokemon.maxHp / 2));
        pokemon.status = null;
        pokemon.sleepTurns = 0;
        return { type: 'item', item: key, itemName: item.name, pokemon: pokemon.name, revived: true, hp: pokemon.hp };
    }
    throw new HttpError(400, `${item.name} no se usa así`);
};

/**
 * Usa un objeto fuera de combate sobre un pokemon del usuario: curación o evolución.
 */
export const useItemOutsideBattle = async (user, key, pokemonId) => {
    const item = getItem(key);
    if (item.kind === 'ball') throw new HttpError(400, 'Las Poké Balls se usan en combate');
    if (countOf(user, key) <= 0) throw new HttpError(409, `No te quedan ${item.name}`);
    const pokemon = await Pokemon.findById(pokemonId).catch(() => null);
    if (!pokemon || String(pokemon.owner) !== String(user._id)) throw new HttpError(404, 'Pokemon no encontrado');

    let event;
    if (item.kind === 'evolve') {
        // La cadena se lee de nuevo: las guardadas en pokemon antiguos no tienen las ramas
        const fresh = await evolutionController.getEvolutions(pokemon).catch(() => null);
        if (fresh?.length) pokemon.evolutions = fresh;
        const evolvesTo = evolutionWithItem(pokemon, key);
        if (!evolvesTo) throw new HttpError(409, `${item.name} no tiene efecto en ${pokemon.name}`);
        const evolved = await pokemonController.evolveTo(pokemon._id, evolvesTo);
        // Si algo falla, el objeto no se gasta
        if (!evolved || evolved.name !== evolvesTo) throw new HttpError(503, 'No se ha podido completar la evolución');
        event = { type: 'evolve', from: pokemon.name, to: evolved.name, item: key, itemName: item.name };
    } else {
        event = applyHealingItem(pokemon, key);
        await pokemon.save();
    }
    consume(user, key);
    await user.save();
    return { event, pokemon: await Pokemon.findById(pokemon._id) };
};

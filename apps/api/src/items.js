import Pokemon from './models/pokemon.js';
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import { eventMultiplierSync, activeEvents } from './events.js';
import pokemonController from './controllers/pokemon/pokemonController.js';
import evolutionController from './controllers/pokemon/evolutionController.js';
import { gainXp, xpToNext } from './battle/experience.js';
import { trackMissions, happeningsFromEvents, todayKey, TIME_ZONE } from './missions.js';
import { getMoveData } from './controllers/pokemon/moveController.js';
import { timeFor } from './testMode.js';
import { spawnTable, rarityAt, TIMES } from './spawns.js';
import { getMaxHp } from './controllers/pokemon/statsController.js';
import { registerCaught } from './pokedex.js';
import { addMoney } from './economy.js';


/**
 * Catálogo de objetos. `kind`:
 *   heal    cura `amount` PS (0 = todos; no a un pokemon debilitado); con `cures`, también el estado
 *   cure    quita el estado alterado (con `status`, solo ese: Antídoto, Antiparalizador...)
 *   revive  revive con `fraction` de los PS (la mitad si no se indica)
 *   level   sube `levels` niveles (fuera de combate, sin pasar del nivel máximo del entrenador)
 *   pp      devuelve `amount` PP a cada movimiento (0 = todos)
 *   ball    para capturar; `multiplier` sobre la probabilidad
 *   tm      MT: enseña `move` a un pokemon que pueda aprenderlo y se gasta
 *   hm      MO: como una MT, pero no se gasta
 *   held    objeto para equipar a un pokemon (efecto en combate, ver battle/traits.js)
 *   reminder  Escama corazón: recuerda un movimiento que el pokemon aprendía a su nivel o antes; se gasta
 *   incense Incienso: en la zona actual, los siguientes `encounters` salvajes salen como siguiendo un rastro
 *           (más rareza y más shiny, ver explore.js). Se suma al rastro que haya en la zona.
 *   lure    Cebo: se elige un tipo y en la zona actual, durante `encounters` salvajes, salen muchos más
 *           pokemon de ese tipo (ver useLure en explore.js)
 *   rod     caña de pescar (`tier` 1-3): no se gasta; se usa en los sitios de pesca (ver fishing.js)
 *   breeding  objeto de cría: se equipa como un `held` y hace efecto (y se gasta) al salir un huevo en la
 *           guardería (ver config/breeding.js)
 *   vitamin sube `step` el multiplicador de la stat `stat` (0 = PS ... 5 = velocidad), solo hasta 1 (la media)
 *   evolve  hace evolucionar a los pokemon que evolucionan con ese objeto. `trigger`:
 *           (ninguno)   piedras: evolución "use-item" con ese objeto
 *           trade       Cable de enlace: evolución por intercambio sin objeto
 *           trade-item  evolución por intercambio llevando ese objeto (Roca del rey...)
 *           friendship  Campana alivio: evolución por amistad (Eevee: Espeon de día, Umbreon de noche)
 */
/**
 * MT y MO: [movimiento, nombre, precio]. Precio null = no se vende (solo como premio de gimnasio o sobre).
 * Las MT se gastan al usarlas; las MO no.
 */
const TMS = [
    ['toxic', 'Tóxico', 3000], ['thunder-wave', 'Onda trueno', 2000], ['protect', 'Protección', 3000],
    ['double-team', 'Doble equipo', 2000], ['rest', 'Descanso', 3000], ['dig', 'Excavar', 3000],
    ['water-pulse', 'Hidropulso', 3000], ['bullet-seed', 'Semilladora', 3000], ['aerial-ace', 'Golpe aéreo', 3000],
    ['brick-break', 'Demolición', 4000], ['rock-slide', 'Avalancha', 4000], ['iron-tail', 'Cola férrea', 4000],
    ['return', 'Retribución', 4000], ['body-slam', 'Golpe cuerpo', 4000],
    ['thunderbolt', 'Rayo', null], ['ice-beam', 'Rayo hielo', null], ['flamethrower', 'Lanzallamas', null],
    ['psychic', 'Psíquico', null], ['earthquake', 'Terremoto', null], ['shadow-ball', 'Bola sombra', null],
    ['sludge-bomb', 'Bomba lodo', null], ['solar-beam', 'Rayo solar', null], ['hyper-beam', 'Hiperrayo', null],
];
const HMS = [
    ['cut', 'Corte'], ['fly', 'Vuelo'], ['surf', 'Surf'], ['strength', 'Fuerza'], ['flash', 'Destello'],
    ['rock-smash', 'Golpe roca'], ['waterfall', 'Cascada'],
];
// Tipo de cada movimiento, solo para el icono de la MT/MO (sprites tm-<tipo> de PokeAPI)
const MACHINE_TYPES = {"toxic": "poison", "thunder-wave": "electric", "protect": "normal", "double-team": "normal", "rest": "psychic", "dig": "ground", "water-pulse": "water", "bullet-seed": "grass", "aerial-ace": "flying", "brick-break": "fighting", "rock-slide": "rock", "iron-tail": "steel", "return": "normal", "body-slam": "normal", "thunderbolt": "electric", "ice-beam": "ice", "flamethrower": "fire", "psychic": "psychic", "earthquake": "ground", "shadow-ball": "ghost", "sludge-bomb": "poison", "solar-beam": "grass", "hyper-beam": "normal", "cut": "normal", "fly": "flying", "surf": "water", "strength": "normal", "flash": "normal", "rock-smash": "fighting", "waterfall": "water"};
const machines = () => Object.fromEntries([
    ...TMS.map(([move, label, price]) => [`tm-${move}`, {
        name: `MT ${label}`, price: price ?? 10000, kind: 'tm', move, icon: `tm-${MACHINE_TYPES[move] || 'normal'}`, ...(price ? {} : { notForSale: true }),
        description: `Enseña ${label} a un pokemon que pueda aprenderlo. Se gasta al usarla.`,
    }]),
    ...HMS.map(([move, label]) => [`hm-${move}`, {
        name: `MO ${label}`, price: 10000, kind: 'hm', move, notForSale: true, icon: `hm-${MACHINE_TYPES[move] || 'normal'}`,
        description: `Enseña ${label} a un pokemon que pueda aprenderlo. No se gasta.`,
    }]),
]);
export const MACHINE_KINDS = ['tm', 'hm'];
/** MT de élite: las que no se venden (Rayo, Terremoto...). En los sobres solo salen ya avanzada la región (ver packs.js). */
export const isEliteMachine = (key) => {
    const item = allItems()[key];
    return Boolean(item && item.kind === 'tm' && item.notForSale);
};

/** Objetos para equipar: [clave, nombre, precio (null = no se vende), descripción]. */
const HELD = [
    ['oran-berry', 'Baya Aranja', 300, 'Equipada: con la mitad de la vida o menos, se la come y recupera 10 PS.'],
    ['sitrus-berry', 'Baya Zidra', 1500, 'Equipada: con la mitad de la vida o menos, se la come y recupera un cuarto de sus PS.'],
    ['lum-berry', 'Baya Ziuela', 1500, 'Equipada: se la come para curarse en cuanto sufre un estado alterado.'],
    ['leftovers', 'Restos', null, 'Equipada: recupera un poco de vida al final de cada turno.'],
    ['quick-claw', 'Garra Rápida', 4000, 'Equipada: a veces le deja atacar primero.'],
    ['exp-share', 'Repartir Exp.', 3000, 'Equipado: aunque no luche, se lleva la mitad de la experiencia de cada rival debilitado (la otra mitad, para los que han luchado).'],
    ['focus-sash', 'Banda Focus', null, 'Equipada: con la vida llena, aguanta un golpe que le debilitaría (se gasta).'],
    ['choice-band', 'Cinta Elegida', null, 'Equipada: +50 % de ataque, pero solo puede usar el primer movimiento que elija.'],
    ['choice-specs', 'Gafas Elegidas', null, 'Equipada: +50 % de ataque especial, pero solo puede usar el primer movimiento que elija.'],
    ['choice-scarf', 'Pañuelo Elegido', null, 'Equipada: +50 % de velocidad, pero solo puede usar el primer movimiento que elija.'],
    ['life-orb', 'Vidasfera', null, 'Equipada: sus ataques pegan un 30 % más, pero pierde un poco de vida con cada uno.'],
    ['expert-belt', 'Cinta Experto', null, 'Equipada: sus ataques muy eficaces pegan un 20 % más.'],
    ...Object.entries({
        'silk-scarf': ['Pañuelo Seda', 'normal'], charcoal: ['Carbón', 'fuego'], 'mystic-water': ['Agua Mística', 'agua'],
        'miracle-seed': ['Semilla Milagro', 'planta'], magnet: ['Imán', 'eléctrico'], 'never-melt-ice': ['Antiderretir', 'hielo'],
        'black-belt': ['Cinturón Negro', 'lucha'], 'poison-barb': ['Flecha Venenosa', 'veneno'], 'soft-sand': ['Arena Fina', 'tierra'],
        'sharp-beak': ['Pico Afilado', 'volador'], 'twisted-spoon': ['Cuchara Torcida', 'psíquico'], 'silver-powder': ['Polvo Plata', 'bicho'],
        'hard-stone': ['Piedra Dura', 'roca'], 'spell-tag': ['Hechizo', 'fantasma'], 'dragon-fang': ['Colmillo Dragón', 'dragón'],
        'black-glasses': ['Gafas de Sol', 'siniestro'],
    }).map(([key, [name, type]]) => [key, name, 3000, `Equipada: sus movimientos de tipo ${type} pegan un 20 % más.`]),
];
const heldItems = () => Object.fromEntries(HELD.map(([key, name, price, description]) => [key, {
    name, price: price ?? 10000, kind: 'held', description, ...(price ? {} : { notForSale: true }),
}]));

/** Vitaminas: [clave, nombre, stat (0 = PS ... 5 = velocidad), qué sube]. Solo arreglan: hasta la media. */
const VITAMINS = [
    ['hp-up', 'Más PS', 0, 'los PS'], ['protein', 'Proteína', 1, 'el ataque'], ['iron', 'Hierro', 2, 'la defensa'],
    ['calcium', 'Calcio', 3, 'el ataque especial'], ['zinc', 'Zinc', 4, 'la defensa especial'], ['carbos', 'Carburante', 5, 'la velocidad'],
];
export const VITAMIN_STEP = 0.03;
export const VITAMIN_CAP = 1;
const vitamins = () => Object.fromEntries(VITAMINS.map(([key, name, stat, what]) => [key, {
    name, price: 2000, kind: 'vitamin', stat, step: VITAMIN_STEP,
    description: `Mejora un poco ${what} de un pokemon que la tenga por debajo de la media de su especie (no pasa de la media).`,
}]));

export const ITEMS = {
    'potion': { name: 'Poción', price: 200, kind: 'heal', amount: 20, description: 'Cura 20 PS.' },
    'super-potion': { name: 'Superpoción', price: 600, kind: 'heal', amount: 60, description: 'Cura 60 PS.' },
    'hyper-potion': { name: 'Hiperpoción', price: 1200, kind: 'heal', amount: 200, description: 'Cura 200 PS.' },
    'antidote': { name: 'Antídoto', price: 100, kind: 'cure', status: 'poison', description: 'Cura el envenenamiento.' },
    'paralyze-heal': { name: 'Antiparalizador', price: 200, kind: 'cure', status: 'paralysis', description: 'Cura la parálisis.' },
    'awakening': { name: 'Despertar', price: 150, kind: 'cure', status: 'sleep', description: 'Despierta a un pokemon dormido.' },
    'burn-heal': { name: 'Antiquemar', price: 200, kind: 'cure', status: 'burn', description: 'Cura las quemaduras.' },
    'ice-heal': { name: 'Antihielo', price: 150, kind: 'cure', status: 'freeze', description: 'Descongela a un pokemon.' },
    'full-heal': { name: 'Cura total', price: 400, kind: 'cure', description: 'Cura cualquier estado alterado.' },
    'elixir': { name: 'Elixir', price: 1200, kind: 'pp', amount: 10, description: 'Devuelve 10 PP a cada movimiento.' },
    'max-elixir': { name: 'Elixir máximo', price: 3000, kind: 'pp', amount: 0, description: 'Devuelve todos los PP de cada movimiento.' },
    'revive': { name: 'Revivir', price: 1500, kind: 'revive', description: 'Revive a un pokemon debilitado con la mitad de sus PS.' },
    'poke-ball': { name: 'Poké Ball', price: 200, kind: 'ball', multiplier: 1, description: 'Para capturar pokemon salvajes.' },
    'great-ball': { name: 'Super Ball', price: 600, kind: 'ball', multiplier: 1.5, description: 'Captura mejor que una Poké Ball.' },
    'master-ball': { name: 'Master Ball', price: 50000, kind: 'ball', multiplier: 255, notForSale: true, noSell: true, description: 'Captura cualquier pokemon sin fallar. Solo hay una.' },
    'ultra-ball': { name: 'Ultra Ball', price: 1200, kind: 'ball', multiplier: 2, description: 'Captura mucho mejor que una Poké Ball.' },
    'incense': { name: 'Incienso', price: 1500, kind: 'incense', encounters: 5, icon: 'sea-incense', description: 'En esta zona, los próximos 5 pokemon salvajes salen como siguiendo un rastro: más raros y con más posibilidades de ser shiny.' },
    'lure': { name: 'Cebo', price: 1000, kind: 'lure', encounters: 10, icon: 'honey', description: 'Elige un tipo: en esta zona, durante los próximos 10 encuentros salvajes saldrán muchos más pokemon de ese tipo.' },
    'old-rod': { name: 'Caña vieja', price: 1000, kind: 'rod', tier: 1, notForSale: true, noSell: true, description: 'Para pescar en los sitios de pesca. Te la regala un pescador.' },
    'good-rod': { name: 'Caña buena', price: 5000, kind: 'rod', tier: 2, notForSale: true, noSell: true, description: 'Pican pokemon menos comunes que con la vieja. Te la regala un pescador.' },
    'super-rod': { name: 'Supercaña', price: 20000, kind: 'rod', tier: 3, notForSale: true, noSell: true, description: 'La mejor caña: en lo más hondo pican pokemon muy raros. Te la regala un pescador.' },
    'destiny-knot': { name: 'Lazo destino', price: 4000, kind: 'breeding', description: 'Equipado a un pokemon en la guardería: el huevo hereda tal cual sus dos mejores stats. Se gasta al salir el huevo.' },
    'everstone': { name: 'Piedra eterna', price: 3000, kind: 'breeding', description: 'Equipada a un pokemon en la guardería: el huevo no sale con stats peores por azar. Se gasta al salir el huevo.' },
    ...vitamins(),
    'heart-scale': { name: 'Escama corazón', price: 2000, kind: 'reminder', description: 'Recuerda a un pokemon un movimiento que podía aprender a su nivel o antes. Se gasta al usarla.' },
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
    ...machines(),
    ...heldItems(),
};

export const MAX_ITEM_STACK = 99;

/**
 * Objetos creados desde el panel (Ajustes > customItems): { clave: { name, kind, ..., icon, price, description } }.
 * Solo de los tipos que no dependen de datos de PokeAPI.
 */
export const CURE_STATUSES = ['poison', 'paralysis', 'sleep', 'burn', 'freeze'];
const STATUS_NAMES = { poison: 'el envenenamiento', paralysis: 'la parálisis', sleep: 'el sueño', burn: 'las quemaduras', freeze: 'la congelación' };
export const CUSTOM_KINDS = ['heal', 'cure', 'revive', 'ball', 'level', 'pp'];
/** Iconos que se pueden elegir: sprites de objetos de PokeAPI (sprites/items/<nombre>.png). */
export const ITEM_ICONS = [
    'potion', 'super-potion', 'hyper-potion', 'max-potion', 'full-restore', 'fresh-water', 'soda-pop', 'lemonade',
    'moomoo-milk', 'energy-powder', 'energy-root', 'heal-powder', 'revival-herb', 'berry-juice', 'sweet-heart',
    'oran-berry', 'sitrus-berry', 'lum-berry', 'pecha-berry', 'cheri-berry', 'chesto-berry', 'rawst-berry', 'aspear-berry',
    'antidote', 'burn-heal', 'ice-heal', 'awakening', 'paralyze-heal', 'full-heal', 'lava-cookie', 'old-gateau',
    'revive', 'max-revive', 'ether', 'max-ether', 'elixir', 'max-elixir', 'rare-candy', 'exp-share', 'lucky-egg', 'soothe-bell',
    'poke-ball', 'great-ball', 'ultra-ball', 'master-ball', 'safari-ball', 'net-ball', 'dive-ball', 'nest-ball',
    'repeat-ball', 'timer-ball', 'luxury-ball', 'premier-ball', 'dusk-ball', 'heal-ball', 'quick-ball', 'cherish-ball',
    'fire-stone', 'water-stone', 'thunder-stone', 'leaf-stone', 'moon-stone', 'sun-stone',
    'nugget', 'big-pearl', 'star-piece', 'rare-bone',
];

/** Catálogo completo: el del juego más los creados en el panel. */
export const allItems = () => ({ ...ITEMS, ...(getSettings().customItems || {}) });

const text = (value, name, max, required = true) => {
    const v = typeof value === 'string' ? value.trim() : '';
    if (required && !v) throw new HttpError(400, `${name}: no puede estar vacío`);
    if (v.length > max) throw new HttpError(400, `${name}: como mucho ${max} caracteres`);
    return v;
};
const num = (value, name, min, max, integer = true) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
        throw new HttpError(400, `${name}: tiene que ser un número entre ${min} y ${max}`);
    }
    return n;
};

/** Descripción automática según lo que hace (si no se escribe una). */
export const describeItem = (item) => {
    switch (item.kind) {
        case 'heal': {
            const hp = item.amount ? `Cura ${item.amount} PS` : 'Cura todos los PS';
            return item.cures ? `${hp} y cualquier estado alterado.` : `${hp}.`;
        }
        case 'cure': return item.status ? `Cura ${STATUS_NAMES[item.status]}.` : 'Cura cualquier estado alterado.';
        case 'revive': return (item.fraction || 0.5) >= 1 ? 'Revive a un pokemon debilitado con todos sus PS.' : `Revive a un pokemon debilitado con el ${Math.round((item.fraction || 0.5) * 100)} % de sus PS.`;
        case 'ball': return `Para capturar pokemon salvajes (×${item.multiplier} sobre una Poké Ball).`;
        case 'level': return item.levels > 1 ? `Sube ${item.levels} niveles a un pokemon.` : 'Sube un nivel a un pokemon.';
        case 'pp': return item.amount ? `Devuelve ${item.amount} PP a cada movimiento.` : 'Devuelve todos los PP de cada movimiento.';
        default: return '';
    }
};

/** Valida un objeto del panel y lo devuelve normalizado. */
export const normalizeCustomItem = (body = {}) => {
    const kind = String(body.kind || '');
    if (!CUSTOM_KINDS.includes(kind)) throw new HttpError(400, 'Tipo de objeto no válido');
    const icon = String(body.icon || '');
    if (!ITEM_ICONS.includes(icon)) throw new HttpError(400, 'Icono no válido');
    const item = { name: text(body.name, 'Nombre', 30), kind, icon, price: num(body.price, 'Precio', 1, 999999) };
    if (kind === 'heal') {
        item.amount = num(body.amount ?? 0, 'PS que cura', 0, 999);
        item.cures = Boolean(body.cures);
    }
    if (kind === 'cure' && body.status) {
        if (!CURE_STATUSES.includes(body.status)) throw new HttpError(400, 'Estado no válido');
        item.status = body.status;
    }
    if (kind === 'revive') item.fraction = num(body.fraction ?? 0.5, 'PS al revivir', 0.1, 1, false);
    if (kind === 'ball') item.multiplier = num(body.multiplier ?? 1, 'Multiplicador de captura', 0.5, 255, false);
    if (kind === 'level') item.levels = num(body.levels ?? 1, 'Niveles', 1, 10);
    if (kind === 'pp') item.amount = num(body.amount ?? 10, 'PP', 0, 99);
    item.description = text(body.description, 'Descripción', 160, false) || describeItem(item);
    item.custom = true;
    return item;
};

/** Clave nueva a partir del nombre ("Bayas Mágicas" -> "custom-bayas-magicas"), sin repetir. */
export const customItemKey = (name, taken) => {
    const slug = String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'objeto';
    let key = `custom-${slug}`;
    for (let i = 2; taken[key]; i++) key = `custom-${slug}-${i}`;
    return key;
};

/** Lo que recibe un usuario nuevo (o al reiniciar): se configura en Ajustes del panel de administración. */
export const startingItems = () => ({ ...getSettings().startingItems });
export const startingMoney = () => getSettings().startingMoney;

/** Precio actual y si está a la venta (Ajustes > Tienda; si no, el del catálogo). */
export const shopEntry = (key) => {
    // Los creados en el panel guardan su precio en el propio objeto
    if (getSettings().customItems?.[key]) {
        const custom = getSettings().shop?.[key];
        const item = getSettings().customItems[key];
        return { price: item.price, enabled: custom?.enabled ?? true };
    }
    const item = getItem(key);
    const custom = getSettings().shop?.[key];
    return { price: custom?.price ?? item.price, enabled: custom?.enabled ?? !item.notForSale };
};

/** Todos los objetos con su precio actual, si están a la venta y su icono (mochila, combate, panel). */
export const itemCatalog = () => Object.entries(allItems())
    .map(([key, item]) => ({ key, icon: key, ...item, basePrice: item.price, ...shopEntry(key) }));

/**
 * Objetos especiales (MT, evolutivos y para equipar): no están siempre en la tienda. Cada día hay uno,
 * el mismo para todos, más caro de lo normal y solo uno por jugador. Casi siempre es una MT.
 * Entran en el sorteo los que estén "a la venta" en Ajustes > Tienda (las MT de gimnasio no).
 * Además, los eventos del panel pueden poner a la venta cualquier objeto mientras duran (`shopItems`).
 */
export const SPECIAL_KINDS = ['tm', 'evolve', 'held'];
const OFFER_WEIGHTS = { tm: 6, evolve: 2.5, held: 1.5 };
export const OFFER_MARKUP = 1.5;
export const isSpecial = (item) => SPECIAL_KINDS.includes(item.kind) && !getSettings().customItems?.[item.key];

/**
 * Número pseudoaleatorio en [0, 1) fijo para una cadena: la oferta no cambia en todo el día.
 * FNV-1a y después una mezcla final (la de MurmurHash3): solo con FNV-1a, fechas seguidas, que se
 * diferencian en el último carácter, daban números casi iguales y el mismo objeto muchos días seguidos.
 */
const seeded = (text) => {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 2 ** 32;
};

/** Cuándo acaba el día del juego (medianoche en GAME_TZ): ahí cambia la oferta del día. */
export const endOfGameDay = (now = new Date()) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
        timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map((p) => [p.type, Number(p.value)]));
    const elapsed = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 + now.getMilliseconds();
    return new Date(now.getTime() - elapsed + 24 * 60 * 60 * 1000);
};

/** Oferta del día: { ...objeto, price (con el recargo), date }, o null si no hay ninguno que sortear. */
export const dailyOffer = (date = todayKey()) => {
    const pool = itemCatalog().filter((item) => item.enabled && isSpecial(item));
    const kinds = SPECIAL_KINDS.filter((kind) => pool.some((item) => item.kind === kind));
    if (kinds.length === 0) return null;
    const total = kinds.reduce((sum, kind) => sum + OFFER_WEIGHTS[kind], 0);
    let roll = seeded(`kind:${date}`) * total;
    const kind = kinds.find((k) => (roll -= OFFER_WEIGHTS[k]) < 0) || kinds.at(-1);
    const options = pool.filter((item) => item.kind === kind);
    const item = options[Math.floor(seeded(`item:${date}`) * options.length)];
    return { ...item, price: Math.ceil((item.price * OFFER_MARKUP) / 100) * 100, date };
};

/** Cuántas veces ha comprado el usuario una oferta (por su id). */
const purchasesOf = (user, id) => Number(user?.shopPurchases?.[id]) || 0;

/**
 * Productos estrella del momento: la oferta del día y los de los eventos en curso. Cada uno con
 * `offer: { id, source: 'daily' | 'event', event, until, limit (0 = sin límite), bought, regularPrice }`.
 * `regularPrice` es su precio de siempre si también se vende a diario (null si no), para mostrar la rebaja.
 */
export const featuredOffers = async (user = null, now = new Date()) => {
    const catalog = new Map(itemCatalog().map((item) => [item.key, item]));
    const regularPrice = (item) => (item.enabled && !isSpecial(item) ? item.price : null);
    const offers = [];
    const daily = dailyOffer(todayKey(now));
    if (daily) {
        const id = `daily:${daily.date}`;
        offers.push({ ...daily, offer: { id, source: 'daily', event: null, until: endOfGameDay(now).toISOString(), limit: 1, bought: purchasesOf(user, id), regularPrice: null } });
    }
    for (const event of await activeEvents(now)) {
        for (const entry of event.shopItems || []) {
            const item = catalog.get(entry.item);
            if (!item) continue; // objeto borrado del panel
            const id = `event:${event._id}:${entry.item}`;
            offers.push({
                ...item, price: entry.price,
                offer: { id, source: 'event', event: event.name, until: new Date(event.end).toISOString(), limit: entry.limit || 0, bought: purchasesOf(user, id), regularPrice: regularPrice(item) },
            });
        }
    }
    return offers;
};

/**
 * Catálogo de la tienda: primero los productos estrella (con `offer`, ver featuredOffers) y después
 * lo de siempre (lo que está a la venta y no es especial).
 */
export const shopCatalog = async (user = null) => {
    const regular = itemCatalog().filter((item) => item.enabled && !isSpecial(item));
    return [...await featuredOffers(user), ...regular];
};

/** Dinero por debilitar a un rival y bonus por ganar un gimnasio. */
const withMoneyMultiplier = (amount) => Math.round(amount * getSettings().multipliers.money * eventMultiplierSync('money'));
export const moneyForKo = (enemyLevel, kind) => withMoneyMultiplier(enemyLevel * (kind === 'wild' ? 15 : 30));
export const moneyForGym = (gymMaxLevel) => withMoneyMultiplier((gymMaxLevel || 10) * 100);

/** Bonus de captura por estado alterado. */
export const statusCaptureBonus = (status) =>
    (['sleep', 'freeze'].includes(status) ? 2 : ['paralysis', 'poison', 'burn'].includes(status) ? 1.5 : 1);

/**
 * Probabilidad de capturar (fórmula de los juegos, 3.ª y 4.ª generación):
 *   a = (3·PS máx − 2·PS) / (3·PS máx) · ratio de captura de la especie · ball · estado · `boost`
 *   probabilidad = (a / 255) ^ 0,75   (las cuatro sacudidas de la ball, de una vez)
 * Con la vida llena, a es un tercio del ratio; con 1 PS, casi el ratio entero. El ratio va de 3 (legendarios)
 * a 255 (Caterpie, Pidgey...): con la vida llena y una Poké Ball, un Pidgey cae el 44 % de las veces y un
 * Dratini, el 12 %. `boost`: multiplicadores de los Ajustes y de los eventos.
 */
export const captureChance = ({ hp, maxHp, rate = 255, ball = 1, status = null, boost = 1 }) => {
    const max = Math.max(1, maxHp || 1);
    const left = Math.min(max, Math.max(0, hp ?? max));
    const a = ((3 * max - 2 * left) / (3 * max)) * Math.max(1, rate) * ball * statusCaptureBonus(status) * boost;
    return Math.min(1, (a / 255) ** 0.75);
};

export const getItem = (key) => {
    const item = allItems()[key];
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

/**
 * Compra en la tienda. Con `offerId`, de un producto estrella (al precio y con el límite de la oferta);
 * sin él, de lo de siempre. Un objeto especial sin `offerId` se compra de la oferta del día si lo es.
 */
export const buy = async (user, key, quantity, offerId = null) => {
    const item = getItem(key);
    const n = Number(quantity);
    if (!Number.isInteger(n) || n < 1 || n > MAX_ITEM_STACK) throw new HttpError(400, 'Cantidad no válida');
    let price;
    let offer = null;
    const special = isSpecial({ ...item, key });
    if (offerId || special) {
        const offers = await featuredOffers(user);
        offer = offerId
            ? offers.find((o) => o.offer.id === offerId && o.key === key)
            : offers.find((o) => o.offer.source === 'daily' && o.key === key);
        if (!offer) {
            throw new HttpError(409, offerId ? 'Esa oferta ya ha terminado' : 'Hoy no está a la venta: solo sale en ofertas especiales');
        }
        const { limit, bought, source } = offer.offer;
        if (limit && bought >= limit) {
            throw new HttpError(409, source === 'daily' ? 'Ya has comprado la oferta de hoy' : 'Ya has comprado todos los que se pueden de esta oferta');
        }
        if (limit && bought + n > limit) throw new HttpError(400, `De esta oferta solo puedes comprar ${limit - bought} más`);
        price = offer.price;
    } else {
        const entry = shopEntry(key);
        if (!entry.enabled) throw new HttpError(409, 'Ese objeto no está a la venta');
        price = entry.price;
    }
    const cost = price * n;
    if ((user.money || 0) < cost) throw new HttpError(409, 'No tienes dinero suficiente');
    addItems(user, key, n);
    addMoney(user, -cost, 'shop');
    if (offer) {
        // Solo se guardan las compras de las ofertas que siguen en curso
        const current = new Set((await featuredOffers(user)).map((o) => o.offer.id));
        const kept = Object.fromEntries(Object.entries(user.shopPurchases || {}).filter(([id]) => current.has(id)));
        user.shopPurchases = { ...kept, [offer.offer.id]: offer.offer.bought + n };
    }
    await user.save();
};

/** Siguiente evolución que se consigue con este objeto, o null (ver evolutionController). */
export const evolutionWithItem = (pokemon, key, user = null) => evolutionController.evolutionWithItem(pokemon, key, getItem(key), { time: timeFor(user) });

/**
 * Qué pokemon del equipo evolucionarían con un objeto evolutivo: { [pokemonId]: especie | null }.
 * Para que la mochila diga de antemano a quién le sirve (y en qué evoluciona) sin tener que probar.
 */
export const evolutionTargets = async (user, key) => {
    const item = getItem(key);
    if (item.kind !== 'evolve') throw new HttpError(400, `${item.name} no es un objeto evolutivo`);
    const team = await Pokemon.find({ _id: { $in: user.pokemons } });
    const entries = await Promise.all(team.map(async (pokemon) => {
        // La cadena se lee de nuevo, como al usarlo: las guardadas en pokemon antiguos no tienen las ramas
        const fresh = await evolutionController.getEvolutions(pokemon).catch(() => null);
        if (fresh?.length) pokemon.evolutions = fresh;
        return [String(pokemon._id), evolutionWithItem(pokemon, key, user)];
    }));
    return Object.fromEntries(entries);
};

/**
 * Usa un objeto de curación sobre un documento Pokemon (sin guardar).
 * Devuelve el evento para el combate/la interfaz. Lanza si no tiene efecto.
 */
export const applyHealingItem = (pokemon, key) => {
    const item = getItem(key);
    if (item.kind === 'heal') {
        if (pokemon.hp <= 0) throw new HttpError(409, `${pokemon.name} está debilitado`);
        const missing = pokemon.maxHp - pokemon.hp;
        const amount = item.amount ? Math.min(item.amount, missing) : missing;
        const cured = Boolean(item.cures && pokemon.status);
        if (amount <= 0 && !cured) {
            throw new HttpError(409, item.cures ? `${pokemon.name} ya está perfectamente` : `${pokemon.name} ya tiene todos sus PS`);
        }
        pokemon.hp += amount;
        if (cured) {
            pokemon.status = null;
            pokemon.sleepTurns = 0;
        }
        return { type: 'item', item: key, itemName: item.name, pokemon: pokemon.name, amount, hp: pokemon.hp, ...(cured ? { cured: true } : {}) };
    }
    if (item.kind === 'pp') {
        // Necesita los movimientos con sus PP máximos (activeMoves poblados)
        const moves = (pokemon.activeMoves || []).filter((m) => m?.name);
        const saved = new Map(pokemon.movePp instanceof Map ? pokemon.movePp : Object.entries(pokemon.movePp || {}));
        let restored = 0;
        for (const m of moves) {
            const max = m.pp || 0;
            const left = saved.has(m.name) ? saved.get(m.name) : max;
            const next = item.amount ? Math.min(max, left + item.amount) : max;
            restored += next - left;
            if (next >= max) saved.delete(m.name); else saved.set(m.name, next);
        }
        if (restored <= 0) throw new HttpError(409, `${pokemon.name} tiene todos los PP`);
        pokemon.movePp = saved;
        return { type: 'item', item: key, itemName: item.name, pokemon: pokemon.name, pp: restored };
    }
    if (item.kind === 'cure') {
        if (pokemon.hp <= 0) throw new HttpError(409, `${pokemon.name} está debilitado`);
        if (!pokemon.status) throw new HttpError(409, `${pokemon.name} no tiene ningún estado alterado`);
        if (item.status && pokemon.status !== item.status) throw new HttpError(409, `${item.name} no cura ese estado`);
        pokemon.status = null;
        pokemon.sleepTurns = 0;
        return { type: 'item', item: key, itemName: item.name, pokemon: pokemon.name, cured: true };
    }
    if (item.kind === 'revive') {
        if (pokemon.hp > 0) throw new HttpError(409, `${pokemon.name} no está debilitado`);
        pokemon.hp = Math.max(1, Math.floor(pokemon.maxHp * (item.fraction || 0.5)));
        pokemon.status = null;
        pokemon.sleepTurns = 0;
        return { type: 'item', item: key, itemName: item.name, pokemon: pokemon.name, revived: true, hp: pokemon.hp };
    }
    throw new HttpError(400, `${item.name} no se usa así`);
};

/** Nombre del movimiento en castellano (o el de PokeAPI). */
const getName = (move) => move?.names?.find((n) => n.language?.name === 'es')?.name || move?.name;

/** ¿Puede aprender el movimiento con una MT/MO? (lo aprende por algún método en algún juego y no lo sabe ya) */
export const canLearnMachine = (pokemon, moveName) => {
    const known = (pokemon.activeMoves || []).some((m) => (m?.name ?? null) === moveName);
    return !known && (pokemon.moves || []).some((m) => (m.name ?? m.move?.name) === moveName);
};

/**
 * Movimientos que la Escama corazón le puede hacer recordar: los que aprende subiendo de nivel
 * hasta su nivel actual y no sabe ahora. [{ name, level }]
 */
export const relearnableMoves = (pokemon) => {
    const known = new Set((pokemon.activeMoves || []).map((m) => m?.name).filter(Boolean));
    const seen = new Set();
    return (pokemon.moves || [])
        .map((m) => ({ name: m.name ?? m.move?.name, level: m.level ?? m.version_group_details?.[0]?.level_learned_at ?? 0, method: m.method ?? m.version_group_details?.[0]?.move_learn_method?.name }))
        .filter((m) => m.name && m.method === 'level-up' && m.level <= pokemon.level && !known.has(m.name) && !seen.has(m.name) && seen.add(m.name))
        .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
};

/**
 * Enseña un movimiento: con menos de cuatro se añade; con cuatro hay que decir cuál olvida (`forget`).
 * Devuelve { label, forgot }. No guarda el usuario.
 */
const teachMove = async (pokemon, name, forget) => {
    const moveData = await getMoveData({ name });
    if (!moveData) throw new HttpError(503, 'No se ha podido cargar el movimiento');
    await pokemon.populate('activeMoves');
    const current = pokemon.activeMoves.filter(Boolean);
    if (current.some((m) => m.name === name)) throw new HttpError(409, `${pokemon.name} ya sabe ese movimiento`);
    let forgot = null;
    const ids = current.map((m) => m._id);
    if (current.length < 4) {
        ids.push(moveData._id);
    } else {
        const index = current.findIndex((m) => m.name === forget);
        if (index === -1) throw new HttpError(409, 'Elige qué movimiento olvida');
        forgot = getName(current[index]);
        ids[index] = moveData._id;
        pokemon.movePp?.delete?.(current[index].name);
    }
    pokemon.activeMoves = ids;
    pokemon.pendingMoves = (pokemon.pendingMoves || []).filter((m) => m !== name);
    await pokemon.save();
    return { label: getName(moveData), forgot };
};

/** Objetos que se usan en la zona, no sobre un pokemon. */
export const FIELD_KINDS = ['incense', 'lure'];

/** Tipos de los pokemon que salen en la zona del usuario (para elegir el del Cebo). */
export const lureTypes = async (user) => {
    const table = await spawnTable(user.zone);
    const types = new Set();
    for (const entry of table) {
        if (TIMES.some((t) => rarityAt(entry, t) !== 'none')) entry.types.forEach((t) => types.add(t));
    }
    return [...types].sort();
};

/** Incienso o Cebo en la zona actual (no guarda ni gasta el objeto). Devuelve el evento. */
const useFieldItem = async (user, key, item, { type }) => {
    if (!user.zone) throw new HttpError(409, 'No estás en ninguna zona');
    if (item.kind === 'incense') {
        const current = user.trail?.zone === user.zone ? user.trail.left || 0 : 0;
        user.trail = { zone: user.zone, left: current + (item.encounters || 5) };
        user.markModified?.('trail');
        return { type: 'incense', item: key, itemName: item.name, zone: user.zone, left: user.trail.left };
    }
    const types = await lureTypes(user);
    if (!types.includes(type)) throw new HttpError(409, 'En esta zona no sale ningún pokemon de ese tipo');
    user.lure = { zone: user.zone, type, left: item.encounters || 10 };
    user.markModified?.('lure');
    return { type: 'lure', item: key, itemName: item.name, zone: user.zone, lureType: type, left: user.lure.left };
};

/**
 * Usa un objeto fuera de combate sobre un pokemon del usuario: curación o evolución.
 * Los de zona (Incienso, Cebo) no llevan pokemon; el Cebo lleva `type`.
 */
export const useItemOutsideBattle = async (user, key, pokemonId, { move = null, forget = null, type = null } = {}) => {
    const item = getItem(key);
    if (item.kind === 'ball') throw new HttpError(400, 'Las Poké Balls se usan en combate');
    if (item.kind === 'rod') throw new HttpError(400, 'Las cañas se usan en los sitios de pesca, desde el mapa');
    if (countOf(user, key) <= 0) throw new HttpError(409, `No te quedan ${item.name}`);
    if (FIELD_KINDS.includes(item.kind)) {
        const event = await useFieldItem(user, key, item, { type });
        consume(user, key);
        trackMissions(user, [{ what: 'item' }]);
        await user.save();
        return { event };
    }
    const pokemon = await (item.kind === 'pp' ? Pokemon.findById(pokemonId).populate('activeMoves') : Pokemon.findById(pokemonId)).catch(() => null);
    if (!pokemon || String(pokemon.owner) !== String(user._id)) throw new HttpError(404, 'Pokemon no encontrado');
    if (pokemon.listed) throw new HttpError(409, 'Está a la venta en el mercado: retira la oferta antes');

    let event;
    if (item.kind === 'held' || item.kind === 'breeding') {
        // Equipar: el que llevaba vuelve a la mochila
        const previous = pokemon.heldItem;
        if (previous === key) throw new HttpError(409, `${pokemon.name} ya lleva ${item.name}`);
        consume(user, key);
        if (previous && allItems()[previous]) addItems(user, previous, 1);
        pokemon.heldItem = key;
        await pokemon.save();
        await user.save();
        return {
            event: { type: 'equip', item: key, itemName: item.name, pokemon: pokemon.name, previous: previous ? allItems()[previous]?.name || previous : null },
            pokemon: await Pokemon.findById(pokemon._id),
        };
    }
    if (MACHINE_KINDS.includes(item.kind) || item.kind === 'reminder') {
        const name = item.kind === 'reminder' ? String(move || '') : item.move;
        if (item.kind === 'reminder') {
            const options = relearnableMoves(pokemon);
            if (!options.some((m) => m.name === name)) throw new HttpError(409, `${pokemon.name} no puede recordar ese movimiento`);
        } else if (!canLearnMachine(pokemon, item.move)) {
            throw new HttpError(409, `${pokemon.name} no puede aprender ${item.name.replace(/^M[TO] /, '')}`);
        }
        const learned = await teachMove(pokemon, name, forget);
        event = { type: 'learn', item: key, itemName: item.name, pokemon: pokemon.name, move: learned.label, forgot: learned.forgot };
        if (item.kind === 'hm') {
            // Las MO no se gastan
            await user.save();
            return { event, pokemon: await Pokemon.findById(pokemon._id) };
        }
    } else if (item.kind === 'level') {
        // Experiencia justa para subir `levels` niveles (sin pasar del máximo del entrenador)
        const cap = Math.min(100, user.maxLevel ?? 100);
        if (pokemon.level >= cap) throw new HttpError(409, `${pokemon.name} ya está en tu nivel máximo`);
        let amount = -(pokemon.xp || 0);
        for (let lvl = pokemon.level; lvl < Math.min(cap, pokemon.level + (item.levels || 1)); lvl++) amount += xpToNext(lvl);
        const events = [];
        await gainXp(pokemon._id, Math.max(1, amount), events);
        event = { type: 'level-item', item: key, itemName: item.name, pokemon: pokemon.name, events: events.filter((e) => e.type !== 'xp') };
    } else if (item.kind === 'vitamin') {
        const stats = JSON.parse(JSON.stringify(pokemon.stats || []));
        const stat = stats[item.stat];
        if (!stat) throw new HttpError(409, `${item.name} no tiene efecto en ${pokemon.name}`);
        const before = Number(stat.multiplier) || 1;
        if (before >= VITAMIN_CAP) throw new HttpError(409, `${pokemon.name} ya está en la media de su especie o por encima`);
        stat.multiplier = Math.round(Math.min(VITAMIN_CAP, before + (item.step || VITAMIN_STEP)) * 1000) / 1000;
        pokemon.stats = stats;
        pokemon.markModified('stats');
        if (item.stat === 0) {
            // Más PS: sube la vida máxima y la actual en lo mismo
            const maxHp = getMaxHp({ stats, level: pokemon.level });
            pokemon.hp = Math.max(0, Math.min(maxHp, pokemon.hp + (maxHp - pokemon.maxHp)));
            pokemon.maxHp = maxHp;
        }
        await pokemon.save();
        event = { type: 'vitamin', item: key, itemName: item.name, pokemon: pokemon.name, stat: item.stat, from: before, to: stat.multiplier };
    } else if (item.kind === 'evolve') {
        // La cadena se lee de nuevo: las guardadas en pokemon antiguos no tienen las ramas
        const fresh = await evolutionController.getEvolutions(pokemon).catch(() => null);
        if (fresh?.length) pokemon.evolutions = fresh;
        const evolvesTo = evolutionWithItem(pokemon, key, user);
        if (!evolvesTo) throw new HttpError(409, `${item.name} no tiene efecto en ${pokemon.name}`);
        const evolved = await pokemonController.evolveTo(pokemon._id, evolvesTo);
        // Si algo falla, el objeto no se gasta
        if (!evolved || evolved.name !== evolvesTo) throw new HttpError(503, 'No se ha podido completar la evolución');
        event = { type: 'evolve', from: pokemon.name, to: evolved.name, item: key, itemName: item.name, speciesId: Number(evolved.id) };
    } else {
        event = applyHealingItem(pokemon, key);
        await pokemon.save();
    }
    consume(user, key);
    trackMissions(user, [{ what: 'item' }, ...happeningsFromEvents(event.events || [event])]);
    registerCaught(user, (event.events || [event]).filter((e) => e.type === 'evolve').map((e) => e.speciesId));
    await user.save();
    return { event, pokemon: await Pokemon.findById(pokemon._id) };
};

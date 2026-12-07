/**
 * Estética: aspectos de entrenador y títulos (ver docs/ESTETICA.md).
 *
 * - Cada jugador lleva un aspecto (`user.appearance`) y un título (`user.title`). Cambiarse es gratis.
 * - Tiene los aspectos iniciales, los que ha comprado (`user.wardrobe`) y los premios que ha ganado.
 *   Los premios no se guardan: se calculan de su progreso (medallas, Liga, Torre, Pokédex, Equipo Ocaso),
 *   así nadie se queda sin uno ganado antes de que existiera y no hay que tocar los combates.
 * - Títulos: unos se compran (`user.titles`) y otros son logros (se calculan igual que los premios).
 * - Tienda de estilo: precio por rareza (o el que se ponga en el panel) y un aspecto destacado al día,
 *   el mismo para todos, con descuento.
 * - Los personajes del juego (entrenadores, líderes, rivales, Equipo Ocaso) también tienen sprite
 *   (trainerSprite).
 *
 * Ajustes en settings.style: { prices: { common, rare, epic }, featuredDiscount, items: { [clave]: { price, forSale } } }
 */
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import { todayKey } from './missions.js';
import {
    APPEARANCES, TITLES, TRAINER_TITLE_SPRITES, DEFAULT_TRAINER_SPRITE, LEADER_SPRITES, RIVAL_SPRITES, VILLAIN_SPRITES,
} from '../content/appearances.js';
import { VILLAIN_CHAPTERS } from '../content/villains.js';
import { EXPLORER } from '../content/explorer.js';
import { chapterDone } from './villains.js';
import { trainerTypes, typeKeyFor } from './trainerLines.js';
import { isChampionOf } from './regions.js';
import { addMoney } from './economy.js';

export const SHOP_RARITIES = ['common', 'rare', 'epic'];
const config = () => getSettings().style;

/** Precio de un aspecto en la tienda, o null si no se vende. */
export const appearancePrice = (key) => {
    const item = APPEARANCES[key];
    if (!item || !SHOP_RARITIES.includes(item.rarity)) return null;
    const custom = config().items?.[key];
    if (custom?.forSale === false) return null;
    return custom?.price ?? config().prices[item.rarity];
};

/** Aspecto destacado del día (el mismo para todos): uno raro o épico, con descuento. */
export const featuredAppearance = (date = todayKey()) => {
    const pool = Object.keys(APPEARANCES).filter((k) => ['rare', 'epic'].includes(APPEARANCES[k].rarity) && appearancePrice(k) !== null);
    if (pool.length === 0) return null;
    let hash = 0;
    for (const ch of `style:${date}`) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const key = pool[hash % pool.length];
    return { key, price: Math.round(appearancePrice(key) * (1 - config().featuredDiscount)) };
};

// ---------------------------------------------------------------------------
// Premios y logros (se calculan del progreso del jugador)
// ---------------------------------------------------------------------------

const badgeGyms = (user) => new Set((user.badges || []).map((b) => String(b.gym)));
/** Umbra derrotado (el capítulo del Santuario Arcano, en Auria). */
const bossDefeated = (user) => {
    const chapter = VILLAIN_CHAPTERS.find((c) => c.id === 'gen1-santuario');
    return Boolean(chapter) && chapterDone(user, chapter);
};

/**
 * ¿Ha ganado este premio? `gyms`: [{ _id, sprite, leader }] para saber qué aspecto da cada medalla.
 */
const rewardUnlocked = (key, user, gyms) => {
    const unlock = APPEARANCES[key]?.unlock;
    if (!unlock) return false;
    switch (unlock.type) {
        case 'gym': {
            const won = badgeGyms(user);
            return gyms.some((g) => won.has(String(g._id)) && gymSprite(g) === key);
        }
        case 'champion': return unlock.region ? isChampionOf(user, unlock.region) : (user.championships || 0) > 0;
        case 'tower': return (user.towerRecord || 0) >= unlock.streak;
        case 'pokedex': return (user.capturedPokemons || []).length >= unlock.count;
        case 'villain': return bossDefeated(user);
        default: return false;
    }
};

const titleUnlocked = (key, user) => {
    const unlock = TITLES[key]?.unlock;
    if (!unlock) return false;
    switch (unlock.type) {
        case 'badges': return (user.badges || []).length >= unlock.count;
        case 'champion': return (user.championships || 0) > 0;
        case 'tower': return (user.towerRecord || 0) >= unlock.streak;
        case 'pokedex': return (user.capturedPokemons || []).length >= unlock.count;
        case 'villain': return bossDefeated(user);
        case 'guardian': return Boolean(user.guardian?.name);
        default: return false;
    }
};

/**
 * Título de guardián con su gimnasio: user.guardian = { name, league } (lo mantiene domain.js con el
 * gimnasio que defiende desde hace más tiempo).
 */
export const guardianTitle = (guardian) => {
    if (!guardian?.name) return null;
    const name = String(guardian.name);
    if (guardian.league) return `Guardián de la ${name.startsWith('Liga') ? name : `Liga ${name}`}`;
    return `Guardián del ${/^gimnasio/i.test(name) ? name : `Gimnasio ${name}`}`;
};

/** Nombre visible de un título del jugador (el de guardián, con su gimnasio; sin gimnasio, ninguno). */
const titleName = (user, key) => (key === 'guardian' ? guardianTitle(user?.guardian) : TITLES[key]?.name || null);

/** Aspectos que tiene el jugador (iniciales, comprados y premios ganados). */
export const ownedAppearances = (user, gyms = []) => {
    const owned = new Set(user.wardrobe || []);
    for (const [key, item] of Object.entries(APPEARANCES)) {
        if (item.rarity === 'starter' || (item.rarity === 'reward' && rewardUnlocked(key, user, gyms))) owned.add(key);
    }
    return owned;
};

/** Títulos que tiene (comprados y logros). */
export const ownedTitles = (user) => {
    const owned = new Set(user.titles || []);
    for (const [key, title] of Object.entries(TITLES)) {
        if (title.price === 0 || titleUnlocked(key, user)) owned.add(key);
    }
    return owned;
};

/** Lo que se enseña de un jugador a los demás: { appearance, title } (con el nombre del título). */
export const publicStyle = (user) => ({
    appearance: user?.appearance && APPEARANCES[user.appearance] ? user.appearance : null,
    title: user?.title && TITLES[user.title] ? titleName(user, user.title) : null,
});

// ---------------------------------------------------------------------------
// Armario y tienda
// ---------------------------------------------------------------------------

/** El armario: todos los aspectos y títulos con su precio, si los tiene y cómo se consiguen. */
export const wardrobeView = (user, gyms = []) => {
    const owned = ownedAppearances(user, gyms);
    const titles = ownedTitles(user);
    const featured = featuredAppearance();
    const gymFor = (key) => gyms.find((g) => gymSprite(g) === key);
    return {
        appearance: publicStyle(user).appearance,
        title: user.title && TITLES[user.title] ? user.title : null,
        money: user.money,
        featured,
        appearances: Object.entries(APPEARANCES)
            .filter(([, item]) => item.rarity !== 'npc')
            .map(([key, item]) => {
                const gym = item.unlock?.type === 'gym' ? gymFor(key) : null;
                return {
                    key,
                    name: item.name,
                    rarity: item.rarity,
                    owned: owned.has(key),
                    price: appearancePrice(key),
                    featuredPrice: featured?.key === key ? featured.price : null,
                    // Cómo se consigue un premio
                    unlock: item.rarity === 'reward' ? (gym ? `Gana la medalla del ${gym.name}` : item.unlock?.text || 'Premio') : null,
                };
            })
            // Los premios de gimnasios que no existen no se pueden conseguir: no se enseñan
            .filter((a) => a.rarity !== 'reward' || a.owned || APPEARANCES[a.key].unlock?.type !== 'gym' || gymFor(a.key)),
        titles: Object.entries(TITLES).map(([key, t]) => ({
            key, name: (key === 'guardian' && titleName(user, key)) || t.name, owned: titles.has(key), price: t.price ?? null, unlock: t.unlock?.text || null,
        })),
    };
};

/** Compra un aspecto o un título. No guarda. */
export const buyStyle = (user, kind, key, gyms = []) => {
    if (kind === 'title') {
        const title = TITLES[key];
        if (!title || !(title.price > 0)) throw new HttpError(400, 'Ese título no se vende');
        if (ownedTitles(user).has(key)) throw new HttpError(409, 'Ya tienes ese título');
        if ((user.money || 0) < title.price) throw new HttpError(409, 'No tienes dinero suficiente');
        addMoney(user, -title.price, 'style');
        user.titles = [...(user.titles || []), key];
        return { kind, key, price: title.price };
    }
    const item = APPEARANCES[key];
    if (!item) throw new HttpError(400, 'Ese aspecto no existe');
    if (ownedAppearances(user, gyms).has(key)) throw new HttpError(409, 'Ya tienes ese aspecto');
    const featured = featuredAppearance();
    const price = featured?.key === key ? featured.price : appearancePrice(key);
    if (price === null) throw new HttpError(409, item.rarity === 'reward' ? 'Ese aspecto no se vende: es un premio' : 'Ese aspecto no está a la venta');
    if ((user.money || 0) < price) throw new HttpError(409, 'No tienes dinero suficiente');
    addMoney(user, -price, 'style');
    user.wardrobe = [...(user.wardrobe || []), key];
    return { kind, key, price };
};

/** Cambia de aspecto y/o de título (solo a lo que tiene; título null = ninguno). No guarda. */
export const wearStyle = (user, { appearance, title }, gyms = []) => {
    if (appearance !== undefined) {
        if (!ownedAppearances(user, gyms).has(appearance)) throw new HttpError(409, 'No tienes ese aspecto');
        user.appearance = appearance;
    }
    if (title !== undefined) {
        if (title !== null && !ownedTitles(user).has(title)) throw new HttpError(409, 'No tienes ese título');
        user.title = title;
    }
};

// ---------------------------------------------------------------------------
// Sprites de los personajes del juego
// ---------------------------------------------------------------------------

/** Sprite del líder de un gimnasio: el elegido en el panel o el de su nombre por defecto. */
export const gymSprite = (gym) => (gym?.sprite && APPEARANCES[gym.sprite] ? gym.sprite : LEADER_SPRITES[gym?.leader] || null);

/** Personajes del Equipo Ocaso por su nombre (lo que va antes de la coma). */
const VILLAIN_NAMES = {
    Umbra: VILLAIN_SPRITES.boss, Grajo: 'saturn', Cobalto: 'charon', Sílex: 'mars', Marga: 'jupiter',
    Cierzo: 'proton', Nébula: 'ariana', Abismo: 'archer', Resaca: 'courtney',
};
const VILLAIN_TITLES = { 'Científica': 'scientistf', 'Científico': 'scientist' };

const hash = (text) => [...String(text)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 0);

/**
 * Sprite de un entrenador del juego por su nombre ("Pescador Tomás", "Recluta de Ocaso", "Álex"...).
 * `seed` decide entre chico y chica cuando el nombre no lo dice (reclutas del Equipo Ocaso).
 */
export const trainerSprite = (name = '', { seed = '' } = {}) => {
    const text = String(name || '').trim();
    if (RIVAL_SPRITES[text]) return RIVAL_SPRITES[text];
    if (LEADER_SPRITES[text]) return LEADER_SPRITES[text];
    const first = text.split(',')[0].trim();
    if (VILLAIN_NAMES[first]) return VILLAIN_NAMES[first];
    if (first === EXPLORER.name) return EXPLORER.sprite;
    if (/Ocaso/.test(text)) {
        const role = Object.keys(VILLAIN_TITLES).find((t) => text.startsWith(t));
        if (role) return VILLAIN_TITLES[role];
        return VILLAIN_SPRITES.grunts[hash(`${text}:${seed}`) % VILLAIN_SPRITES.grunts.length];
    }
    // Tipos creados o cambiados en el panel: su sprite manda
    const types = trainerTypes();
    const typeKey = typeKeyFor(text, types);
    const type = typeKey ? types[typeKey] : null;
    if (type && (type.custom || type.modified) && APPEARANCES[type.sprite]) return type.sprite;
    // El título más largo con el que empieza ("Domador de dragones Elio" antes que "Domador")
    const title = Object.keys(TRAINER_TITLE_SPRITES).sort((a, b) => b.length - a.length).find((t) => text === t || text.startsWith(`${t} `));
    if (title) return TRAINER_TITLE_SPRITES[title];
    return type?.sprite && APPEARANCES[type.sprite] ? type.sprite : DEFAULT_TRAINER_SPRITE;
};

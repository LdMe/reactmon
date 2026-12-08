/**
 * Pesca (contenido en content/fishing.js). En un sitio de pesca, con una caña:
 *   1. lanzar (cast): el pez picará dentro de unos segundos (user.fishing = { zone, rod, biteAt, until });
 *   2. tirar (reel) justo cuando pica: antes o después, se escapa. A tiempo: casi siempre engancha un
 *      pokemon (fishing.hooked) y el cliente empieza el combate (POST /api/battle/fish); a veces, un objeto.
 * Las cañas las regala el pescador de la región (claimRod). Con una caña mejor pican pokemon más raros.
 */
import HttpError from './utils/httpError.js';
import { SPOTS, RODS, FISHERS, ROD_GIFTS, CATCHES, TREASURE_CHANCE, TREASURES } from '../content/fishing.js';
import { getItem, addItems, countOf, MAX_ITEM_STACK } from './items.js';
import { regionBadges, championRegions, REGIONS } from './regions.js';
import { RARITIES } from './config/pokemon.js';

/** Cuánto tarda en picar (ms) y cuánto tiempo hay para tirar (con margen para la red). */
export const BITE_WAIT = [1500, 5000];
export const BITE_WINDOW = 1600;

export const spotRegion = (zone) => SPOTS[zone] || null;
const rodInfo = (rod) => (rod ? { key: rod.key, name: getItem(rod.key).name, tier: rod.tier } : null);

/** La mejor caña que lleva (o null). */
export const bestRod = (user) => [...RODS].reverse().find((r) => countOf(user, r.key) > 0) || null;

const qualifies = (user, rod) => {
    if (rod.gift.champion) return championRegions(user).length > 0;
    return Math.max(0, ...Object.keys(REGIONS).map((r) => regionBadges(user, r))) >= (rod.gift.badges || 0);
};

/** La caña que el pescador te puede dar ahora (la siguiente que no tienes), o null. */
export const rodGift = (user) => {
    const have = bestRod(user)?.tier || 0;
    return RODS.find((r) => r.tier > have && qualifies(user, r)) || null;
};

/** Lo que pica con esta caña en esta región: [{ name, rarity }]. */
export const catchTable = (region, tier) => Object.entries(CATCHES[region] || {})
    .filter(([t]) => Number(t) <= tier)
    .flatMap(([, list]) => list.map(([name, rarity]) => ({ name, rarity })));

/** Elige qué pica según la rareza (con la súper, lo raro pica bastante más). */
export const pickCatch = (table, tier, random = Math.random) => {
    const boost = { rare: tier >= 3 ? 2 : 1, 'very-rare': tier >= 3 ? 3 : 1 };
    const weights = table.map((e) => (RARITIES[e.rarity]?.weight ?? 1) * (boost[e.rarity] ?? 1));
    let roll = random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < table.length; i++) {
        roll -= weights[i];
        if (roll < 0) return table[i];
    }
    return table.at(-1) || null;
};

/** Lo que ve el cliente en la zona: si se puede pescar aquí, con qué caña y si el pescador te da una. */
export const fishingView = (user) => {
    const region = spotRegion(user.zone);
    if (!region) return null;
    const rod = bestRod(user);
    const gift = rodGift(user);
    return {
        fisher: FISHERS[region],
        rod: rodInfo(rod),
        gift: gift ? { ...rodInfo(gift), text: ROD_GIFTS[gift.key] } : null,
        // Cuántas especies distintas pican aquí con tu caña (y con la mejor)
        species: rod ? catchTable(region, rod.tier).length : 0,
        total: catchTable(region, RODS.at(-1).tier).length,
    };
};

/** Recoger la caña que te da el pescador. No guarda. */
export const claimRod = (user) => {
    if (!spotRegion(user.zone)) throw new HttpError(409, 'Aquí no hay ningún pescador');
    const gift = rodGift(user);
    if (!gift) throw new HttpError(409, 'El pescador no tiene nada para ti ahora');
    addItems(user, gift.key, 1);
    return { rod: rodInfo(gift), text: ROD_GIFTS[gift.key] };
};

/** Lanzar la caña. Devuelve { wait } (ms hasta que pique). No guarda. */
export const cast = (user, now = Date.now(), random = Math.random) => {
    if (!spotRegion(user.zone)) throw new HttpError(409, 'Aquí no se puede pescar');
    const rod = bestRod(user);
    if (!rod) throw new HttpError(409, 'Necesitas una caña');
    const wait = Math.round(BITE_WAIT[0] + random() * (BITE_WAIT[1] - BITE_WAIT[0]));
    user.fishing = { zone: user.zone, rod: rod.key, biteAt: now + wait, until: now + wait + BITE_WINDOW, hooked: false };
    user.markModified?.('fishing');
    return { wait, window: BITE_WINDOW };
};

/**
 * Tirar de la caña. { result: 'early' | 'late' } (se escapa), { result: 'item', ... } (un objeto del fondo)
 * o { result: 'hooked' } (ha picado un pokemon: el combate se empieza aparte). No guarda.
 */
export const reel = (user, now = Date.now(), random = Math.random) => {
    const fishing = user.fishing;
    if (!fishing || fishing.zone !== user.zone || fishing.hooked) throw new HttpError(409, 'No has lanzado la caña');
    user.fishing = null;
    user.markModified?.('fishing');
    if (now < fishing.biteAt) return { result: 'early' };
    if (now > fishing.until) return { result: 'late' };
    const rod = RODS.find((r) => r.key === fishing.rod) || RODS[0];
    if (random() < TREASURE_CHANCE) {
        const list = TREASURES[rod.tier];
        const [item, quantity] = list[Math.floor(random() * list.length)];
        const room = Math.max(0, MAX_ITEM_STACK - countOf(user, item));
        if (room > 0) addItems(user, item, Math.min(room, quantity));
        return { result: 'item', item, name: getItem(item).name, quantity };
    }
    user.fishing = { ...fishing, hooked: true };
    return { result: 'hooked' };
};

/**
 * Para empezar el combate: el pokemon que ha picado (y lo gasta). Devuelve { name, levelShift }.
 * Error si no ha picado nada.
 */
export const takeHooked = (user, random = Math.random) => {
    const fishing = user.fishing;
    if (!fishing?.hooked || fishing.zone !== user.zone) throw new HttpError(409, 'No ha picado nada');
    user.fishing = null;
    user.markModified?.('fishing');
    const rod = RODS.find((r) => r.key === fishing.rod) || RODS[0];
    const picked = pickCatch(catchTable(spotRegion(user.zone), rod.tier), rod.tier, random);
    if (!picked) throw new HttpError(409, 'Aquí no pica nada');
    return { name: picked.name, levelShift: rod.levelShift };
};

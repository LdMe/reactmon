/**
 * Productos estrella que el jugador ya ha visto en la tienda (localStorage), para marcar con un
 * aviso en la pantalla principal solo los nuevos.
 */
const KEY = "reactmon.shopSeen";

const read = () => {
    try {
        const ids = JSON.parse(localStorage.getItem(KEY) || "[]");
        return Array.isArray(ids) ? ids : [];
    } catch {
        return [];
    }
};

/** Productos estrella que se pueden comprar todavía (no agotados para este jugador). */
export const availableOffers = (catalog) => (Array.isArray(catalog) ? catalog : [])
    .filter((item) => item.offer && (!item.offer.limit || item.offer.bought < item.offer.limit));

export const unseenOffers = (offers) => {
    const seen = new Set(read());
    return offers.filter((item) => !seen.has(item.offer.id));
};

/** Guarda como vistos los que hay ahora (y olvida los que ya no están). */
export const markOffersSeen = (offers) => {
    localStorage.setItem(KEY, JSON.stringify(offers.map((item) => item.offer.id)));
};

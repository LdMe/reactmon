/**
 * Lo que el modo prueba (testing.js) cambia en el juego, sin dependencias para poder usarlo en cualquier
 * parte: la hora forzada y el próximo salvaje elegido. Solo para admins.
 */
import { timeOfDay } from './config/pokemon.js';

export const isTester = (user) => user?.role === 'admin';

/** Hora del juego para este usuario: la forzada en modo prueba o la real. */
export const timeFor = (user, now = new Date()) => {
    const forced = isTester(user) ? user.debug?.time : null;
    return forced === 'day' || forced === 'night' ? forced : timeOfDay(now);
};

/** Si tiene apuntado un próximo salvaje, lo devuelve y lo borra (hay que guardar el usuario). */
export const takeNextWild = (user) => {
    const next = isTester(user) ? user.debug?.nextWild : null;
    if (!next?.species) return null;
    user.debug = { ...user.debug, nextWild: null };
    user.markModified('debug');
    return next;
};

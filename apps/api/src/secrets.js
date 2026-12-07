/**
 * Secretos de las zonas (contenido en content/secrets.js): un sitio al que solo llegas con un pokemon de
 * cierto tipo en el equipo. Se hacen una vez y dan premios según el acto de la región.
 *   user.secrets = [ids hechos]
 */
import HttpError from './utils/httpError.js';
import { SECRETS } from '../content/secrets.js';
import { regionOfZoneName, regionAct, actRewards } from './regions.js';
import { helperFor, giveRewards, typesLabel } from './errands.js';

const cap = (name) => String(name || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const isDone = (user, id) => (user.secrets || []).includes(id);

/** Secreto sin hacer en la zona del jugador (o null). */
export const secretHere = (user) => SECRETS.find((s) => s.zone === user.zone && !isDone(user, s.id)) || null;

/** Lo que ve el cliente: el secreto de aquí, qué hace falta y quién de tu equipo puede (o null). */
export const secretView = (user, team) => {
    const secret = secretHere(user);
    if (!secret) return null;
    const helper = helperFor(team, secret.types);
    return {
        id: secret.id, title: secret.title, text: secret.obstacle, needs: typesLabel(secret.types),
        helper: helper ? { _id: String(helper._id), name: helper.name } : null,
    };
};

/** Usar a tu pokemon en el secreto de aquí: { title, text, rewards }. No guarda. */
export const solveSecret = (user, id, team) => {
    const secret = secretHere(user);
    if (!secret || secret.id !== id) throw new HttpError(409, 'Aquí no hay nada de eso');
    const helper = helperFor(team, secret.types);
    if (!helper) throw new HttpError(409, `Necesitas un pokemon ${typesLabel(secret.types)} en el equipo`);
    user.secrets = [...(user.secrets || []), id];
    const rewards = giveRewards(user, actRewards(secret.rewards, regionAct(user, regionOfZoneName(secret.zone))), 'story');
    return { id, title: secret.title, text: secret.success.replaceAll('{pokemon}', cap(helper.name)), pokemon: helper.name, rewards };
};

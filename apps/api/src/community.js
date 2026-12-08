/**
 * Metas de la comunidad: cada semana (de lunes a domingo, hora del juego) hay un reto para todos los
 * jugadores a la vez (GOALS, uno por semana en orden). Cada cosa que hace cada jugador suma (trackCommunity).
 * Si entre todos se llega al objetivo, quien haya aportado al menos MIN_SHARE recoge el premio (esa semana o
 * la siguiente, una vez: user.communityClaims).
 */
import mongoose, { Schema } from 'mongoose';
import HttpError from './utils/httpError.js';
import { weekKey, previousWeek, weekEnd } from './photos.js';
import { giveRewards } from './errands.js';

/**
 * Retos: what (el suceso, como en las misiones: capture, defeat, win, fish, photo), type (solo pokemon de ese
 * tipo), kind (solo combates de ese tipo), target y title.
 */
export const GOALS = [
    { id: 'capture-water', what: 'capture', type: 'water', target: 120, title: 'Capturad 120 pokemon de tipo agua' },
    { id: 'defeat', what: 'defeat', target: 600, title: 'Debilitad 600 pokemon' },
    { id: 'fish', what: 'fish', target: 80, title: 'Pescad 80 veces' },
    { id: 'capture-bug', what: 'capture', type: 'bug', target: 100, title: 'Capturad 100 pokemon de tipo bicho' },
    { id: 'trainers', what: 'win', kind: 'trainer', target: 200, title: 'Ganad 200 combates contra entrenadores' },
    { id: 'photo', what: 'photo', target: 60, title: 'Haced 60 fotos de pokemon salvajes' },
    { id: 'capture-grass', what: 'capture', type: 'grass', target: 120, title: 'Capturad 120 pokemon de tipo planta' },
    { id: 'defeat-dragon', what: 'defeat', type: 'dragon', target: 60, title: 'Debilitad 60 pokemon de tipo dragón' },
];
export const MIN_SHARE = 3;
export const REWARD = { money: 3000, items: [{ item: 'ultra-ball', quantity: 5 }, { item: 'heart-scale', quantity: 1 }] };

const DAY = 24 * 60 * 60 * 1000;
export const goalOf = (week) => GOALS[Math.floor(new Date(`${week}T12:00:00Z`).getTime() / (7 * DAY)) % GOALS.length];

const goalSchema = new Schema({
    week: { type: String, required: true, unique: true },
    goal: { type: String, required: true },
    target: { type: Number, required: true },
    progress: { type: Number, default: 0 },
    // Lo que ha aportado cada jugador (por id) y su nombre
    contributors: { type: Map, of: Number, default: {} },
    names: { type: Map, of: String, default: {} },
});
export const CommunityGoal = mongoose.models.CommunityGoal || mongoose.model('CommunityGoal', goalSchema);

/** Cuánto suma un suceso a un reto. */
export const amountFor = (goal, h) => {
    if (h.what !== goal.what) return 0;
    if (goal.type && !(h.types || []).includes(goal.type)) return 0;
    if (goal.kind && h.kind !== goal.kind) return 0;
    return h.count || 1;
};

/** Apunta lo que ha hecho un jugador en el reto de esta semana (guarda solo el reto). */
export const trackCommunity = async (user, happenings = [], now = new Date()) => {
    const week = weekKey(now);
    const goal = goalOf(week);
    const amount = happenings.reduce((sum, h) => sum + amountFor(goal, h), 0);
    if (!amount) return 0;
    const id = String(user._id);
    try {
        await CommunityGoal.updateOne({ week }, {
            $setOnInsert: { goal: goal.id, target: goal.target },
            $inc: { progress: amount, [`contributors.${id}`]: amount },
            $set: { [`names.${id}`]: user.username },
        }, { upsert: true });
    } catch {
        // Dos a la vez creando el reto de la semana: el segundo vuelve a intentarlo ya creado
        await CommunityGoal.updateOne({ week }, { $inc: { progress: amount, [`contributors.${id}`]: amount }, $set: { [`names.${id}`]: user.username } });
    }
    return amount;
};

const shareOf = (doc, user) => doc?.contributors?.get?.(String(user._id)) ?? doc?.contributors?.[String(user._id)] ?? 0;
const reached = (doc) => Boolean(doc) && doc.progress >= doc.target;
const canClaim = (doc, user, week) => reached(doc) && shareOf(doc, user) >= MIN_SHARE && !(user.communityClaims || []).includes(week);

const weekView = (doc, user, week) => {
    const goal = goalOf(week);
    const contributors = doc ? [...doc.contributors.entries()] : [];
    return {
        week, ends: weekEnd(week), title: goal.title, target: doc?.target ?? goal.target, progress: Math.min(doc?.progress || 0, doc?.target ?? goal.target),
        reached: reached(doc), players: contributors.length, mine: shareOf(doc, user),
        top: contributors.sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, amount]) => ({ username: doc.names.get(id) || '?', amount })),
        claimable: canClaim(doc, user, week), claimed: (user.communityClaims || []).includes(week),
    };
};

/** Lo que ve el cliente: el reto de esta semana y, si se puede recoger su premio, el de la pasada. */
export const communityView = async (user, now = new Date()) => {
    const week = weekKey(now);
    const last = previousWeek(week);
    const [current, previous] = await Promise.all([CommunityGoal.findOne({ week }), CommunityGoal.findOne({ week: last })]);
    const past = weekView(previous, user, last);
    return { current: weekView(current, user, week), previous: past.claimable ? past : null, minShare: MIN_SHARE, reward: REWARD };
};

/** Recoger el premio de un reto conseguido (de esta semana o de la pasada). No guarda. */
export const claimCommunity = async (user, week, now = new Date()) => {
    const thisWeek = weekKey(now);
    if (week !== thisWeek && week !== previousWeek(thisWeek)) throw new HttpError(409, 'Ese reto ya ha terminado');
    const doc = await CommunityGoal.findOne({ week });
    if (!reached(doc)) throw new HttpError(409, 'Todavía no se ha conseguido');
    if ((user.communityClaims || []).includes(week)) throw new HttpError(409, 'Ya has recogido este premio');
    if (shareOf(doc, user) < MIN_SHARE) throw new HttpError(409, `Tienes que aportar al menos ${MIN_SHARE} para llevarte el premio`);
    user.communityClaims = [...(user.communityClaims || []), week];
    return { rewards: giveRewards(user, REWARD, 'community') };
};

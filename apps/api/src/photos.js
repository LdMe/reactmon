/**
 * Fotografía y concurso semanal de fotos de Lía.
 *
 * - En un combate salvaje se puede hacer una foto (una por combate, sin gastar turno). Va al álbum
 *   (user.album, como mucho ALBUM_LIMIT) con una puntuación según lo especial que sea el momento (photoScore).
 * - Concurso: cada semana (de lunes a domingo, hora del juego) Lía pide fotos de un tipo (themeOf). Cada
 *   jugador presenta una foto de su álbum de ese tipo (puede cambiarla). Al terminar la semana, quien
 *   participó recoge su premio según su puesto (PRIZES), una vez (user.contestClaims).
 */
import mongoose, { Schema } from 'mongoose';
import { randomUUID } from 'node:crypto';
import HttpError from './utils/httpError.js';
import { TYPE_LABELS, todayKey } from './missions.js';
import { spawnTable, rarityAt } from './spawns.js';
import { catchTable, spotRegion } from './fishing.js';
import { giveRewards } from './errands.js';

export const ALBUM_LIMIT = 30;
export const PHOTOGRAPHER = { name: 'Fotógrafa Lía', sprite: 'backpackerf' };

/** Puntos por rareza del pokemon en ese sitio y a esa hora. */
const RARITY_POINTS = { common: 10, uncommon: 20, rare: 40, 'very-rare': 70, legendary: 100 };
const RARITY_LABELS = { common: 'Común', uncommon: 'Poco común', rare: 'Raro', 'very-rare': 'Muy raro', legendary: 'Legendario' };

/**
 * Puntuación de una foto: { score, notes } (notes: lo que suma, para enseñarlo).
 * moment: { rarity, shiny, night, fullHp, asleep, level, withCompanion }; random: el encuadre (0-15).
 */
export const photoScore = (moment, random = Math.random) => {
    const notes = [];
    let score = 0;
    const add = (points, note) => {
        score += points;
        notes.push(note);
    };
    add(RARITY_POINTS[moment.rarity] ?? RARITY_POINTS.common, RARITY_LABELS[moment.rarity] || RARITY_LABELS.common);
    if (moment.shiny) add(100, '¡Shiny!');
    if (moment.asleep) add(15, 'Durmiendo');
    if (moment.fullHp) add(10, 'Sin un rasguño');
    if (moment.night) add(5, 'De noche');
    if (moment.level >= 50) add(10, 'Ejemplar enorme');
    if (moment.withCompanion) add(10, 'Con tu compañero');
    const framing = Math.floor(random() * 16);
    if (framing >= 10) notes.push('Buen encuadre');
    score += framing;
    return { score, notes };
};

/** Rareza del pokemon de un combate: legendario, lo que pica al pescar o la de la zona a esa hora. */
export const battleRarity = async (battle, enemy, zone, time) => {
    if (battle.legendary) return 'legendary';
    if (battle.fished) {
        const region = spotRegion(zone);
        return catchTable(region, 3).find((e) => e.name === enemy.name)?.rarity || 'common';
    }
    const entry = (await spawnTable(zone)).find((e) => e.name === enemy.name || e.id === Number(enemy.id));
    const rarity = entry ? rarityAt(entry, time) : 'common';
    return rarity === 'none' ? 'common' : rarity;
};

/**
 * Hace la foto del rival de un combate salvaje y la guarda en el álbum. No guarda el usuario ni el combate.
 * Devuelve la foto. Errores: no es salvaje, ya hizo una o el álbum está lleno.
 */
export const takePhoto = async (user, battle, enemy, { time, companion = false, random = Math.random, now = new Date() }) => {
    if (battle.kind !== 'wild' || battle.status !== 'active') throw new HttpError(409, 'Solo se pueden hacer fotos a pokemon salvajes');
    if (battle.photo) throw new HttpError(409, 'Ya has hecho la foto de este combate');
    if ((user.album || []).length >= ALBUM_LIMIT) throw new HttpError(409, `El álbum está lleno (${ALBUM_LIMIT} fotos): borra alguna para hacer más`);
    const rarity = await battleRarity(battle, enemy, user.zone, time);
    const { score, notes } = photoScore({
        rarity, shiny: Boolean(enemy.shiny), night: time === 'night', fullHp: enemy.hp >= enemy.maxHp,
        asleep: enemy.status === 'sleep', level: enemy.level || 1, withCompanion: companion,
    }, random);
    const photo = {
        id: randomUUID(), species: enemy.name, speciesId: Number(enemy.id), shiny: Boolean(enemy.shiny),
        types: (enemy.types || []).map((t) => t?.name ?? t), level: enemy.level || 1, zone: user.zone, time,
        rarity, score, notes, date: now,
    };
    user.album = [...(user.album || []), photo];
    user.markModified?.('album');
    battle.photo = true;
    return photo;
};

/** Borra una foto del álbum (si está en el concurso de esta semana, sigue allí). No guarda. */
export const deletePhoto = (user, id) => {
    if (!(user.album || []).some((p) => p.id === id)) throw new HttpError(404, 'Esa foto no existe');
    user.album = user.album.filter((p) => p.id !== id);
    user.markModified?.('album');
};

// ---------------------------------------------------------------------------
// Concurso
// ---------------------------------------------------------------------------

const contestSchema = new Schema({
    week: { type: String, required: true, unique: true },
    theme: { type: String, required: true },
    entries: { type: [{ _id: false, user: Schema.Types.ObjectId, username: String, photo: Schema.Types.Mixed, score: Number, date: Date }], default: [] },
});
export const PhotoContest = mongoose.models.PhotoContest || mongoose.model('PhotoContest', contestSchema);

const DAY = 24 * 60 * 60 * 1000;
/** Semana (su lunes, AAAA-MM-DD, en la hora del juego). */
export const weekKey = (now = new Date()) => {
    const today = todayKey(now);
    const date = new Date(`${today}T12:00:00Z`);
    const back = (date.getUTCDay() + 6) % 7;
    return new Date(date.getTime() - back * DAY).toISOString().slice(0, 10);
};
export const previousWeek = (week) => new Date(new Date(`${week}T12:00:00Z`).getTime() - 7 * DAY).toISOString().slice(0, 10);
/** Último día de la semana (domingo). */
export const weekEnd = (week) => new Date(new Date(`${week}T12:00:00Z`).getTime() + 6 * DAY).toISOString().slice(0, 10);

/** Tema de la semana: los tipos en orden, uno por semana. */
const THEMES = Object.keys(TYPE_LABELS);
export const themeOf = (week) => THEMES[Math.floor(new Date(`${week}T12:00:00Z`).getTime() / (7 * DAY)) % THEMES.length];

/** Premios por puesto (1º, 2º, 3º) y por participar. */
export const PRIZES = [
    { money: 10000, items: [{ item: 'ultra-ball', quantity: 5 }, { item: 'max-elixir', quantity: 2 }] },
    { money: 6000, items: [{ item: 'ultra-ball', quantity: 3 }] },
    { money: 4000, items: [{ item: 'great-ball', quantity: 5 }] },
];
export const TAKING_PART = { money: 1500, items: [{ item: 'great-ball', quantity: 2 }] };

const ranked = (contest) => [...(contest?.entries || [])].sort((a, b) => b.score - a.score || new Date(a.date) - new Date(b.date));
const rankOf = (contest, userId) => ranked(contest).findIndex((e) => String(e.user) === String(userId));
const entryView = (e, i) => ({ rank: i + 1, username: e.username, species: e.photo.species, speciesId: e.photo.speciesId, shiny: e.photo.shiny, score: e.score, notes: e.photo.notes });

/** Presentar una foto al concurso de esta semana (cambia la que tuvieras). */
export const submitPhoto = async (user, photoId, now = new Date()) => {
    const photo = (user.album || []).find((p) => p.id === photoId);
    if (!photo) throw new HttpError(404, 'Esa foto no existe');
    const week = weekKey(now);
    const theme = themeOf(week);
    if (!(photo.types || []).includes(theme)) throw new HttpError(409, `Esta semana Lía busca fotos de pokemon de tipo ${TYPE_LABELS[theme]}`);
    const entry = { user: user._id, username: user.username, photo, score: photo.score, date: now };
    await PhotoContest.updateOne({ week }, { $setOnInsert: { theme } }, { upsert: true });
    await PhotoContest.updateOne({ week }, { $pull: { entries: { user: user._id } } });
    await PhotoContest.updateOne({ week }, { $push: { entries: entry } });
    return entry;
};

/** Premio de un puesto (0 = primero; -1 = no participó). */
export const prizeFor = (rank) => (rank < 0 ? null : PRIZES[rank] || TAKING_PART);

/** Recoger el premio del concurso de la semana pasada. No guarda. */
export const claimContest = async (user, now = new Date()) => {
    const week = previousWeek(weekKey(now));
    if ((user.contestClaims || []).includes(week)) throw new HttpError(409, 'Ya has recogido este premio');
    const contest = await PhotoContest.findOne({ week }).lean();
    const rank = rankOf(contest, user._id);
    if (rank < 0) throw new HttpError(409, 'No participaste en el concurso de la semana pasada');
    user.contestClaims = [...(user.contestClaims || []), week];
    return { rank: rank + 1, rewards: giveRewards(user, prizeFor(rank), 'contest') };
};

/** Lo que ve el cliente: el álbum y el concurso (esta semana y el resultado de la pasada). */
export const albumView = async (user, now = new Date()) => {
    const week = weekKey(now);
    const last = previousWeek(week);
    const [current, previous] = await Promise.all([PhotoContest.findOne({ week }).lean(), PhotoContest.findOne({ week: last }).lean()]);
    const theme = themeOf(week);
    const mine = (current?.entries || []).find((e) => String(e.user) === String(user._id));
    const myLast = rankOf(previous, user._id);
    return {
        album: [...(user.album || [])].sort((a, b) => new Date(b.date) - new Date(a.date)),
        limit: ALBUM_LIMIT,
        host: PHOTOGRAPHER,
        contest: {
            week, theme, themeLabel: TYPE_LABELS[theme], ends: weekEnd(week),
            entries: ranked(current).slice(0, 10).map(entryView),
            count: current?.entries?.length || 0,
            mine: mine ? { photoId: mine.photo.id, score: mine.score, rank: rankOf(current, user._id) + 1 } : null,
        },
        previous: previous ? {
            week: last, themeLabel: TYPE_LABELS[previous.theme] || previous.theme,
            podium: ranked(previous).slice(0, 3).map(entryView),
            count: previous.entries.length,
            rank: myLast >= 0 ? myLast + 1 : null,
            prize: myLast >= 0 ? prizeFor(myLast) : null,
            claimed: (user.contestClaims || []).includes(last),
        } : null,
    };
};

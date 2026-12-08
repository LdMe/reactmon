/**
 * Tablón del Centro Pokémon: rumores entre jugadores. Cuando alguien captura un pokemon raro o muy raro en
 * una zona, se cuelga en el tablón (unos días). Los demás jugadores que pueden ir a esa región lo ven y pueden
 * apuntarlo en su Diario como un rumor más (sale más en esa zona hasta que lo ven, ver journal.js).
 */
import mongoose, { Schema } from 'mongoose';
import { randomUUID } from 'node:crypto';
import HttpError from './utils/httpError.js';
import { spawnTable, rarityAt, TIMES } from './spawns.js';
import { availableRegions, regionOfZoneName, REGIONS } from './regions.js';
import { pendingRumors, addRumor, MAX_ZONE_RUMORS } from './journal.js';
import { battleRarity } from './photos.js';

/** Cuánto dura un aviso en el tablón y cuántos se ven. */
export const BOARD_DAYS = 3;
export const BOARD_SIZE = 30;
const DAY = 24 * 60 * 60 * 1000;
const WORTH = new Set(['rare', 'very-rare']);

const postSchema = new Schema({
    user: { type: Schema.Types.ObjectId, required: true },
    username: String,
    species: String,
    speciesId: Number,
    sprite: String,
    zone: String,
    region: String,
    // Hora de la que habla: si solo sale entonces (null = a cualquier hora)
    time: { type: String, default: null },
    rarity: String,
    date: { type: Date, default: Date.now, expires: BOARD_DAYS * 24 * 60 * 60 },
});
export const BoardPost = mongoose.models.BoardPost || mongoose.model('BoardPost', postSchema);

const cap = (name) => String(name || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/**
 * Tras capturar un salvaje: si era raro en esa zona, se cuelga en el tablón (uno por especie, zona y jugador
 * al día). Devuelve el aviso o null.
 */
export const postCapture = async (user, battle, enemy, time, now = new Date()) => {
    if (battle.kind !== 'wild' || battle.legendary) return null;
    const rarity = await battleRarity(battle, enemy, user.zone, time);
    if (!WORTH.has(rarity)) return null;
    const speciesId = Number(enemy.id);
    if (await BoardPost.exists({ user: user._id, speciesId, zone: user.zone, date: { $gte: new Date(now.getTime() - DAY) } })) return null;
    // Si solo sale a esta hora, el aviso lo dice
    let onlyNow = null;
    if (!battle.fished) {
        const entry = (await spawnTable(user.zone)).find((e) => e.id === speciesId);
        if (entry && TIMES.some((t) => t !== time && rarityAt(entry, t) === 'none')) onlyNow = time;
    }
    return BoardPost.create({
        user: user._id, username: user.username, species: enemy.name, speciesId, sprite: enemy.sprites?.front_default || null,
        zone: user.zone, region: regionOfZoneName(user.zone), time: onlyNow, rarity, date: now,
    });
};

const whenText = (time) => (time === 'night' ? ' de noche' : time === 'day' ? ' de día' : '');

/** Lo que ve el cliente: los avisos recientes de las regiones a las que puede ir (no los suyos). */
export const boardView = async (user) => {
    const regions = availableRegions(user);
    const posts = await BoardPost.find({ region: { $in: regions }, user: { $ne: user._id } }).sort({ date: -1 }).limit(BOARD_SIZE).lean();
    const pending = new Set(pendingRumors(user).map((r) => `${r.speciesId}|${r.zone}`));
    return posts.map((p) => ({
        id: String(p._id), username: p.username, species: p.species, speciesId: p.speciesId, sprite: p.sprite,
        zone: p.zone, regionName: REGIONS[p.region]?.name || p.region, time: p.time, rarity: p.rarity, date: p.date,
        text: `Ha capturado un ${cap(p.species)} en ${p.zone}${whenText(p.time)}.`,
        noted: pending.has(`${p.speciesId}|${p.zone}`),
    }));
};

/** Apuntar un aviso del tablón como rumor en el Diario. No guarda. */
export const noteBoardPost = async (user, id) => {
    const post = await BoardPost.findById(id).lean().catch(() => null);
    if (!post || !availableRegions(user).includes(post.region)) throw new HttpError(404, 'Ese aviso ya no está en el tablón');
    if (String(post.user) === String(user._id)) throw new HttpError(409, 'Ese aviso es tuyo');
    const pending = pendingRumors(user);
    if (pending.some((r) => Number(r.speciesId) === post.speciesId && r.zone === post.zone)) throw new HttpError(409, 'Ya lo tienes apuntado');
    if (pending.filter((r) => r.zone === post.zone).length >= MAX_ZONE_RUMORS) {
        throw new HttpError(409, `Ya tienes ${MAX_ZONE_RUMORS} rumores sin comprobar en ${post.zone}: comprueba alguno antes`);
    }
    return addRumor(user, {
        id: randomUUID(), species: post.species, speciesId: post.speciesId, sprite: post.sprite, zone: post.zone, time: post.time,
        from: post.username, fromSprite: null,
        text: `Lo he capturado en ${post.zone}${whenText(post.time)}. ¡Todavía quedan más!`,
        date: new Date(), found: null, board: true,
    });
};

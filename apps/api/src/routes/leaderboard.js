import { Router } from 'express';
import User from '../models/user.js';
import Battle from '../models/battle.js';
import { publicStyle } from '../style.js';
import { guardiansBoard } from '../domain.js';

const router = Router();

/**
 * Clasificación: Ligas ganadas, medallas, pokemon distintos capturados y victorias PvP.
 * También el récord de la Torre de combate.
 * Solo datos públicos (nombre y contadores).
 */
router.get('/', async (req, res) => {
    const [users, pvp] = await Promise.all([
        User.find({}, { username: 1, badges: 1, capturedPokemons: 1, maxLevel: 1, ironMan: 1, championships: 1, towerRecord: 1, appearance: 1, title: 1, guardian: 1 }).lean(),
        Battle.aggregate([
            { $match: { kind: 'pvp', status: 'won', winner: { $ne: null } } },
            { $group: { _id: '$winner', wins: { $sum: 1 } } },
        ]),
    ]);
    const wins = new Map(pvp.map((p) => [p._id, p.wins]));
    const rows = users.map((u) => ({
        username: u.username,
        ...publicStyle(u),
        badges: u.badges?.length || 0,
        captured: u.capturedPokemons?.length || 0,
        pvpWins: wins.get(u.username) || 0,
        maxLevel: u.maxLevel,
        ironMan: Boolean(u.ironMan),
        championships: u.championships || 0,
        towerRecord: u.towerRecord || 0,
    }));
    rows.sort((a, b) => b.championships - a.championships || b.badges - a.badges || b.captured - a.captured || b.pvpWins - a.pvpWins
        || a.username.localeCompare(b.username));
    res.json(rows.slice(0, 50).map((row, i) => ({ position: i + 1, ...row })));
});

/** Clasificación de guardianes del dominio de gimnasios (ver domain.js). */
router.get('/guardians', async (req, res) => {
    res.json(await guardiansBoard());
});

export default router;

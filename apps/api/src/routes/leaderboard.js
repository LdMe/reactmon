import { Router } from 'express';
import User from '../models/user.js';
import Battle from '../models/battle.js';

const router = Router();

/**
 * Clasificación: medallas, después pokemon distintos capturados y después victorias PvP.
 * Solo datos públicos (nombre y contadores).
 */
router.get('/', async (req, res) => {
    const [users, pvp] = await Promise.all([
        User.find({}, { username: 1, badges: 1, capturedPokemons: 1, maxLevel: 1, ironMan: 1 }).lean(),
        Battle.aggregate([
            { $match: { kind: 'pvp', status: 'won', winner: { $ne: null } } },
            { $group: { _id: '$winner', wins: { $sum: 1 } } },
        ]),
    ]);
    const wins = new Map(pvp.map((p) => [p._id, p.wins]));
    const rows = users.map((u) => ({
        username: u.username,
        badges: u.badges?.length || 0,
        captured: u.capturedPokemons?.length || 0,
        pvpWins: wins.get(u.username) || 0,
        maxLevel: u.maxLevel,
        ironMan: Boolean(u.ironMan),
    }));
    rows.sort((a, b) => b.badges - a.badges || b.captured - a.captured || b.pvpWins - a.pvpWins
        || a.username.localeCompare(b.username));
    res.json(rows.slice(0, 50).map((row, i) => ({ position: i + 1, ...row })));
});

export default router;

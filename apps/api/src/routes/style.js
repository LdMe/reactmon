import { Router } from 'express';
import Gym from '../models/gym.js';
import { getUserOr404 } from '../controllers/guards.js';
import User from '../models/user.js';
import { wardrobeView, buyStyle, wearStyle, publicStyle } from '../style.js';

/** /api/style: armario y tienda de estilo (aspectos de entrenador y títulos) */
const router = Router();
const gyms = () => Gym.find({}, { name: 1, leader: 1, sprite: 1 }).lean();

router.get('/', async (req, res) => {
    res.json(wardrobeView(await getUserOr404(req.user.username), await gyms()));
});

/** Aspecto y título de unos jugadores: ?u=ana,luis -> { ana: { appearance, title }, ... } (máx. 50) */
router.get('/players', async (req, res) => {
    const names = String(req.query.u || '').split(',').map((n) => n.trim()).filter(Boolean).slice(0, 50);
    const users = names.length ? await User.find({ username: { $in: names } }, { username: 1, appearance: 1, title: 1, guardian: 1 }).lean() : [];
    res.json(Object.fromEntries(users.map((u) => [u.username, publicStyle(u)])));
});

/** Comprar: { kind: 'appearance' | 'title', key } */
router.post('/buy', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const list = await gyms();
    buyStyle(user, req.body?.kind === 'title' ? 'title' : 'appearance', String(req.body?.key || ''), list);
    await user.save();
    res.json(wardrobeView(user, list));
});

/** Ponerse un aspecto y/o un título: { appearance?, title? } (title null = ninguno) */
router.put('/', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const list = await gyms();
    wearStyle(user, { appearance: req.body?.appearance, title: req.body?.title }, list);
    await user.save();
    res.json(wardrobeView(user, list));
});

export default router;

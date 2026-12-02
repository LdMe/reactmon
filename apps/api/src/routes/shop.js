import { Router } from 'express';
import { shopCatalog, itemCatalog, buy, useItemOutsideBattle } from '../items.js';
import { getUserOr404 } from '../controllers/guards.js';
import { assertNoActiveBattle } from '../battle/service.js';

/** /api/shop */
export const shopRouter = Router();
/** /api/bag */
export const bagRouter = Router();

const bagOf = (user) => ({ money: user.money, items: Object.fromEntries(user.items || []) });

/** Catálogo de la tienda */
shopRouter.get('/', (req, res) => {
    res.json(shopCatalog());
});

/** Todos los objetos (también los que no están a la venta): para la mochila y el combate */
shopRouter.get('/items', (req, res) => {
    res.json(itemCatalog());
});

shopRouter.post('/buy', async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    await buy(user, req.body.item, req.body.quantity ?? 1);
    res.json(bagOf(user));
});

/** Dinero y mochila del usuario */
bagRouter.get('/', async (req, res) => {
    res.json(bagOf(await getUserOr404(req.user.username)));
});

/** Usar un objeto fuera de combate: { item, pokemonId } */
bagRouter.post('/use', async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    const result = await useItemOutsideBattle(user, req.body.item, req.body.pokemonId);
    res.json({ ...result, bag: bagOf(user) });
});


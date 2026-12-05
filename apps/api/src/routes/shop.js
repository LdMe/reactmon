import { Router } from 'express';
import { shopCatalog, itemCatalog, buy, useItemOutsideBattle, relearnableMoves, evolutionTargets, lureTypes } from '../items.js';
import { itemSellPrice, sellItem } from '../selling.js';
import Pokemon from '../models/pokemon.js';
import Move from '../models/templates/move.js';
import { getMoveData } from '../controllers/pokemon/moveController.js';
import HttpError from '../utils/httpError.js';
import { getUserOr404 } from '../controllers/guards.js';
import { assertNoActiveBattle } from '../battle/service.js';

/** /api/shop */
export const shopRouter = Router();
/** /api/bag */
export const bagRouter = Router();

const bagOf = (user) => ({ money: user.money, items: Object.fromEntries(user.items || []) });

/** Catálogo de la tienda: productos estrella (oferta del día y eventos) y lo de siempre */
shopRouter.get('/', async (req, res) => {
    res.json(await shopCatalog(await getUserOr404(req.user.username)));
});

/** Todos los objetos (también los que no están a la venta): para la mochila y el combate */
shopRouter.get('/items', (req, res) => {
    // sellPrice: lo que paga el sistema por cada uno (null = no se puede vender)
    res.json(itemCatalog().map((item) => ({ ...item, sellPrice: itemSellPrice(item.key) })));
});

shopRouter.post('/buy', async (req, res) => {
    await assertNoActiveBattle(req.user.username);
    const user = await getUserOr404(req.user.username);
    await buy(user, req.body.item, req.body.quantity ?? 1, req.body.offer ? String(req.body.offer) : null);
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
    const result = await useItemOutsideBattle(user, req.body.item, req.body.pokemonId, { move: req.body.move, forget: req.body.forget, type: req.body.type });
    res.json({ ...result, bag: bagOf(user) });
});

/** Vender objetos de la mochila: { item, quantity } */
bagRouter.post('/sell', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const result = sellItem(user, req.body.item, req.body.quantity ?? 1);
    await user.save();
    res.json({ ...result, bag: bagOf(user) });
});

/** Tipos que salen en la zona actual (para el Cebo) y el Cebo o rastro activos */
bagRouter.get('/lure-types', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    res.json({
        zone: user.zone,
        types: await lureTypes(user),
        lure: user.lure?.zone === user.zone ? user.lure : null,
        trail: user.trail?.zone === user.zone ? user.trail.left : 0,
    });
});

/** Objeto evolutivo: en qué evolucionaría cada pokemon del equipo con él ({ [id]: especie | null }). */
bagRouter.get('/evolve-targets/:item', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    res.json(await evolutionTargets(user, req.params.item));
});

/** Movimientos que un pokemon puede recordar con la Escama corazón (con su nombre y tipo). */
bagRouter.get('/relearn/:pokemonId', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const pokemon = await Pokemon.findById(req.params.pokemonId).catch(() => null);
    if (!pokemon || String(pokemon.owner) !== String(user._id)) throw new HttpError(404, 'Pokemon no encontrado');
    const options = relearnableMoves(pokemon);
    const docs = await Move.find({ name: { $in: options.map((m) => m.name) } });
    const byName = new Map(docs.map((d) => [d.name, d]));
    // Los que aún no están en la BD se descargan (una vez) para tener su nombre y tipo
    for (const m of options.filter((o) => !byName.has(o.name))) {
        const doc = await getMoveData({ name: m.name });
        if (doc) byName.set(m.name, await Move.findById(doc._id));
    }
    res.json(options.map((m) => {
        const doc = byName.get(m.name);
        return { ...m, label: doc?.names?.find((n) => n.language?.name === 'es')?.name || m.name, type: doc?.type?.name || null };
    }));
});


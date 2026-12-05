import { Router } from 'express';
import { marketView, quote, createListing, cancelListing, buyListing, unseenSales, markSalesSeen } from '../market.js';

/** /api/market: ofertas del sistema y de jugadores */
const router = Router();

router.get('/', async (req, res) => res.json(await marketView(req.user.username)));
/** Valoración de un pokemon propio y entre qué precios se puede vender */
router.get('/quote/:pokemonId', async (req, res) => res.json(await quote(req.user.username, req.params.pokemonId)));
/** Poner a la venta: { pokemonId, price } */
router.post('/listings', async (req, res) => res.json(await createListing(req.user.username, req.body?.pokemonId, req.body?.price)));
router.delete('/listings/:id', async (req, res) => res.json(await cancelListing(req.user.username, req.params.id)));
/** Ventas propias sin ver (aviso en el mapa) y marcarlas como vistas */
router.get('/sales', async (req, res) => res.json(await unseenSales(req.user.username)));
router.post('/sales/seen', async (req, res) => res.json(await markSalesSeen(req.user.username)));
router.post('/listings/:id/buy', async (req, res) => res.json(await buyListing(req.user.username, req.params.id)));

export default router;

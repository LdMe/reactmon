import { Router } from 'express';
import pokemonController from '../controllers/pokemon/pokemonController.js';
import habitatController from '../controllers/pokemon/habitatController.js';
import typeController from '../controllers/pokemon/typeController.js';
import { isAdmin } from '../middleware/authMiddleware.js';
import { REGIONS, DEFAULT_REGION } from '../regions.js';
import { speciesText } from '../controllers/pokemon/speciesController.js';

const router = Router();

router.get('/', (req, res) => {
    res.send('Hello World!');
});

router.get('/types', async (req, res) => {
    res.json(await typeController.getTypesFromDB());
});

router.get('/templates', async (req, res) => {
    const ids = req.query.ids === "null" ? null : req.query.ids;
    res.json(await pokemonController.getPokemonTemplatesFromDb(ids));
});

// Descarga toda la PokeAPI: tarda mucho y hace cientos de peticiones, solo admins.
// Mejor usar `npm run seed` (scripts/seed.js), que también crea hábitats y zonas.
router.get('/fetch/all', isAdmin, async (req, res) => {
    await pokemonController.fetchAllPokemonsFromApi();
    res.json({ message: "pokemons fetched" });
});

/** Iniciales de una región (?region=brumaria); sin ella, los de Auria */
router.get('/starter', async (req, res) => {
    const region = REGIONS[req.query.region] ? req.query.region : DEFAULT_REGION;
    const starters = await pokemonController.getPokemons(REGIONS[region].starters, 5);
    // Con su descripción de la Pokédex y su categoría, para la ventana de confirmar
    res.json(await Promise.all(starters.filter(Boolean).map(async (p) => ({ ...p, ...(await speciesText(Number(p.id))) }))));
});

router.get("/habitats", habitatController.getHabitats);

router.get("/legendary", async (req, res) => {
    res.json(await pokemonController.getLegendaryPokemons());
});

export default router;

import { Router } from 'express';
import pokemonController from '../controllers/pokemon/pokemonController.js';
import habitatController from '../controllers/pokemon/habitatController.js';
import typeController from '../controllers/pokemon/typeController.js';
import { isAdmin } from '../middleware/authMiddleware.js';
import { getUserOr404, sameId } from '../controllers/guards.js';
import HttpError from '../utils/httpError.js';
import Pokemon from '../models/pokemon.js';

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
router.get('/fetch/all', isAdmin, async (req, res) => {
    await pokemonController.fetchAllPokemonsFromApi();
    res.json({ message: "pokemons fetched" });
});

router.get('/fetch/:id', async (req, res) => {
    const id = req.params.id;

    // Lectura de un pokemon existente por _id (el estadio PvP lo usa para ver al rival).
    if (isNaN(id)) {
        const pokemon = await pokemonController.getPokemonByIdFromDb(id);
        if (!pokemon) throw new HttpError(404, "pokemon no encontrado");
        res.json(pokemon);
        return;
    }

    throw new HttpError(404, "Los rivales se generan al empezar un combate (/api/battle)");
});

router.get('/starter', async (req, res) => {
    res.json(await pokemonController.getStarterPokemons());
});

/**
 * Ataque del PvP del estadio: con un pokemon del equipo propio contra el equipo
 * de otro jugador conectado. Los combates contra la máquina van por /api/battle.
 * (Provisional: el PvP se resuelve en el servidor en la Fase 3.)
 */
router.post('/attack', async (req, res) => {
    const { pokemon1, pokemon2 } = req.body;
    const user = await getUserOr404(req.user.username);
    if (!user.pokemons.some((p) => sameId(p, pokemon1))) {
        throw new HttpError(403, "Ese pokemon no es de tu equipo");
    }
    const rival = await Pokemon.findById(pokemon2).populate('owner').catch(() => null);
    const owner = rival?.owner;
    if (!owner || sameId(owner._id, user._id) || !owner.isConnected || !owner.pokemons.some((p) => sameId(p, rival._id))) {
        throw new HttpError(403, "No puedes atacar a ese pokemon");
    }
    const result = await pokemonController.attack(pokemon1, pokemon2);
    if (!result || result.error) throw new HttpError(404, result?.error || "pokemon no encontrado");
    res.json(result);
});

router.get("/habitats", habitatController.getHabitats);

router.get("/legendary", async (req, res) => {
    res.json(await pokemonController.getLegendaryPokemons());
});

export default router;

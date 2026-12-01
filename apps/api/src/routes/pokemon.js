import { Router } from 'express';
import pokemonController from '../controllers/pokemon/pokemonController.js';
import habitatController from '../controllers/pokemon/habitatController.js';
import typeController from '../controllers/pokemon/typeController.js';
import userController from '../controllers/userController.js';
import zoneController from '../controllers/pokemon/zoneController.js';
import { isAdmin } from '../middleware/authMiddleware.js';
import { getUserOr404, getOwnedPokemon, getEnemyOfUser, getTeamMaxLevel, sameId } from '../controllers/guards.js';
import HttpError from '../utils/httpError.js';
import Pokemon from '../models/pokemon.js';

const router = Router();

const MAX_LEVEL = 100;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const parseLevel = (value) => parseInt(value, 10) || 5;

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

/**
 * Rival aleatorio de la zona del usuario.
 * El nivel lo pide el cliente, pero el servidor lo limita según el equipo:
 * salvajes hasta el nivel máximo del equipo, entrenadores hasta un 25 % más.
 */
router.get('/fetch/random', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const trainer = req.query.trainer === 'true';
    const teamMax = await getTeamMaxLevel(user);
    const cap = trainer ? Math.ceil(teamMax * 1.25) : teamMax;
    const level = clamp(parseLevel(req.query.level), 1, Math.min(cap, MAX_LEVEL));

    const pokemon = await pokemonController.getNewRandomPokemon(level, trainer, user.zone);
    if (!pokemon) throw new HttpError(503, "No se ha podido generar el pokemon");
    pokemon.origin = trainer ? 'trainer' : 'wild';
    await pokemon.save();

    user.enemies.push(pokemon._id);
    user.seenPokemons = [...new Set([...user.seenPokemons, pokemon.id])];
    await user.save();
    res.json(pokemon);
});

router.get('/fetch/:id', async (req, res) => {
    const id = req.params.id;

    // Con un _id de Mongo: lectura de un pokemon existente (el estadio PvP lo usa para ver al rival).
    if (isNaN(id)) {
        const pokemon = await pokemonController.getPokemonByIdFromDb(id);
        if (!pokemon) throw new HttpError(404, "pokemon no encontrado");
        res.json(pokemon);
        return;
    }

    // Con un número: solo para los entrenadores del gimnasio de la zona actual.
    // La especie y el nivel tienen que coincidir con la definición del gimnasio.
    const user = await getUserOr404(req.user.username);
    const gym = await zoneController.getGymByZone(user.zone);
    const level = parseLevel(req.query.level);
    const gymPokemon = (gym?.trainers || [])
        .flatMap((trainer) => trainer?.pokemons || [])
        .find((p) => String(p.id) === String(id) && p.level === level);
    if (!gymPokemon) {
        throw new HttpError(403, "Ese pokemon no está en el gimnasio de tu zona");
    }

    const pokemon = await pokemonController.getNewPokemon(id, { level, save: true, trainer: true });
    if (!pokemon) throw new HttpError(404, "pokemon no encontrado");
    pokemon.origin = 'trainer';
    await pokemon.save();
    user.enemies.push(pokemon._id);
    await user.save();
    res.json(pokemon);
});

router.get('/starter', async (req, res) => {
    res.json(await pokemonController.getStarterPokemons());
});

/**
 * Un ataque entre un pokemon del equipo del usuario y uno de sus rivales (en cualquier sentido),
 * o, en el PvP del estadio, contra el equipo de otro jugador conectado.
 */
router.post('/attack', async (req, res) => {
    const { pokemon1, pokemon2 } = req.body;
    const user = await getUserOr404(req.user.username);
    const inTeam = (id) => user.pokemons.some((p) => sameId(p, id));

    const [own, enemy] = inTeam(pokemon1) ? [pokemon1, pokemon2] : [pokemon2, pokemon1];
    if (!inTeam(own)) throw new HttpError(403, "Ninguno de los pokemon es de tu equipo");

    const rival = await Pokemon.findById(enemy).populate('owner').catch(() => null);
    if (rival?.owner) {
        // PvP del estadio: solo atacando yo, y contra el equipo de otro jugador conectado.
        // (Provisional: el PvP se resuelve en el servidor en la Fase 3.)
        const isRivalTeam = rival.owner.pokemons.some((p) => sameId(p, rival._id));
        if (!sameId(own, pokemon1) || sameId(rival.owner._id, user._id) || !rival.owner.isConnected || !isRivalTeam) {
            throw new HttpError(403, "No puedes atacar a ese pokemon");
        }
    } else {
        await getEnemyOfUser(user, enemy);
    }

    const result = await pokemonController.attack(pokemon1, pokemon2);
    if (!result || result.error) throw new HttpError(404, result?.error || "pokemon no encontrado");
    res.json(result);
});

/**
 * Sube un nivel a un pokemon del equipo a cambio de un rival derrotado.
 * Salvajes: solo si el rival tenía más nivel. Entrenadores: siempre.
 * (Mismas reglas que aplicaba antes el cliente. El rival se consume.)
 */
router.put('/level', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const pokemon = await getOwnedPokemon(user, req.body.pokemon);

    const defeated = await Pokemon.find({ _id: { $in: user.enemies }, owner: null, hp: 0 });
    const reward = defeated.find((enemy) =>
        enemy.origin === 'trainer' || enemy.level > pokemon.level);
    if (!reward) {
        throw new HttpError(409, "No has derrotado a ningún rival que te dé experiencia");
    }
    await Pokemon.deleteOne({ _id: reward._id });
    user.enemies = user.enemies.filter((id) => !sameId(id, reward._id));
    await user.save();

    const result = await pokemonController.addLevel(pokemon._id);
    if (!result) throw new HttpError(500, "No se ha podido subir de nivel");
    res.json(result);
});

/** Intento de captura de un rival salvaje. La probabilidad se calcula con la vida guardada en la BD. */
router.post('/capture', async (req, res) => {
    const user = await getUserOr404(req.user.username);
    const enemy = await getEnemyOfUser(user, req.body.pokemon);
    if (enemy.origin !== 'wild') throw new HttpError(403, "Solo se pueden capturar pokemon salvajes");
    if (enemy.hp <= 0) throw new HttpError(409, "El pokemon está debilitado");
    if (user.pokemons.length >= 6) throw new HttpError(409, "No puedes tener más de 6 pokemons");

    const probability = 1.05 - enemy.hp / enemy.maxHp;
    if (Math.random() >= probability) {
        res.json({ captured: false });
        return;
    }
    const data = await userController.captureEnemy(user, enemy);
    res.json({ captured: true, ...data });
});

router.get("/habitats", habitatController.getHabitats);

router.get("/legendary", async (req, res) => {
    res.json(await pokemonController.getLegendaryPokemons());
});

export default router;

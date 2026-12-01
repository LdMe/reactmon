import Pokemon from "../models/pokemon.js";
import User from "../models/user.js";
import HttpError from "../utils/httpError.js";

const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

export const getUserOr404 = async (username) => {
    const user = await User.findOne({ username });
    if (!user) throw new HttpError(404, "Usuario no encontrado");
    return user;
};

/** Pokémon del equipo o del PC del usuario. */
export const getOwnedPokemon = async (user, pokemonId) => {
    const pokemon = await Pokemon.findById(pokemonId).catch(() => null);
    if (!pokemon || !sameId(pokemon.owner, user._id)) {
        throw new HttpError(403, "No es tu pokemon");
    }
    return pokemon;
};

/** Enemigo generado para este usuario (está en user.enemies y no tiene dueño). */
export const getEnemyOfUser = async (user, pokemonId) => {
    if (!user.enemies.some((id) => sameId(id, pokemonId))) {
        throw new HttpError(403, "Ese pokemon no es un rival tuyo");
    }
    const pokemon = await Pokemon.findById(pokemonId).catch(() => null);
    if (!pokemon || pokemon.owner) {
        throw new HttpError(404, "Rival no encontrado");
    }
    return pokemon;
};

/** Nivel más alto del equipo del usuario (1 si no tiene equipo). */
export const getTeamMaxLevel = async (user) => {
    const team = await Pokemon.find({ _id: { $in: user.pokemons } }, { level: 1 });
    return Math.max(1, ...team.map((p) => p.level || 1));
};

export { sameId };

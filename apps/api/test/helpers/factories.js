import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../../src/app.js';
import User from '../../src/models/user.js';
import Pokemon from '../../src/models/pokemon.js';
import Type from '../../src/models/templates/type.js';
import Move from '../../src/models/templates/move.js';

const STAT_NAMES = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];

export const createType = (name = 'normal', relations = {}) => Type.create({
    name,
    damage_relations: {
        double_damage_to: [], half_damage_to: [], no_damage_to: [],
        double_damage_from: [], half_damage_from: [], no_damage_from: [],
        ...relations,
    },
});

export const createMove = async ({ name = 'tackle', power = 40, accuracy = 100, type, es } = {}) => {
    const moveType = type || await Type.findOne({ name: 'normal' }) || await createType('normal');
    return Move.create({ name, power, accuracy, pp: 35, priority: 0, damage_class: { name: 'physical' }, type: moveType._id,
        names: es ? [{ language: { name: 'es' }, name: es }] : [] });
};

export const createUser = async ({ username = 'ash', password = 'pikachu123', ...rest } = {}) => {
    const hashed = await bcrypt.hash(password, 4);
    return User.create({ username, password: hashed, ...rest });
};

/**
 * Crea un Pokémon en la BD. Con `owner` se añade también al equipo (o al PC con `saved`).
 * Sin `owner` es un Pokémon salvaje/enemigo.
 */
export const createPokemon = async ({ owner = null, saved = false, level = 5, hp, name = 'rattata', id = 19, moves = null, baseStat = 50 } = {}) => {
    const activeMoves = moves || [await Move.findOne({ name: 'tackle' }) || await createMove()];
    const stats = STAT_NAMES.map((stat) => ({ base_stat: baseStat, multiplier: 1, stat: { name: stat } }));
    const maxHp = Math.floor(0.01 * 2 * baseStat * level + 10 + level);
    const pokemon = await Pokemon.create({
        name, id, level, stats, maxHp, hp: hp ?? maxHp, baseHp: baseStat,
        types: [{ name: 'normal' }], moves: [], evolutions: [], sprites: {},
        activeMoves: activeMoves.map((m) => m._id),
        owner: owner?._id ?? null,
    });
    if (owner) {
        const field = saved ? 'savedPokemons' : 'pokemons';
        await User.updateOne({ _id: owner._id }, { $push: { [field]: pokemon._id } });
    }
    return pokemon;
};

/** Hace login y devuelve la cabecera Cookie lista para usar con supertest. */
export const login = async (username = 'ash', password = 'pikachu123') => {
    const res = await request(app).post('/api/user/login').send({ username, password });
    if (res.status !== 200) throw new Error(`login falló: ${res.status} ${JSON.stringify(res.body)}`);
    return res.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ');
};

/** Usuario creado + cookie de sesión. */
export const userWithSession = async (opts = {}) => {
    const user = await createUser(opts);
    const cookie = await login(user.username, opts.password || 'pikachu123');
    return { user, cookie };
};

export const api = () => request(app);

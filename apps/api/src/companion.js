/**
 * Compañero: un pokemon de tu equipo que va contigo (user.companion). Se ve en el mapa y comenta lo que
 * pasa en la zona: un rumor por comprobar, una leyenda cerca, el Equipo Ocaso, la hora, el sitio o lo
 * que le gusta de él según su tipo. Al explorar juntos sube vuestro vínculo y, si ya es alto, a veces
 * encuentra algo (ver explore.js).
 */
import HttpError from './utils/httpError.js';
import { sameId } from './controllers/guards.js';
import { bondInfo, bondOf } from './config/bond.js';
import { pendingRumors } from './journal.js';
import { legendHere } from './legends.js';
import { activeChapter } from './villains.js';

/** Vínculo para que encuentre cosas al explorar. */
export const COMPANION_FIND_BOND = 150;

/** Su pokemon de compañía, si sigue en el equipo (si no, null). */
export const companionIn = (user, team) =>
    (user.companion ? team.find((p) => sameId(p._id, user.companion)) || null : null);

/** Elige compañero (o ninguno con null). Tiene que estar en el equipo. No guarda. */
export const setCompanion = (user, pokemonId) => {
    if (!pokemonId) {
        user.companion = null;
        return null;
    }
    if (!(user.pokemons || []).some((id) => sameId(id?._id ?? id, pokemonId))) {
        throw new HttpError(400, 'Tu compañero tiene que estar en el equipo');
    }
    user.companion = pokemonId;
    return pokemonId;
};

const cap = (name) => String(name || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const typesOf = (pokemon) => (pokemon.types || []).map((t) => t?.name ?? t);
const pickOne = (list, random) => list[Math.floor(random() * list.length)];

/** Lo que le gusta (o no) de cada sitio según su tipo: [tipos, sitios, frases]. */
const LIKES = [
    [['water'], ['sea', 'waters-edge'], ['{name} mira el agua con ganas de darse un chapuzón.', '{name} chapotea feliz en la orilla.']],
    [['fire'], ['sea', 'waters-edge'], ['{name} se aleja del agua todo lo que puede.', 'A {name} no le hace ninguna gracia tanta humedad.']],
    [['grass', 'bug'], ['forest', 'grassland'], ['{name} se siente como en casa entre tanto verde.', '{name} se ha parado a oler unas flores.']],
    [['rock', 'ground', 'steel'], ['cave', 'mountain', 'rough-terrain'], ['{name} está a gusto entre las rocas.', '{name} escarba en el suelo con curiosidad.']],
    [['flying'], ['mountain', 'sea'], ['{name} mira al cielo como si quisiera echar a volar.', 'El viento de aquí le encanta a {name}.']],
    [['electric'], ['urban'], ['{name} se ha quedado mirando las farolas.', 'Las luces de la ciudad tienen a {name} muy animado.']],
    [['ghost', 'psychic'], ['rare', 'cave'], ['{name} parece notar algo que tú no ves.', '{name} se queda muy quieto, como escuchando.']],
    [['ice'], ['mountain'], ['A {name} le encanta el frío de aquí arriba.']],
];

/** Según vuestro vínculo (corazones 0-5). */
const BY_BOND = [
    ['{name} te mira de reojo. Todavía no se fía del todo.'],
    ['{name} camina a tu lado, aunque a su aire.', '{name} se ha distraído con una piedra.'],
    ['{name} camina a tu lado.', '{name} parece contento de ir contigo.'],
    ['{name} no se separa de ti.', '{name} te da un empujoncito para que sigas andando.'],
    ['{name} te mira como diciendo: «¿a dónde vamos ahora?».', '{name} va pegado a ti, atento a todo.'],
    ['{name} te sonríe. Hacéis un gran equipo.', '{name} y tú os entendéis sin palabras.'],
];

/**
 * Lo que comenta ahora. `ctx`: { place, time, hurt }. Lo urgente (vida, leyenda, Ocaso, rumor) va antes
 * que lo demás; entre lo demás, una al azar.
 */
export const companionLine = (user, pokemon, { place = null, time = 'day', hurt = false } = {}, random = Math.random) => {
    const name = cap(pokemon.name);
    const say = (text) => text.replaceAll('{name}', name);
    const types = typesOf(pokemon);

    if (hurt) return say('{name} está agotado. Le vendría bien pasar por el Centro Pokémon.');
    if (legendHere(user)) return say('{name} está inquieto. Algo enorme ronda por aquí.');
    if (activeChapter(user)) return say(pickOne(['{name} gruñe en voz baja. No le gusta nada la gente del Equipo Ocaso.', '{name} no le quita ojo a los uniformes del Equipo Ocaso.'], random));

    const rumors = pendingRumors(user).filter((r) => r.zone === user.zone);
    const now = rumors.find((r) => !r.time || r.time === time);
    if (now && random() < 0.6) return say(`{name} olfatea el aire. ¿Andará cerca el ${cap(now.species)} del rumor?`);
    const later = rumors.find((r) => r.time && r.time !== time);
    if (later && random() < 0.4) {
        return say(`{name} mira hacia la espesura. Quizá ${later.time === 'night' ? 'de noche' : 'de día'} haya suerte con el ${cap(later.species)}.`);
    }

    const options = [];
    for (const [likeTypes, places, lines] of LIKES) {
        if (place && places.includes(place) && likeTypes.some((t) => types.includes(t))) options.push(...lines);
    }
    if (time === 'night') {
        options.push(types.some((t) => t === 'dark' || t === 'ghost')
            ? '{name} parece más despierto ahora que es de noche.'
            : '{name} bosteza. Se está haciendo tarde.');
    }
    options.push(...BY_BOND[bondInfo(bondOf(pokemon)).hearts]);
    return say(pickOne(options, random));
};

/** Lo que ve el cliente en el mapa: el compañero (o null) con su vínculo y lo que dice. */
export const companionView = (user, team, ctx = {}, random = Math.random) => {
    const pokemon = companionIn(user, team);
    if (!pokemon) return { pokemon: null, line: null };
    return {
        pokemon: {
            _id: String(pokemon._id), name: pokemon.name, id: pokemon.id, shiny: Boolean(pokemon.shiny), sprites: pokemon.sprites,
            level: pokemon.level, bond: bondInfo(bondOf(pokemon)),
        },
        line: companionLine(user, pokemon, { ...ctx, hurt: pokemon.hp === 0 || pokemon.hp < pokemon.maxHp / 4 }, random),
    };
};

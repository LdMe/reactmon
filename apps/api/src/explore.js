/**
 * Explorar la zona: casi siempre sale un pokemon salvaje, pero a veces pasa otra cosa.
 *   find-item  encuentras objetos (según tu nivel máximo, mejores cuanto más avanzas)
 *   find-money encuentras dinero
 *   healer     alguien cura a tu equipo (solo si lo necesita)
 *   gift       un entrenador te regala algo mejor
 *   trail      un rastro: los siguientes encuentros en esta zona son más raros (y algo más shiny)
 *   companion-find  tu compañero encuentra algo (con vínculo alto, ver companion.js)
 *   rumor      alguien te cuenta que ha visto un pokemon poco común en la zona (se apunta en el Diario, ver journal.js)
 *   explorer-page  una página del diario del explorador escondida en la zona (ver explorer.js)
 * Quien te regala algo o te cura es un personaje con su sprite: de los entrenadores de la zona, de la
 * gente típica de ese sitio (pescadores en la costa, montañeros en la cumbre...) o de la general
 * (enfermera, abuelos, niños...). Ver PEOPLE y `personFor`.
 * Los hallazgos (objetos, dinero y regalos) tienen un máximo al día para que no compense
 * explorar sin parar en vez de jugar. Probabilidad y máximo en Ajustes (explore).
 */
import Pokemon from './models/pokemon.js';
import HttpError from './utils/httpError.js';
import { getSettings } from './settings.js';
import { getItem, addItems, countOf, MAX_ITEM_STACK } from './items.js';
import { addMoney } from './economy.js';
import Zone from './models/templates/zone.js';
import { trainerTypes, typeKeyFor, trainerFullName } from './trainerLines.js';
import { spawnTable } from './spawns.js';
import { makeRumor, rumorCandidates, pendingRumors, MAX_ZONE_RUMORS } from './journal.js';
import { pageHere, findPage, pageNotice } from './explorer.js';
import { companionIn, COMPANION_FIND_BOND } from './companion.js';
import { addBond, bondOf } from './bond.js';

export const TRAIL_ENCOUNTERS = 3;

/** [objeto, mínimo, máximo, peso] por tramo de nivel máximo del jugador. */
const FINDS = {
    low: [['potion', 1, 2, 10], ['poke-ball', 1, 3, 10], ['antidote', 1, 1, 4], ['paralyze-heal', 1, 1, 4], ['awakening', 1, 1, 3], ['super-potion', 1, 1, 3], ['great-ball', 1, 1, 2], ['oran-berry', 1, 2, 5]],
    mid: [['super-potion', 1, 2, 10], ['great-ball', 1, 2, 10], ['full-heal', 1, 1, 5], ['revive', 1, 1, 4], ['elixir', 1, 1, 3], ['hyper-potion', 1, 1, 2], ['ultra-ball', 1, 1, 2], ['heart-scale', 1, 1, 1], ['sitrus-berry', 1, 1, 4], ['lum-berry', 1, 1, 2]],
    high: [['hyper-potion', 1, 2, 10], ['ultra-ball', 1, 2, 10], ['revive', 1, 2, 6], ['full-heal', 1, 2, 4], ['max-elixir', 1, 1, 3], ['heart-scale', 1, 1, 2], ['tm-rock-slide', 1, 1, 1], ['tm-brick-break', 1, 1, 1], ['sitrus-berry', 1, 2, 4], ['leftovers', 1, 1, 1]],
};
/** Regalos de entrenadores: un tramo por encima, y alguna MT. */
const GIFTS = {
    low: [['super-potion', 2, 3, 10], ['great-ball', 2, 3, 10], ['heart-scale', 1, 1, 2], ['tm-water-pulse', 1, 1, 1], ['tm-bullet-seed', 1, 1, 1]],
    mid: [['hyper-potion', 1, 2, 10], ['ultra-ball', 2, 3, 10], ['revive', 2, 2, 5], ['heart-scale', 1, 1, 3], ['tm-dig', 1, 1, 1], ['tm-aerial-ace', 1, 1, 1]],
    high: [['ultra-ball', 3, 5, 10], ['max-elixir', 1, 2, 6], ['revive', 2, 3, 6], ['heart-scale', 1, 2, 4], ['tm-iron-tail', 1, 1, 1], ['tm-body-slam', 1, 1, 1]],
};
/**
 * Gente que te puedes encontrar. sprite: aspecto (content/appearances.js); places: entornos donde sale
 * (sin ellos, en cualquier sitio); names: sus nombres (si no, los del título); gift/heal: lo que dice al
 * darte algo o al curar a tu equipo (sin heal, no cura).
 */
const PEOPLE = [
    // En cualquier sitio
    { title: 'Enfermera', sprite: 'nurse', heal: ['Vaya, tus pokemon están agotados. Déjamelos un momento... ¡Listos, como nuevos!', '¡Estoy de ronda por la zona! Tus pokemon ya están curados. ¡Cuídalos mucho!'] },
    { title: 'Médico', sprite: 'doctor', heal: ['Soy médico de pokemon. Déjame echarles un vistazo... Ya está: tu equipo está perfecto.'] },
    { title: 'Cuidadora', sprite: 'nurseryaide', heal: ['¡Ay, pobrecitos! Tengo de todo en la cesta. Ya están mucho mejor.'], gift: ['Me sobró esto de la guardería. ¡Para ti!'] },
    { title: 'Abuela', sprite: 'madame', names: ['Remedios', 'Pilar', 'Carmen', 'Rosario', 'Amparo'], heal: ['Ven, que te preparo una infusión. Y a tus pokemon también... ¡Así, que estaban muy cansados!'], gift: ['Ay, qué pokemon tan bien cuidados. Toma esto, que a mí ya no me hace falta.', 'Mi nieto también era entrenador. Llévate esto, cielo.'] },
    { title: 'Abuelo', sprite: 'gentleman', names: ['Paco', 'Manolo', 'Julián', 'Ramón', 'Emilio'], gift: ['En mis tiempos no había de esto. Toma, a ti te hará más falta.', 'Me recuerdas a mí de joven. Te lo regalo.'] },
    { title: 'Niña', sprite: 'preschoolerf', names: ['Lucía', 'Martina', 'Paula', 'Vega'], gift: ['¡Tus pokemon son chulísimos! ¡Te regalo esto!', '¡Mira lo que he encontrado! Bueno... ¡te lo doy!'] },
    { title: 'Niño', sprite: 'pokekid', names: ['Hugo', 'Leo', 'Dani', 'Mateo'], gift: ['¡Algún día seré como tú! Toma, para tu viaje.'] },
    { title: 'Entrenador veterano', sprite: 'veteran', gift: ['Me recuerdas a mí cuando empezaba. Te servirá más a ti que a mí.'] },
    { title: 'Entrenadora veterana', sprite: 'veteranf', gift: ['Se ve que entrenas en serio. Toma, te lo has ganado.'] },
    { title: 'Criadora', sprite: 'pokemonbreederf', heal: ['Crío pokemon por aquí cerca. Descansa un rato en casa: tu equipo se recupera del todo.'], gift: ['A mis pokemon les sobra. ¡Que lo aprovechen los tuyos!'] },
    { title: 'Investigador', sprite: 'scientist', gift: ['Estoy estudiando a los entrenadores de la zona. Gracias por tu ayuda, acepta esto.'] },
    { title: 'Policía', sprite: 'policeman', names: ['Gómez', 'Ruiz', 'Navarro'], gift: ['¡Alto! Ah, no, que eres entrenador. Toma, alguien perdió esto por aquí.'] },
    { title: 'Mochilero', sprite: 'backpacker', gift: ['Llevo demasiado peso en la mochila. ¡Toma, para ti!'] },
    // Campo y pueblos
    { title: 'Ganadero', sprite: 'rancher', places: ['grassland'], heal: ['Pasa a la granja, que hay leche Mu-mu recién ordeñada. ¡Tus pokemon vuelven a estar en plena forma!'], gift: ['La cosecha ha sido buena este año. Llévate esto.'] },
    { title: 'Pastelera', sprite: 'baker', places: ['grassland', 'urban'], heal: ['¡Acabo de hornear! Tus pokemon se han comido una bandeja entera y están como nuevos.'], gift: ['Me han sobrado del mercado. ¡Toma!'] },
    { title: 'Granjera', sprite: 'cowgirl', places: ['grassland'], gift: ['¡Yija! Esto me lo dejó un viajero. ¡Para ti!'] },
    // Bosque
    { title: 'Jardinero', sprite: 'gardener', places: ['forest', 'grassland'], gift: ['Podando los arbustos he encontrado esto. Te lo regalo.'] },
    { title: 'Aromaterapeuta', sprite: 'aromalady', names: ['Flora', 'Azahar', 'Violeta'], places: ['forest', 'grassland', 'rare'], heal: ['Respira hondo... El aroma de estas flores calma a cualquiera. Tus pokemon están recuperados.'] },
    { title: 'Cazabichos', sprite: 'bugcatcher', places: ['forest'], gift: ['¡He cazado un montón hoy! Esto no lo necesito.'] },
    // Agua
    { title: 'Pescador', sprite: 'fisherman', places: ['waters-edge', 'sea'], gift: ['Hoy no pican, pero ha salido esto en el anzuelo. ¡Para ti!'] },
    { title: 'Niña del flotador', sprite: 'tuberf', names: ['Alba', 'Noa', 'Irene'], places: ['waters-edge', 'sea'], gift: ['¡Lo he encontrado en la arena! ¡Te lo regalo!'] },
    { title: 'Socorrista', sprite: 'swimmerf', names: ['Marina', 'Laura', 'Nerea'], places: ['waters-edge', 'sea'], heal: ['¡Socorrista de guardia! Tus pokemon estaban agotados, pero ya están bien.'] },
    { title: 'Marinero', sprite: 'sailor', places: ['sea', 'waters-edge'], gift: ['¡Ahoy! El mar trae cosas curiosas. Quédatela.'] },
    // Ciudad
    { title: 'Camarera', sprite: 'waitress', places: ['urban'], heal: ['¡Invita la casa! Un buen descanso en la cafetería y tu equipo vuelve a estar a tope.'] },
    { title: 'Doncella', sprite: 'maid', places: ['urban'], heal: ['La señora de la casa insiste en que descanséis. Tu equipo está recuperado.'], gift: ['De parte de la señora de la casa.'] },
    { title: 'Dama del parasol', sprite: 'parasollady', names: ['Elena', 'Victoria', 'Inés'], places: ['urban', 'sea'], gift: ['Qué calor... Toma, a mí no me sirve de nada.'] },
    // Cuevas, montaña y terreno abrupto
    { title: 'Buscarruinas', sprite: 'ruinmaniac', places: ['cave', 'rough-terrain', 'rare'], gift: ['¡Excavando he encontrado esto! No es lo que buscaba: para ti.'] },
    { title: 'Montañero', sprite: 'hiker', places: ['mountain', 'cave', 'rough-terrain'], heal: ['Hay un refugio aquí al lado. Descansa: tu equipo se recupera del todo.'], gift: ['¡Lo que pesa la mochila en la subida! Toma, llévalo tú.'] },
    // Lugares sagrados
    { title: 'Sabio', sprite: 'sage', places: ['rare', 'mountain'], names: ['Zen', 'Kiyoshi', 'Hoshi'], heal: ['La paz de este lugar sana a quien la busca. Tus pokemon se han recuperado.'], gift: ['Lo que no se usa, mejor que lo tenga quien lo necesita.'] },
    { title: 'Médium', sprite: 'medium', names: ['Selene', 'Morgana', 'Luna'], places: ['rare', 'cave'], gift: ['Los espíritus me dicen que esto es para ti...'] },
];

/** Lo que dicen los entrenadores de la zona al darte algo. */
const TRAINER_GIFT = ['¡Buen combate el de antes! Bueno, no luchamos... ¡pero toma igualmente!', '¡Eh, tú! Esto me sobra. ¡Para ti!', 'Entrenamos por la misma zona. Toma, que seguro que te viene bien.'];

/** Entorno de la zona: su hábitat de PokeAPI o, si no tiene, lo que dice su nombre. */
const PLACE_WORDS = [
    [/costa|playa|bah[ií]a|isla|arrecife|puerto|faro/i, 'sea'],
    [/lago|cascada|r[ií]o|arrozal|marisma/i, 'waters-edge'],
    [/bosque|selva|cerezo|bamb[uú]|senda/i, 'forest'],
    [/gruta|cueva|caverna|mina/i, 'cave'],
    [/pico|cumbre|monte|monta[ñn]a|cielo/i, 'mountain'],
    [/ca[ñn][oó]n|volc[aá]n|acantilado|desierto/i, 'rough-terrain'],
    [/santuario|templo|campana/i, 'rare'],
    [/ciudad|metr[oó]polis|villa/i, 'urban'],
    [/llanura|pueblo|molino|prado|pradera/i, 'grassland'],
];
export const placeOf = (zone) => {
    if (zone?.habitat) return zone.habitat;
    const name = zone?.name || '';
    return PLACE_WORDS.find(([re]) => re.test(name))?.[1] || null;
};

const pickOne = (list, random) => list[Math.floor(random() * list.length)];

/**
 * Quién aparece. `kind`: 'gift' o 'heal'. Para regalos, a veces uno de los entrenadores de la zona;
 * si no, la gente de ese entorno (más probable) o la de cualquier sitio. { name, title, sprite, text }
 */
export const personFor = (kind, zone, random = Math.random) => {
    const place = placeOf(zone);
    if (kind === 'gift' && zone?.trainers?.length && random() < 0.4) {
        const types = trainerTypes();
        const trainer = pickOne(zone.trainers, random);
        const type = types[typeKeyFor(trainer.title, types)];
        if (trainer.title && type?.sprite) {
            return { name: trainerFullName(trainer.title, trainer.name, random), title: trainer.title, sprite: type.sprite, text: pickOne(TRAINER_GIFT, random) };
        }
    }
    const able = PEOPLE.filter((p) => p[kind]?.length);
    const local = able.filter((p) => p.places?.includes(place));
    const general = able.filter((p) => !p.places);
    const person = pickOne(local.length && random() < 0.6 ? local : general, random);
    const name = person.names ? `${person.title} ${pickOne(person.names, random)}` : trainerFullName(person.title, '', random);
    return { name, title: person.title, sprite: person.sprite, text: pickOne(person[kind], random) };
};

const tierFor = (user) => ((user.maxLevel || 10) < 25 ? 'low' : (user.maxLevel || 10) < 45 ? 'mid' : 'high');
const today = () => new Date().toISOString().slice(0, 10);
const weighted = (list, random, weightOf = (x) => x.at(-1)) => {
    const total = list.reduce((sum, x) => sum + weightOf(x), 0);
    let roll = random() * total;
    for (const x of list) {
        roll -= weightOf(x);
        if (roll < 0) return x;
    }
    return list.at(-1);
};

const zoneOf = (user) => (user.zone ? Zone.findOne({ name: user.zone }, { name: 1, habitat: 1, trainers: 1 }).lean() : null);

/** Ajustes de explorar (Ajustes > explore): probabilidad de evento y hallazgos máximos al día. */
export const exploreSettings = () => ({ chance: 0.25, dailyFinds: 15, ...(getSettings().explore || {}) });

/** Hallazgos que lleva hoy (se reinician cada día). */
const findsToday = (user) => (user.explore?.date === today() ? user.explore.finds || 0 : 0);
const countFind = (user) => {
    user.explore = { date: today(), finds: findsToday(user) + 1 };
    user.markModified?.('explore');
};

/** Da `quantity` de `item` (lo que no cabe se pierde). Devuelve el evento. */
const giveItem = (user, [item, min, max], random, type) => {
    const quantity = min + Math.floor(random() * (max - min + 1));
    const room = Math.max(0, MAX_ITEM_STACK - countOf(user, item));
    if (room > 0) addItems(user, item, Math.min(room, quantity));
    return { type, item, name: getItem(item).name, quantity };
};

/**
 * Un paso de exploración. Devuelve { kind: 'battle' } (el cliente empieza el combate salvaje)
 * o { kind: 'event', event }. No guarda el usuario (lo hace quien llama).
 */
export const exploreStep = async (user, team, random = Math.random) => {
    if (!team.some((p) => p.hp > 0)) throw new HttpError(409, 'Tus pokemons están debilitados');
    // Explorar con tu compañero os une un poco más
    const buddy = companionIn(user, team);
    if (buddy) await addBond(buddy._id, 1);
    const { chance, dailyFinds } = exploreSettings();
    if (random() >= chance) return { kind: 'battle' };

    const canFind = findsToday(user) < dailyFinds;
    const hurt = team.some((p) => p.hp < p.maxHp || p.status);
    const trailHere = user.trail?.zone === user.zone && user.trail?.left > 0;
    // Rumor: solo si hay algo de lo que hablar en la zona (y no hay ya demasiados sin confirmar)
    const roomForRumor = user.zone && pendingRumors(user).filter((r) => r.zone === user.zone).length < MAX_ZONE_RUMORS;
    const table = roomForRumor ? await spawnTable(user.zone) : [];
    const canRumor = table.length > 0 && rumorCandidates(user, user.zone, table).length > 0;
    // Página del diario del explorador escondida aquí: sale bastante (es lo que has venido a buscar)
    const page = pageHere(user);
    const options = [
        page && ['explorer-page', 60],
        canFind && ['find-item', 40],
        canFind && ['find-money', 15],
        canFind && ['gift', 10],
        hurt && ['healer', 15],
        !trailHere && ['trail', 20],
        canRumor && ['rumor', 20],
        canFind && buddy && bondOf(buddy) >= COMPANION_FIND_BOND && ['companion-find', 12],
    ].filter(Boolean);
    if (options.length === 0) return { kind: 'battle' };
    const [type] = weighted(options, random);
    const tier = tierFor(user);

    let event;
    if (type === 'find-item') {
        event = giveItem(user, weighted(FINDS[tier], random), random, 'find-item');
        countFind(user);
    } else if (type === 'find-money') {
        const amount = Math.round((user.maxLevel || 10) * 15 * (1 + random()));
        addMoney(user, amount, 'explore');
        event = { type: 'find-money', amount, total: user.money };
        countFind(user);
    } else if (type === 'gift') {
        const person = personFor('gift', await zoneOf(user), random);
        event = { ...giveItem(user, weighted(GIFTS[tier], random), random, 'gift'), giver: person.name, sprite: person.sprite, text: person.text };
        countFind(user);
    } else if (type === 'healer') {
        await Pokemon.updateMany({ _id: { $in: team.map((p) => p._id) } }, { $set: { status: null, sleepTurns: 0, movePp: {} } });
        await Promise.all(team.map((p) => Pokemon.updateOne({ _id: p._id }, { $set: { hp: p.maxHp } })));
        const person = personFor('heal', await zoneOf(user), random);
        event = { type: 'healer', healer: person.name, sprite: person.sprite, text: person.text };
    } else if (type === 'companion-find') {
        event = { ...giveItem(user, weighted(FINDS[tier], random), random, 'companion-find'), pokemon: buddy.name, speciesId: buddy.id, shiny: Boolean(buddy.shiny) };
        countFind(user);
    } else if (type === 'explorer-page') {
        findPage(user, page);
        event = { type: 'explorer-page', page: pageNotice(page), text: 'Entre las piedras asoma algo blanco: una hoja de cuaderno, doblada con cuidado y envuelta en tela encerada. La letra ya la conoces.' };
    } else if (type === 'rumor') {
        const person = personFor('gift', await zoneOf(user), random);
        const rumor = await makeRumor(user, person, random, { table });
        if (!rumor) return { kind: 'battle' };
        event = {
            type: 'rumor', from: person.name, sprite: person.sprite, text: rumor.text,
            species: rumor.species, speciesId: rumor.speciesId, speciesSprite: rumor.sprite, zone: rumor.zone, time: rumor.time,
        };
    } else {
        user.trail = { zone: user.zone, left: TRAIL_ENCOUNTERS };
        user.markModified?.('trail');
        event = { type: 'trail', left: TRAIL_ENCOUNTERS };
    }
    return { kind: 'event', event };
};

/**
 * Al empezar un combate salvaje: si hay un Cebo activo en esta zona, gasta un encuentro y devuelve
 * su tipo (salen muchos más de ese tipo); si no, null. No guarda el usuario.
 */
export const useLure = (user) => {
    if (user.lure?.zone !== user.zone || !(user.lure?.left > 0)) return null;
    const { type } = user.lure;
    const left = user.lure.left - 1;
    user.lure = left > 0 ? { ...user.lure, left } : null;
    user.markModified?.('lure');
    return type;
};

/**
 * Al empezar un combate salvaje: si hay un rastro activo en esta zona, gasta un encuentro
 * y devuelve true (ese salvaje sale con más rareza). No guarda el usuario.
 */
export const useTrail = (user) => {
    if (user.trail?.zone !== user.zone || !(user.trail?.left > 0)) return false;
    const left = user.trail.left - 1;
    user.trail = left > 0 ? { zone: user.zone, left } : null;
    user.markModified?.('trail');
    return true;
};

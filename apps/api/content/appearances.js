/**
 * Aspectos de entrenador (ver docs/ESTETICA.md y src/style.js).
 * La clave es el nombre del sprite de Pokémon Showdown; la imagen se sirve desde el juego en
 * /trainers/<clave>.png (la descarga `npm run fetch-trainers` en apps/api).
 *
 * rarity:
 *   starter  gratis, se pueden elegir desde el principio
 *   common / rare / epic  se compran en la tienda de estilo (precio por rareza, ver STYLE_PRICES en style.js)
 *   reward   no se venden: premios (medallas, Liga, Torre, Pokédex, Equipo Ocaso)
 *   npc      solo para personajes del juego (rivales, entrenadores de las zonas)
 */
const starter = (key, name) => [key, { name, rarity: 'starter' }];
const shop = (rarity) => (key, name) => [key, { name, rarity }];
const reward = (key, name, unlock) => [key, { name, rarity: 'reward', unlock }];
const npc = (key, name) => [key, { name, rarity: 'npc' }];
const common = shop('common');
const rare = shop('rare');
const epic = shop('epic');

export const APPEARANCES = Object.fromEntries([
    // Protagonistas
    starter('red', 'Rojo'), starter('green', 'Hoja'), starter('ethan', 'Eco'), starter('lyra', 'Lira'),
    starter('brendan', 'Bruno'), starter('may', 'Aura'), starter('lucas', 'Lucas'), starter('dawn', 'Maya'),
    starter('hilbert', 'Lysson'), starter('hilda', 'Liza'), starter('nate', 'Nate'), starter('rosa', 'Rosa'),
    // Comunes
    common('youngster', 'Joven'), common('lass', 'Chica'), common('bugcatcher', 'Cazabichos'), common('picnicker', 'Dominguera'),
    common('camper', 'Campista'), common('fisherman', 'Pescador'), common('swimmer', 'Nadador'), common('swimmerf', 'Nadadora'),
    common('hiker', 'Montañero'), common('backpackerf', 'Mochilera'), common('schoolkid', 'Colegial'), common('schoolkidf', 'Colegiala'),
    common('pokefan', 'Pokéfan'), common('pokefanf', 'Pokéfan'), common('cyclist', 'Ciclista'), common('cyclistf', 'Ciclista'),
    common('sailor', 'Marinero'), common('cowgirl', 'Vaquera'),
    // Raros
    rare('acetrainer', 'Entrenador Guay'), rare('acetrainerf', 'Entrenadora Guay'), rare('blackbelt', 'Karateka'), rare('battlegirl', 'Luchadora'),
    rare('scientist', 'Científico'), rare('scientistf', 'Científica'), rare('pokemonranger', 'Pokémon Ranger'), rare('pokemonrangerf', 'Pokémon Ranger'),
    rare('pokemonbreeder', 'Criapokémon'), rare('pokemonbreederf', 'Criapokémon'), rare('gentleman', 'Caballero'), rare('lady', 'Dama'),
    rare('beauty', 'Modelo'), rare('artist', 'Artista'), rare('guitarist', 'Guitarrista'), rare('punkguy', 'Punki'),
    rare('punkgirl', 'Punki'), rare('idol', 'Ídolo'),
    // Épicos
    epic('veteran', 'Veterano'), epic('veteranf', 'Veterana'), epic('ninjaboy', 'Ninja'), epic('kimonogirl', 'Chica Kimono'),
    epic('richboy', 'Niño Bien'), epic('madame', 'Señora'),
    // Premios: el líder de cada gimnasio al ganar su medalla (se elige en el panel, `gym.sprite`), y otros
    reward('cheren', 'Trigo', { type: 'gym' }), reward('viola', 'Hiedra', { type: 'gym' }), reward('nessa', 'Marea', { type: 'gym' }),
    reward('volkner', 'Voltio', { type: 'gym' }), reward('roark', 'Cuarzo', { type: 'gym' }), reward('candice', 'Coral', { type: 'gym' }),
    reward('chuck', 'Tesón', { type: 'gym' }), reward('clair', 'Cima', { type: 'gym' }),
    // Brumaria y Coralia
    reward('falkner', 'Céfiro', { type: 'gym' }), reward('bugsy', 'Seda', { type: 'gym' }), reward('whitney', 'Alegra', { type: 'gym' }),
    reward('morty', 'Velo', { type: 'gym' }), reward('maylene', 'Brío', { type: 'gym' }), reward('byron', 'Yunque', { type: 'gym' }),
    reward('pryce', 'Escarcha', { type: 'gym' }), reward('drayden', 'Escama', { type: 'gym' }),
    reward('roxanne', 'Basalto', { type: 'gym' }), reward('brawly', 'Tabla', { type: 'gym' }), reward('wattson', 'Chispa', { type: 'gym' }),
    reward('flannery', 'Lava', { type: 'gym' }), reward('norman', 'Avena', { type: 'gym' }), reward('winona', 'Pluma', { type: 'gym' }),
    reward('liza', 'Espejo', { type: 'gym' }), reward('juan', 'Perla', { type: 'gym' }),
    reward('cynthia', 'Campeona Aurora', { type: 'champion', region: 'auria', text: 'Gana la Liga de Auria' }),
    reward('lance', 'Campeón Albor', { type: 'champion', region: 'brumaria', text: 'Gana la Liga de Brumaria' }),
    reward('steven', 'Campeona Nácar', { type: 'champion', region: 'coralia', text: 'Gana la Liga de Coralia' }),
    reward('palmer', 'Magnate de la Torre', { type: 'tower', streak: 20, text: 'Racha de 20 en la Torre' }),
    reward('oak', 'Profesor', { type: 'pokedex', count: 151, text: 'Registra 151 especies en la Pokédex' }),
    reward('galacticgrunt', 'Soldado Ocaso', { type: 'villain', text: 'Derrota a Umbra' }),
    reward('galacticgruntf', 'Soldado Ocaso', { type: 'villain', text: 'Derrota a Umbra' }),
    // Personajes del juego
    npc('cyrus', 'Umbra'), npc('silver', 'Álex'), npc('barry', 'Noa'), npc('n', 'Bruma'), npc('bianca', 'Vera'),
    npc('worker', 'Mecánica'), npc('scubadiver', 'Buceadora'), npc('dragontamer', 'Domador de dragones'),
    npc('medium', 'Médium'), npc('psychic', 'Psíquico'), npc('psychicf', 'Psíquica'), npc('birdkeeper', 'Ornitólogo'),
    npc('saturn', 'Grajo'), npc('charon', 'Cobalto'), npc('mars', 'Sílex'), npc('jupiter', 'Marga'),
    npc('proton', 'Cierzo'), npc('ariana', 'Nébula'), npc('archer', 'Abismo'), npc('courtney', 'Resaca'),
    // Alto Mando de las tres Ligas
    npc('janine', 'Ortiga'), npc('blaine', 'Ascua'), npc('erika', 'Savia'), npc('brock', 'Roca'),
    npc('will', 'Visión'), npc('koga', 'Cicuta'), npc('bruno', 'Puño'), npc('karen', 'Noctis'),
    npc('sidney', 'Umbría'), npc('shauntal', 'Espectra'), npc('glacia', 'Glaciar'), npc('zinnia', 'Escamar'),
    // Gente que te encuentras al explorar (ver PEOPLE en src/explore.js)
    npc('nurse', 'Enfermera'), npc('doctor', 'Médico'), npc('nurseryaide', 'Cuidadora'), npc('aromalady', 'Aromaterapeuta'),
    npc('parasollady', 'Dama del parasol'), npc('ruinmaniac', 'Buscarruinas'), npc('tuberf', 'Niña del flotador'),
    npc('preschoolerf', 'Niña'), npc('pokekid', 'Niño'), npc('baker', 'Pastelera'), npc('rancher', 'Ganadero'),
    npc('maid', 'Doncella'), npc('waitress', 'Camarera'), npc('gardener', 'Jardinero'), npc('backpacker', 'Mochilero'),
    npc('sage', 'Sabio'), npc('policeman', 'Policía'),
]);

/**
 * Títulos (se ven junto al nombre). price: lo que cuestan (0 = gratis para todos); unlock: logro.
 */
export const TITLES = {
    novato: { name: 'Novato', price: 0 },
    aventurero: { name: 'Aventurero', price: 3000 },
    explorador: { name: 'Explorador', price: 3000 },
    coleccionista: { name: 'Coleccionista', price: 15000 },
    estratega: { name: 'Estratega', price: 15000 },
    criador: { name: 'Criador', price: 15000 },
    leyenda: { name: 'Leyenda viva', price: 150000 },
    medallas: { name: 'Maestro de medallas', unlock: { type: 'badges', count: 8, text: 'Consigue 8 medallas' } },
    campeon: { name: 'Campeón de la Liga', unlock: { type: 'champion', text: 'Gana la Liga' } },
    torre: { name: 'As de la Torre', unlock: { type: 'tower', streak: 20, text: 'Racha de 20 en la Torre' } },
    investigador: { name: 'Investigador', unlock: { type: 'pokedex', count: 151, text: 'Registra 151 especies' } },
    heroe: { name: 'Azote del Ocaso', unlock: { type: 'villain', text: 'Derrota a Umbra' } },
    // Mientras defiende un gimnasio: «Guardián del Gimnasio X» (el nombre sale del gimnasio, ver guardianTitle en style.js)
    guardian: { name: 'Guardián', unlock: { type: 'guardian', text: 'Defiende un gimnasio o la Liga (lo pierdes si te echan)' } },
};

/** Sprite de cada título de entrenador de las zonas (content/gen1.js). Los que no estén: por defecto. */
export const TRAINER_TITLE_SPRITES = {
    'Joven': 'youngster', 'Granjera': 'cowgirl', 'Cazabichos': 'bugcatcher', 'Exploradora': 'backpackerf',
    'Pescador': 'fisherman', 'Nadadora': 'swimmerf', 'Científico': 'scientist', 'Mecánica': 'worker',
    'Montañero': 'hiker', 'Excursionista': 'backpackerf', 'Marinero': 'sailor', 'Buceadora': 'scubadiver',
    'Karateka': 'blackbelt', 'Domadora': 'cowgirl', 'Montañera': 'hiker', 'Domador de dragones': 'dragontamer',
    'Médium': 'medium', 'Psíquico': 'psychic',
    // Entrenadores genéricos y de la Torre (battle/service.js)
    'Chica': 'lass', 'Campista': 'camper', 'Dominguera': 'picnicker', 'Ornitóloga': 'birdkeeper',
    'As': 'acetrainer', 'Experta': 'acetrainerf', 'Veterano': 'veteran', 'Campeón': 'acetrainer',
    'Estratega': 'scientist', 'Psíquica': 'psychicf',
};
export const DEFAULT_TRAINER_SPRITE = 'acetrainer';

/** Líderes de los gimnasios por defecto (por su nombre en content/gen1.js) y personajes de la historia. */
export const LEADER_SPRITES = {
    'Trigo': 'cheren', 'Hiedra': 'viola', 'Marea': 'nessa', 'Voltio': 'volkner', 'Cuarzo': 'roark',
    'Coral': 'candice', 'Tesón': 'chuck', 'Cima': 'clair', 'Campeona Aurora': 'cynthia',
    'Céfiro': 'falkner', 'Seda': 'bugsy', 'Alegra': 'whitney', 'Velo': 'morty', 'Brío': 'maylene',
    'Yunque': 'byron', 'Escarcha': 'pryce', 'Escama': 'drayden', 'Campeón Albor': 'lance',
    'Basalto': 'roxanne', 'Tabla': 'brawly', 'Chispa': 'wattson', 'Lava': 'flannery', 'Avena': 'norman',
    'Pluma': 'winona', 'Espejo': 'liza', 'Perla': 'juan', 'Campeona Nácar': 'steven',
    // Alto Mando (por su nombre completo en la Liga)
    'Alto Mando Ortiga': 'janine', 'Alto Mando Ascua': 'blaine', 'Alto Mando Savia': 'erika', 'Alto Mando Roca': 'brock',
    'Alto Mando Visión': 'will', 'Alto Mando Cicuta': 'koga', 'Alto Mando Puño': 'bruno', 'Alto Mando Noctis': 'karen',
    'Alto Mando Umbría': 'sidney', 'Alto Mando Espectra': 'shauntal', 'Alto Mando Glaciar': 'glacia', 'Alto Mando Escamar': 'zinnia',
};
export const RIVAL_SPRITES = { 'Álex': 'silver', 'Noa': 'barry', 'Bruma': 'n', 'Vera': 'bianca' };
export const VILLAIN_SPRITES = { boss: 'cyrus', grunts: ['galacticgrunt', 'galacticgruntf'] };

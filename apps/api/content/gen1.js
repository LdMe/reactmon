/**
 * Contenido por defecto de la 1ª generación: zonas, gimnasios y Liga.
 * Lo aplica `npm run seed` sin pisar nada: solo rellena lo que esté vacío y crea los gimnasios
 * de las zonas que no tengan uno (ver scripts/seed.js).
 *
 * Progresión: se empieza con nivel máximo 10 y cada gimnasio lo sube 5 (el último, 15), así que
 * los 8 gimnasios van de 10 a 45 y la Liga pide 60. Ganar la Liga sube el nivel máximo a 70 y abre
 * las zonas que piden ser campeón: el Santuario Arcano (post-juego, con los legendarios) y, más
 * adelante, las de la generación siguiente.
 *
 * Los entrenadores normales no llevan nombre: sale uno al azar de la lista de su título (ver
 * content/trainerLines.js).
 *
 * Las zonas salen de dos formas: por hábitat de PokeAPI (spawn: null) o por una lista de especies
 * elegida por tipos (spawn: [...]). Solo especies de la 1ª generación (1-151).
 */

const t = (name, pokemons) => ({ name, pokemons });
const p = (name, level) => ({ name, level });

export const GEN1_ZONES = [
    {
        name: 'Llanuras Doradas', order: 1, requiredBadges: 0,
        description: 'Campos de trigo donde empieza todo. Pokemon tranquilos para tus primeros combates.',
        spawn: null,
        trainers: [
            { title: 'Joven', name: '', species: ['pidgey', 'rattata', 'spearow', 'nidoran-m'] },
            { title: 'Granjera', name: '', species: ['nidoran-f', 'doduo', 'meowth', 'jigglypuff'] },
        ],
        gym: {
            name: 'Gimnasio Pradera', leader: 'Trigo', types: ['normal'], maxLevel: 10,
            dialogue: {
                before: 'En las llanuras no hay trucos: solo fuerza y constancia. ¡Enséñame las tuyas!',
                after: 'Tienes buen pulso. El camino al bosque ya está abierto para ti.',
            },
            trainers: [
                t('Joven', [p('rattata', 8), p('pidgey', 8)]),
                t('Líder Trigo', [p('pidgey', 9), p('meowth', 10), p('eevee', 11)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'exp-share', quantity: 1 }, { item: 'tm-return', quantity: 1 }, { item: 'oran-berry', quantity: 3 }] },
        },
    },
    {
        name: 'Bosque Susurrante', order: 2, requiredBadges: 1,
        description: 'Un bosque tan espeso que la luz apenas llega al suelo. Está lleno de bichos.',
        spawn: null,
        trainers: [
            { title: 'Cazabichos', name: '', species: ['caterpie', 'metapod', 'weedle', 'kakuna', 'paras'] },
            { title: 'Exploradora', name: '', species: ['oddish', 'bellsprout', 'venonat', 'pikachu'] },
        ],
        gym: {
            name: 'Gimnasio Enramada', leader: 'Hiedra', types: ['bug'], maxLevel: 15,
            dialogue: {
                before: 'Los bichos parecen frágiles, pero el bosque entero trabaja con ellos. ¿Lo notas?',
                after: 'Has sabido leer el bosque. Llévate esto: te ayudará a recordar lo olvidado.',
            },
            trainers: [
                t('Cazabichos', [p('caterpie', 13), p('weedle', 13), p('metapod', 14)]),
                t('Líder Hiedra', [p('butterfree', 14), p('beedrill', 14), p('venonat', 15), p('scyther', 16)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'heart-scale', quantity: 2 }, { item: 'tm-bullet-seed', quantity: 1 }, { item: 'silver-powder', quantity: 1 }] },
        },
    },
    {
        name: 'Costa Espumosa', order: 3, requiredBadges: 2,
        description: 'Playas de arena blanca y rocas donde rompen las olas. Pescadores y nadadores por todas partes.',
        spawn: null,
        trainers: [
            { title: 'Pescador', name: '', species: ['magikarp', 'poliwag', 'krabby', 'goldeen'] },
            { title: 'Nadadora', name: '', species: ['horsea', 'staryu', 'psyduck', 'tentacool'] },
        ],
        gym: {
            name: 'Gimnasio Marejada', leader: 'Marea', types: ['water'], maxLevel: 20,
            dialogue: {
                before: 'La marea sube y baja, pero nunca se rinde. ¡A ver si tú aguantas las olas!',
                after: 'Me has arrastrado como la resaca. Toma, con esto podrás surcar cualquier mar.',
            },
            trainers: [
                t('Pescador', [p('magikarp', 17), p('poliwag', 18), p('krabby', 18)]),
                t('Nadadora', [p('horsea', 18), p('goldeen', 19)]),
                t('Líder Marea', [p('staryu', 19), p('poliwhirl', 20), p('kingler', 20), p('starmie', 22)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'hm-surf', quantity: 1 }, { item: 'tm-water-pulse', quantity: 1 }, { item: 'mystic-water', quantity: 1 }] },
        },
    },
    {
        name: 'Metrópolis Luminosa', order: 4, requiredBadges: 3,
        description: 'La gran ciudad: fábricas, cables y luces que nunca se apagan. Los pokemon eléctricos y venenosos se han adaptado a ella.',
        spawn: ['pikachu', 'voltorb', 'magnemite', 'grimer', 'koffing', 'ekans', 'meowth', 'rattata', 'pidgey', 'electabuzz', 'porygon', 'ditto'],
        trainers: [
            { title: 'Científico', name: '', species: ['voltorb', 'magnemite', 'koffing', 'porygon'] },
            { title: 'Mecánica', name: '', species: ['pikachu', 'magnemite', 'grimer', 'electabuzz'] },
        ],
        gym: {
            name: 'Gimnasio Voltaje', leader: 'Voltio', types: ['electric'], maxLevel: 25,
            dialogue: {
                before: '¡Esta ciudad funciona gracias a mis pokemon! Prepárate para un buen calambrazo.',
                after: '¡Me has dejado sin batería! Esta MT es lo más brillante que tengo.',
            },
            trainers: [
                t('Científico', [p('voltorb', 23), p('magnemite', 24)]),
                t('Mecánica', [p('pikachu', 24), p('magneton', 25)]),
                t('Líder Voltio', [p('electrode', 24), p('magneton', 26), p('raichu', 26), p('electabuzz', 27)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-thunderbolt', quantity: 1 }, { item: 'thunder-stone', quantity: 1 }, { item: 'magnet', quantity: 1 }] },
        },
    },
    {
        name: 'Gruta Cristalina', order: 5, requiredBadges: 4,
        description: 'Cuevas llenas de cristales que brillan en la oscuridad. Dicen que en el fondo hay fósiles muy antiguos.',
        spawn: null,
        trainers: [
            { title: 'Montañero', name: '', species: ['geodude', 'onix', 'zubat', 'machop'] },
            { title: 'Excursionista', name: '', species: ['sandshrew', 'diglett', 'geodude', 'paras'] },
        ],
        gym: {
            name: 'Gimnasio Geoda', leader: 'Cuarzo', types: ['rock', 'ground'], maxLevel: 30,
            dialogue: {
                before: 'Las rocas guardan millones de años de paciencia. Mis pokemon, también.',
                after: 'Has partido la roca. Te confío algo que encontré en lo más hondo de la gruta.',
            },
            trainers: [
                t('Montañero', [p('geodude', 28), p('onix', 28), p('graveler', 29)]),
                t('Excursionista', [p('sandshrew', 28), p('diglett', 29), p('marowak', 29)]),
                t('Líder Cuarzo', [p('sandslash', 30), p('omastar', 31), p('kabutops', 32), p('rhydon', 33)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-dig', quantity: 1 }, { item: 'hard-stone', quantity: 1 }], pokemon: { species: 'aerodactyl', level: 30 } },
        },
    },
    {
        name: 'Bahía Coralina', order: 6, requiredBadges: 5,
        description: 'Aguas profundas y heladas mar adentro. Los arrecifes esconden pokemon que no se ven desde la orilla.',
        spawn: null,
        trainers: [
            { title: 'Marinero', name: '', species: ['tentacool', 'shellder', 'seel', 'krabby'] },
            { title: 'Buceadora', name: '', species: ['horsea', 'seel', 'staryu', 'goldeen'] },
        ],
        gym: {
            name: 'Gimnasio Glaciar', leader: 'Coral', types: ['ice'], maxLevel: 35,
            dialogue: {
                before: 'En el fondo de la bahía el agua está tan fría que corta. ¿Te atreves a bucear conmigo?',
                after: 'Me has hecho sudar en pleno hielo. Toma, el frío ahora será tu aliado.',
            },
            trainers: [
                t('Marinero', [p('tentacool', 33), p('shellder', 33), p('seel', 34)]),
                t('Buceadora', [p('seadra', 34), p('dewgong', 34)]),
                t('Líder Coral', [p('cloyster', 35), p('dewgong', 36), p('jynx', 36), p('lapras', 38)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-ice-beam', quantity: 1 }, { item: 'hm-waterfall', quantity: 1 }, { item: 'never-melt-ice', quantity: 1 }] },
        },
    },
    {
        name: 'Cañón Escarpado', order: 7, requiredBadges: 6,
        description: 'Paredes de roca roja y un calor que derrite. Aquí entrenan los luchadores más duros y los pokemon de fuego.',
        spawn: ['mankey', 'machop', 'growlithe', 'ponyta', 'vulpix', 'cubone', 'sandshrew', 'geodude', 'tauros', 'charmander', 'hitmonlee', 'hitmonchan', 'magmar'],
        trainers: [
            { title: 'Karateka', name: '', species: ['mankey', 'machop', 'machoke', 'primeape'] },
            { title: 'Domadora', name: '', species: ['growlithe', 'ponyta', 'vulpix', 'tauros'] },
        ],
        gym: {
            name: 'Gimnasio Forja', leader: 'Tesón', types: ['fighting'], maxLevel: 40,
            dialogue: {
                before: 'Aquí no se viene a mirar: se viene a sudar. ¡En guardia!',
                after: 'Golpeas con el corazón. Esto te servirá para romper cualquier defensa.',
            },
            trainers: [
                t('Karateka', [p('mankey', 38), p('machoke', 39)]),
                t('Luchadora', [p('primeape', 39), p('hitmonchan', 40)]),
                t('Líder Tesón', [p('primeape', 40), p('hitmonlee', 41), p('hitmonchan', 41), p('machamp', 43)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-brick-break', quantity: 1 }, { item: 'hm-strength', quantity: 1 }, { item: 'black-belt', quantity: 1 }, { item: 'focus-sash', quantity: 1 }], pack: 'plata' },
        },
    },
    {
        name: 'Picos Neblinosos', order: 8, requiredBadges: 7,
        description: 'Cumbres siempre entre nubes. El viento sopla tan fuerte que solo los pokemon más fuertes viven tan alto.',
        spawn: null,
        trainers: [
            { title: 'Montañera', name: '', species: ['fearow', 'dodrio', 'graveler', 'machoke'] },
            { title: 'Domador de dragones', name: '', species: ['dratini', 'dragonair', 'pidgeotto', 'onix'] },
        ],
        gym: {
            name: 'Gimnasio Cumbre', leader: 'Cima', types: ['dragon', 'flying'], maxLevel: 45,
            dialogue: {
                before: 'Desde aquí arriba todo se ve pequeño. Veamos si tú también lo eres.',
                after: 'Hacía años que nadie me bajaba de las nubes. Ahora tú también podrás volar... hasta la Liga.',
            },
            trainers: [
                t('Montañera', [p('fearow', 43), p('dodrio', 44)]),
                t('Domador de dragones', [p('dragonair', 44), p('pidgeot', 44)]),
                t('Líder Cima', [p('pidgeot', 45), p('aerodactyl', 46), p('dragonair', 46), p('gyarados', 47), p('dragonite', 48)]),
            ],
            // El último gimnasio sube el nivel máximo 15 (a 60) para llegar a la Liga
            rewards: { levelBonus: 15, items: [{ item: 'hm-fly', quantity: 1 }, { item: 'tm-psychic', quantity: 1 }, { item: 'dragon-fang', quantity: 1 }, { item: 'leftovers', quantity: 1 }] },
        },
    },
    {
        // Post-juego: solo para campeones. Sin gimnasio; aquí duermen los legendarios.
        name: 'Santuario Arcano', order: 9, requiredBadges: 8, requiredChampion: true,
        description: 'Ruinas antiguas donde el aire vibra. Solo los campeones pueden entrar: dicen que aquí duermen pokemon de leyenda.',
        // Los legendarios no salen al azar: son encuentros de la historia (content/legendaries.js)
        spawn: ['abra', 'kadabra', 'drowzee', 'hypno', 'gastly', 'haunter', 'slowpoke', 'mr-mime', 'jynx', 'exeggcute', 'porygon', 'ditto'],
        trainers: [
            { title: 'Médium', name: '', species: ['haunter', 'gengar', 'hypno', 'mr-mime'] },
            { title: 'Psíquico', name: '', species: ['kadabra', 'alakazam', 'slowbro', 'exeggutor'] },
        ],
    },
];

/** Liga de la 1ª generación: Alto Mando (veneno, fuego, planta, tierra) y campeona. */
export const GEN1_LEAGUE = {
    name: 'Liga Cumbre Dorada', leader: 'Campeona Aurora', types: [], maxLevel: 60,
    dialogue: {
        before: 'Has llegado hasta aquí venciendo a ocho líderes. Ahora, cinco combates seguidos, sin descanso.',
        after: 'Eres el nuevo campeón. Más allá de estas montañas hay tierras que nadie de aquí ha pisado... Te están esperando.',
    },
    trainers: [
        t('Alto Mando Ortiga', [p('arbok', 56), p('tentacruel', 56), p('muk', 57), p('weezing', 57), p('nidoking', 58)]),
        t('Alto Mando Ascua', [p('rapidash', 57), p('ninetales', 57), p('magmar', 58), p('flareon', 58), p('arcanine', 59)]),
        t('Alto Mando Savia', [p('tangela', 57), p('victreebel', 58), p('parasect', 58), p('vileplume', 58), p('exeggutor', 59)]),
        t('Alto Mando Roca', [p('dugtrio', 58), p('marowak', 58), p('golem', 59), p('sandslash', 59), p('rhydon', 60)]),
        t('Campeona Aurora', [p('snorlax', 60), p('gyarados', 60), p('alakazam', 61), p('arcanine', 61), p('exeggutor', 61), p('dragonite', 62)]),
    ],
    // Ser campeón sube el nivel máximo a 70 y abre la siguiente generación (zonas con requiredChampion)
    rewards: { levelBonus: 10, items: [{ item: 'heart-scale', quantity: 5 }, { item: 'tm-earthquake', quantity: 1 }, { item: 'life-orb', quantity: 1 }, { item: 'choice-band', quantity: 1 }] },
};

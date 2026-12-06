/**
 * Coralia (3ª generación): zonas, gimnasios y Liga. Mismo formato y progresión que content/gen1.js
 * (gimnasios de 10 a 45, Liga 60). Solo especies de la 3ª generación (252-386).
 * Los entrenadores normales no llevan nombre: sale uno al azar de la lista de su título.
 */

const t = (name, pokemons) => ({ name, pokemons });
const p = (name, level) => ({ name, level });
const z = (title, species) => ({ title, name: '', species });

export const GEN3_ZONES = [
    {
        name: 'Costa Caracola', order: 1, requiredBadges: 0,
        description: 'Playas de arena blanca llenas de conchas. Aquí empieza el viaje por las islas de Coralia.',
        spawn: ['zigzagoon', 'poochyena', 'wurmple', 'taillow', 'wingull', 'lotad', 'seedot', 'nosepass'],
        trainers: [z('Joven', ['zigzagoon', 'poochyena', 'wurmple']), z('Nadadora', ['wingull', 'lotad', 'azurill'])],
        gym: {
            name: 'Gimnasio Arrecife', leader: 'Basalto', types: ['rock'], maxLevel: 10,
            dialogue: {
                before: 'Las olas llevan siglos golpeando estas rocas y aquí siguen. ¿Podrás tú con ellas?',
                after: 'Has partido la roca. Coge un barco: la Isla Palmera te espera.',
                win: 'La roca sigue en pie. Vuelve cuando seas una ola más fuerte.',
            },
            trainers: [
                t('Montañero', [p('nosepass', 8), p('aron', 8)]),
                t('Líder Basalto', [p('aron', 9), p('nosepass', 10), p('lileep', 11)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'exp-share', quantity: 1 }, { item: 'tm-rock-slide', quantity: 1 }, { item: 'oran-berry', quantity: 3 }] },
        },
    },
    {
        name: 'Isla Palmera', order: 2, requiredBadges: 1,
        description: 'Una isla de palmeras y olas perfectas. Los surfistas y los luchadores comparten playa.',
        spawn: ['makuhita', 'meditite', 'wingull', 'zigzagoon', 'shroomish', 'spinda', 'tropius'],
        trainers: [z('Karateka', ['makuhita', 'meditite', 'shroomish']), z('Nadador', ['wingull', 'carvanha', 'azurill'])],
        gym: {
            name: 'Gimnasio Ola', leader: 'Tabla', types: ['fighting'], maxLevel: 15,
            dialogue: {
                before: '¡Coger una ola es como un combate: equilibrio, fuerza y buen momento! ¡Vamos!',
                after: '¡Menuda ola has cogido! Esta medalla es tuya, colega.',
                win: '¡Te ha revolcado la ola! Vuelve a la tabla y prueba otra vez.',
            },
            trainers: [
                t('Karateka', [p('makuhita', 13), p('meditite', 13)]),
                t('Líder Tabla', [p('makuhita', 14), p('meditite', 14), p('breloom', 15), p('hariyama', 16)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'heart-scale', quantity: 2 }, { item: 'tm-brick-break', quantity: 1 }, { item: 'black-belt', quantity: 1 }] },
        },
    },
    {
        name: 'Ciudad Dinamo', order: 3, requiredBadges: 2,
        description: 'Una ciudad de molinos y paneles que brillan al sol. Aquí se fabrica la energía de todas las islas.',
        spawn: ['electrike', 'plusle', 'minun', 'skitty', 'whismur', 'spinda', 'nosepass'],
        trainers: [z('Científica', ['electrike', 'plusle', 'minun']), z('Mecánico', ['aron', 'nosepass', 'electrike'])],
        gym: {
            name: 'Gimnasio Voltaico', leader: 'Chispa', types: ['electric'], maxLevel: 20,
            dialogue: {
                before: '¡Ji, ji! ¡Esta ciudad funciona gracias a mis pokemon! ¿Notas cómo se te eriza el pelo?',
                after: '¡Me has dejado sin batería! Toma tu medalla, ¡te la has ganado a pulso!',
                win: '¡Bzzzt! ¡Te has llevado un buen calambre! ¡Vuelve cuando quieras!',
            },
            trainers: [
                t('Científico', [p('plusle', 18), p('minun', 18)]),
                t('Líder Chispa', [p('electrike', 19), p('plusle', 20), p('minun', 20), p('manectric', 22)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'magnet', quantity: 1 }, { item: 'thunder-stone', quantity: 1 }, { item: 'super-potion', quantity: 3 }] },
        },
    },
    {
        name: 'Volcán Ceniza', order: 4, requiredBadges: 3,
        description: 'Un volcán que echa humo día y noche. La ceniza cae como nieve gris sobre los caminos.',
        spawn: ['numel', 'torkoal', 'spoink', 'trapinch', 'cacnea', 'grumpig'],
        trainers: [z('Montañera', ['numel', 'trapinch', 'cacnea']), z('Domadora', ['numel', 'torkoal', 'spoink'])],
        gym: {
            name: 'Gimnasio Brasa', leader: 'Lava', types: ['fire'], maxLevel: 25,
            dialogue: {
                before: '¡El volcán y yo tenemos el mismo carácter! ¡Prepárate para quemarte!',
                after: 'Uf... has apagado hasta el volcán. Llévate la medalla, que quema.',
                win: '¡Te has chamuscado! ¡Vuelve cuando aguantes el calor!',
            },
            trainers: [
                t('Domador', [p('numel', 23), p('torkoal', 23)]),
                t('Líder Lava', [p('numel', 24), p('camerupt', 25), p('torkoal', 27)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-flamethrower', quantity: 1 }, { item: 'charcoal', quantity: 1 }, { item: 'fire-stone', quantity: 1 }] },
        },
    },
    {
        name: 'Pueblo Molino', order: 5, requiredBadges: 4,
        description: 'Un pueblo tranquilo de molinos de viento y campos de flores. Huele a pan recién hecho.',
        spawn: ['zigzagoon', 'linoone', 'slakoth', 'skitty', 'whismur', 'spinda', 'swablu', 'zangoose', 'seviper'],
        trainers: [z('Granjero', ['zigzagoon', 'skitty', 'spinda']), z('Campista', ['slakoth', 'whismur', 'swablu'])],
        gym: {
            name: 'Gimnasio Hogar', leader: 'Avena', types: ['normal'], maxLevel: 30,
            dialogue: {
                before: 'En este pueblo no hay prisas, pero en mi gimnasio no se regala nada. Vamos allá.',
                after: 'Has ganado con honradez. Así se hacen las cosas aquí. Toma la medalla.',
                win: 'Sin prisa, pero sin pausa. Vuelve cuando estés más preparado.',
            },
            trainers: [
                t('Granjera', [p('linoone', 28), p('delcatty', 28)]),
                t('Líder Avena', [p('vigoroth', 29), p('linoone', 30), p('spinda', 30), p('slaking', 32)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-return', quantity: 1 }, { item: 'silk-scarf', quantity: 1 }, { item: 'hyper-potion', quantity: 2 }] },
        },
    },
    {
        name: 'Acantilados Plumilla', order: 6, requiredBadges: 5,
        description: 'Acantilados blancos sobre el mar donde anidan miles de pokemon pájaro. El viento no para nunca.',
        spawn: ['swablu', 'taillow', 'swellow', 'wingull', 'pelipper', 'tropius', 'altaria'],
        trainers: [z('Ornitólogo', ['taillow', 'swablu', 'wingull']), z('Montañero', ['aron', 'lairon', 'nosepass'])],
        gym: {
            name: 'Gimnasio Vendaval', leader: 'Pluma', types: ['flying'], maxLevel: 35,
            dialogue: {
                before: 'Desde aquí arriba se ve todo el mar. Si quieres mi medalla, tendrás que volar más alto que yo.',
                after: 'Has volado más alto. Las Islas Gemelas te esperan al otro lado del mar.',
                win: 'Te ha faltado viento. Vuelve a intentarlo cuando cambie.',
            },
            trainers: [
                t('Ornitóloga', [p('swellow', 33), p('pelipper', 33)]),
                t('Líder Pluma', [p('swellow', 34), p('pelipper', 35), p('tropius', 35), p('altaria', 37)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'hm-fly', quantity: 1 }, { item: 'sharp-beak', quantity: 1 }, { item: 'max-elixir', quantity: 1 }] },
        },
    },
    {
        name: 'Islas Gemelas', order: 7, requiredBadges: 6,
        description: 'Dos islas iguales unidas por un puente de piedra. En el centro hay un observatorio que mira a las estrellas.',
        spawn: ['ralts', 'kirlia', 'spoink', 'grumpig', 'lunatone', 'solrock', 'baltoy', 'chimecho', 'meditite'],
        trainers: [z('Psíquica', ['ralts', 'spoink', 'baltoy']), z('Médium', ['shuppet', 'duskull', 'chimecho'])],
        gym: {
            name: 'Gimnasio Reflejo', leader: 'Espejo', types: ['psychic'], maxLevel: 40,
            dialogue: {
                before: 'Lo que hagas, lo veré antes en mi mente. Lo que pienses, también. Empecemos.',
                after: 'No te he visto venir. Eso no me pasaba desde hacía años. La medalla es tuya.',
                win: 'Lo vi venir desde el principio. Entrena tu mente y vuelve.',
            },
            trainers: [
                t('Psíquico', [p('kirlia', 38), p('grumpig', 38)]),
                t('Líder Espejo', [p('lunatone', 39), p('solrock', 40), p('claydol', 41), p('gardevoir', 42)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-psychic', quantity: 1 }, { item: 'twisted-spoon', quantity: 1 }, { item: 'revive', quantity: 2 }] },
        },
    },
    {
        name: 'Ciudad Arrecife', order: 8, requiredBadges: 7,
        description: 'Una ciudad construida sobre un arrecife de coral. Las calles son canales y los barcos, taxis.',
        spawn: ['wailmer', 'corphish', 'clamperl', 'luvdisc', 'relicanth', 'carvanha', 'spheal', 'feebas'],
        trainers: [z('Buceador', ['clamperl', 'luvdisc', 'wailmer']), z('Marinera', ['corphish', 'carvanha', 'spheal'])],
        gym: {
            name: 'Gimnasio Coralino', leader: 'Perla', types: ['water'], maxLevel: 45,
            dialogue: {
                before: 'El agua es bella y paciente, pero también arrastra montañas. Mis pokemon son así.',
                after: 'Precioso combate. Te has ganado la última medalla: la Liga te espera.',
                win: 'Te ha arrastrado la marea. Vuelve cuando sepas nadar a contracorriente.',
            },
            trainers: [
                t('Buceadora', [p('sealeo', 43), p('sharpedo', 43)]),
                t('Líder Perla', [p('whiscash', 44), p('sealeo', 45), p('crawdaunt', 45), p('milotic', 47)]),
            ],
            // El último gimnasio sube el nivel máximo 15 (a 60) para llegar a la Liga
            rewards: { levelBonus: 15, items: [{ item: 'hm-waterfall', quantity: 1 }, { item: 'mystic-water', quantity: 1 }, { item: 'prism-scale', quantity: 1 }, { item: 'leftovers', quantity: 1 }] },
        },
    },
    {
        // Post-juego: solo para campeones. Sin gimnasio; aquí empiezan las leyendas de Coralia.
        name: 'Cielo Antiguo', order: 9, requiredBadges: 8, requiredChampion: true,
        description: 'Una torre de piedra que sube hasta las nubes. Desde la cima se ve todo Coralia... y algo que vuela más alto aún.',
        spawn: ['bagon', 'beldum', 'absol', 'shuppet', 'duskull', 'altaria', 'snorunt', 'sableye', 'mawile'],
        trainers: [z('Domadora de dragones', ['bagon', 'shelgon', 'altaria']), z('Médium', ['shuppet', 'duskull', 'sableye'])],
    },
];

/** Liga de Coralia: Alto Mando (siniestro, fantasma, hielo, dragón) y campeona. */
export const GEN3_LEAGUE = {
    name: 'Liga Corona Marina', leader: 'Campeona Nácar', types: [], maxLevel: 60,
    dialogue: {
        before: 'Bienvenido a la corona del mar. Cinco combates te separan del título de campeón.',
        after: 'El mar tiene un nuevo campeón. Más allá del horizonte hay otras tierras que conquistar.',
        win: 'El mar no perdona. Vuelve cuando hayas navegado más.',
    },
    trainers: [
        t('Alto Mando Umbría', [p('mightyena', 56), p('shiftry', 56), p('cacturne', 57), p('crawdaunt', 57), p('absol', 58)]),
        t('Alto Mando Espectra', [p('sableye', 57), p('banette', 57), p('dusclops', 58), p('banette', 58), p('dusclops', 59)]),
        t('Alto Mando Glaciar', [p('glalie', 57), p('sealeo', 57), p('glalie', 58), p('walrein', 59)]),
        t('Alto Mando Escamar', [p('altaria', 58), p('flygon', 58), p('shelgon', 58), p('altaria', 59), p('salamence', 60)]),
        t('Campeona Nácar', [p('aggron', 60), p('cradily', 60), p('armaldo', 61), p('claydol', 61), p('milotic', 61), p('metagross', 62)]),
    ],
    rewards: { levelBonus: 10, items: [{ item: 'heart-scale', quantity: 5 }, { item: 'tm-earthquake', quantity: 1 }, { item: 'life-orb', quantity: 1 }, { item: 'choice-scarf', quantity: 1 }] },
};

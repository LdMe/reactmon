/**
 * Brumaria (2ª generación): zonas, gimnasios y Liga. Mismo formato y progresión que content/gen1.js
 * (gimnasios de 10 a 45, Liga 60). Solo especies de la 2ª generación (152-251).
 * Los entrenadores normales no llevan nombre: sale uno al azar de la lista de su título.
 */

const t = (name, pokemons) => ({ name, pokemons });
const p = (name, level) => ({ name, level });
const z = (title, species) => ({ title, name: '', species });

export const GEN2_ZONES = [
    {
        name: 'Senda de los Cerezos', order: 1, requiredBadges: 0,
        description: 'Un camino entre cerezos en flor. Los pétalos caen sin parar y los pokemon juegan entre ellos.',
        // Mareep: un eléctrico para el gimnasio volador (con Chikorita, sin él, es muy difícil)
        spawn: ['sentret', 'hoothoot', 'ledyba', 'spinarak', 'hoppip', 'sunkern', 'mareep'],
        trainers: [z('Joven', ['sentret', 'hoothoot', 'ledyba']), z('Ornitóloga', ['hoothoot', 'natu', 'hoppip'])],
        gym: {
            name: 'Gimnasio Brisa', leader: 'Céfiro', types: ['flying'], maxLevel: 10,
            dialogue: {
                before: 'El viento de la senda empuja a los que dudan. ¿Te atreves a volar contra él?',
                after: 'Has cortado el viento como una flecha. Sigue el camino de los arrozales.',
                win: 'El viento sopla a mi favor hoy. Vuelve cuando sepas leerlo.',
            },
            trainers: [
                t('Ornitólogo', [p('hoothoot', 8), p('natu', 8)]),
                t('Líder Céfiro', [p('natu', 9), p('hoothoot', 10), p('noctowl', 11)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'exp-share', quantity: 1 }, { item: 'tm-aerial-ace', quantity: 1 }, { item: 'oran-berry', quantity: 3 }] },
        },
    },
    {
        name: 'Arrozales de Niebla', order: 2, requiredBadges: 1,
        description: 'Terrazas de arroz cubiertas de niebla por la mañana. Entre el agua y las hojas viven muchos bichos.',
        spawn: ['wooper', 'marill', 'yanma', 'spinarak', 'ledyba', 'pineco', 'hoppip', 'sunkern'],
        trainers: [z('Cazabichos', ['ledyba', 'spinarak', 'pineco', 'yanma']), z('Granjera', ['wooper', 'marill', 'sunkern', 'mareep'])],
        gym: {
            name: 'Gimnasio Capullo', leader: 'Seda', types: ['bug'], maxLevel: 15,
            dialogue: {
                before: 'Un capullo parece quieto, pero dentro todo cambia. Mis bichos te van a enseñar lo que es crecer.',
                after: 'Has roto mi capullo. Toma: con esto tus pokemon recordarán lo que olvidaron.',
                win: 'Todavía no has salido del capullo. Paciencia.',
            },
            trainers: [
                t('Cazabichos', [p('ledyba', 13), p('spinarak', 13), p('pineco', 14)]),
                t('Líder Seda', [p('ledian', 14), p('ariados', 14), p('yanma', 15), p('scizor', 16)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'heart-scale', quantity: 2 }, { item: 'tm-bullet-seed', quantity: 1 }, { item: 'silver-powder', quantity: 1 }] },
        },
    },
    {
        name: 'Villa Farolillos', order: 3, requiredBadges: 2,
        description: 'Un pueblo en fiestas todo el año. De noche, miles de farolillos de papel iluminan las calles.',
        spawn: ['aipom', 'snubbull', 'dunsparce', 'mareep', 'stantler', 'smeargle', 'teddiursa'],
        trainers: [z('Chica', ['snubbull', 'aipom', 'mareep']), z('Campista', ['teddiursa', 'dunsparce', 'stantler'])],
        gym: {
            name: 'Gimnasio Farol', leader: 'Alegra', types: ['normal'], maxLevel: 20,
            dialogue: {
                before: '¡Bienvenido a la fiesta! Aquí se combate con una sonrisa... y se pierde con otra.',
                after: '¡Jo! ¡Me has ganado en mi propia fiesta! Bueno, ¡toma tu medalla y a bailar!',
                win: '¡Ja, ja! ¡Otro que se lleva un buen recuerdo de la fiesta!',
            },
            trainers: [
                t('Chica', [p('snubbull', 18), p('aipom', 18)]),
                t('Líder Alegra', [p('furret', 19), p('granbull', 20), p('stantler', 20), p('miltank', 22)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-body-slam', quantity: 1 }, { item: 'soothe-bell', quantity: 1 }, { item: 'silk-scarf', quantity: 1 }] },
        },
    },
    {
        name: 'Bosque de Bambú', order: 4, requiredBadges: 3,
        description: 'Cañas tan altas que tapan el cielo. Dicen que de noche se oyen risas que no son de nadie.',
        spawn: ['misdreavus', 'murkrow', 'hoothoot', 'spinarak', 'natu', 'houndour', 'gligar'],
        trainers: [z('Médium', ['misdreavus', 'murkrow', 'natu']), z('Psíquica', ['natu', 'girafarig', 'wobbuffet'])],
        gym: {
            name: 'Gimnasio Penumbra', leader: 'Velo', types: ['ghost', 'dark'], maxLevel: 25,
            dialogue: {
                before: 'Entre el bambú y la niebla, lo que no se ve es lo que más asusta. ¿Tienes miedo?',
                after: 'Has visto a través de las sombras. Pocos lo consiguen. La medalla es tuya.',
                win: 'Las sombras te han tragado. Vuelve cuando no tiemblen tus piernas.',
            },
            trainers: [
                t('Médium', [p('misdreavus', 23), p('murkrow', 23)]),
                t('Líder Velo', [p('misdreavus', 24), p('murkrow', 25), p('houndour', 25), p('misdreavus', 27)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-shadow-ball', quantity: 1 }, { item: 'spell-tag', quantity: 1 }, { item: 'revive', quantity: 2 }] },
        },
    },
    {
        name: 'Cascadas Rugientes', order: 5, requiredBadges: 4,
        description: 'Saltos de agua que retumban en todo el valle. Los luchadores entrenan bajo ellos al amanecer.',
        spawn: ['heracross', 'tyrogue', 'quagsire', 'marill', 'phanpy', 'teddiursa', 'gligar'],
        trainers: [z('Karateka', ['tyrogue', 'heracross', 'teddiursa']), z('Montañero', ['phanpy', 'gligar', 'quagsire'])],
        gym: {
            name: 'Gimnasio Torrente', leader: 'Brío', types: ['fighting'], maxLevel: 30,
            dialogue: {
                before: '¡Cada mañana aguanto la cascada en la espalda! ¡A ver si tú aguantas mis golpes!',
                after: '¡Uf! ¡Ni la cascada pega tan fuerte! Te has ganado la medalla, ¡y mi respeto!',
                win: '¡Ja! ¡Vuelve a entrenar bajo la cascada y luego hablamos!',
            },
            trainers: [
                t('Karateka', [p('tyrogue', 28), p('heracross', 28)]),
                t('Líder Brío', [p('ursaring', 29), p('hitmontop', 30), p('heracross', 31)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-brick-break', quantity: 1 }, { item: 'black-belt', quantity: 1 }, { item: 'hyper-potion', quantity: 2 }] },
        },
    },
    {
        name: 'Puerto Faro', order: 6, requiredBadges: 5,
        description: 'Un puerto de pescadores con un faro de hierro que guía a los barcos entre la niebla.',
        spawn: ['chinchou', 'qwilfish', 'corsola', 'remoraid', 'mantine', 'skarmory', 'wooper'],
        trainers: [z('Marinero', ['chinchou', 'qwilfish', 'remoraid']), z('Mecánica', ['elekid', 'pineco', 'skarmory'])],
        gym: {
            name: 'Gimnasio Faro', leader: 'Yunque', types: ['steel'], maxLevel: 35,
            dialogue: {
                before: 'El faro aguanta todas las tormentas porque es de acero. Igual que mis pokemon.',
                after: 'Has doblado el acero. Que la luz del faro te guíe hasta el lago.',
                win: 'El acero no se dobla con buenas intenciones. Entrena más.',
            },
            trainers: [
                t('Mecánica', [p('forretress', 33), p('skarmory', 33)]),
                t('Líder Yunque', [p('forretress', 34), p('skarmory', 35), p('scizor', 35), p('steelix', 37)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-iron-tail', quantity: 1 }, { item: 'metal-coat', quantity: 1 }, { item: 'hm-surf', quantity: 1 }] },
        },
    },
    {
        name: 'Lago Escarcha', order: 7, requiredBadges: 6,
        description: 'Un lago de montaña helado casi todo el año. Bajo el hielo, el agua es tan clara que se ve el fondo.',
        spawn: ['swinub', 'sneasel', 'delibird', 'smoochum', 'piloswine', 'marill', 'quagsire'],
        trainers: [z('Nadadora', ['marill', 'quagsire', 'chinchou']), z('Montañera', ['swinub', 'sneasel', 'delibird'])],
        gym: {
            name: 'Gimnasio Témpano', leader: 'Escarcha', types: ['ice'], maxLevel: 40,
            dialogue: {
                before: 'El frío enseña a no malgastar ni un movimiento. Veamos si tú lo has aprendido.',
                after: 'Has derretido mi hielo. Solo te queda la cumbre... y el dragón que duerme en ella.',
                win: 'Te has quedado helado. Abrígate y vuelve a intentarlo.',
            },
            trainers: [
                t('Montañera', [p('swinub', 38), p('sneasel', 38)]),
                t('Líder Escarcha', [p('delibird', 39), p('sneasel', 40), p('smoochum', 40), p('piloswine', 42)]),
            ],
            rewards: { levelBonus: 5, items: [{ item: 'tm-ice-beam', quantity: 1 }, { item: 'never-melt-ice', quantity: 1 }, { item: 'max-elixir', quantity: 1 }] },
        },
    },
    {
        name: 'Cumbre del Dragón Dormido', order: 8, requiredBadges: 7,
        description: 'La montaña más alta de Brumaria. Dicen que su forma es la de un dragón dormido.',
        spawn: ['larvitar', 'phanpy', 'donphan', 'gligar', 'skarmory', 'teddiursa', 'ursaring', 'stantler'],
        trainers: [z('Domador de dragones', ['larvitar', 'pupitar', 'gligar']), z('Veterana', ['ursaring', 'donphan', 'skarmory'])],
        gym: {
            name: 'Gimnasio Escamas', leader: 'Escama', types: ['dragon', 'rock'], maxLevel: 45,
            dialogue: {
                before: 'Mi familia lleva siglos cuidando de la cumbre. Si no eres digno, no pasarás de aquí.',
                after: 'El dragón de la montaña te habría dado la razón. Ve a la Liga: te espera.',
                win: 'No eres digno todavía. La cumbre no se conquista a la primera.',
            },
            trainers: [
                t('Domador de dragones', [p('pupitar', 43), p('gligar', 43)]),
                t('Líder Escama', [p('pupitar', 44), p('donphan', 44), p('ampharos', 45), p('kingdra', 47)]),
            ],
            // El último gimnasio sube el nivel máximo 15 (a 60) para llegar a la Liga
            rewards: { levelBonus: 15, items: [{ item: 'hm-fly', quantity: 1 }, { item: 'dragon-scale', quantity: 1 }, { item: 'dragon-fang', quantity: 1 }, { item: 'leftovers', quantity: 1 }] },
        },
    },
    {
        // Post-juego: solo para campeones. Sin gimnasio; aquí empiezan las leyendas de Brumaria.
        name: 'Templo de las Campanas', order: 9, requiredBadges: 8, requiredChampion: true,
        description: 'Un templo antiquísimo en lo alto de la niebla. Sus campanas suenan solas cuando algo enorme vuela cerca.',
        spawn: ['misdreavus', 'natu', 'xatu', 'girafarig', 'wobbuffet', 'smeargle', 'unown', 'sneasel'],
        trainers: [z('Médium', ['misdreavus', 'xatu', 'wobbuffet']), z('Psíquico', ['xatu', 'girafarig', 'slowking'])],
    },
];

/** Liga de Brumaria: Alto Mando (psíquico, veneno, lucha, siniestro) y campeón. */
export const GEN2_LEAGUE = {
    name: 'Liga Bruma Alta', leader: 'Campeón Albor', types: [], maxLevel: 60,
    dialogue: {
        before: 'Por encima de la niebla solo quedamos nosotros. Cinco combates. Sin descanso.',
        after: 'La niebla se abre para ti, campeón. Otras regiones te esperan más allá del mar.',
        win: 'Todavía no ves por encima de la niebla. Vuelve a subir cuando estés listo.',
    },
    trainers: [
        t('Alto Mando Visión', [p('xatu', 56), p('slowking', 56), p('girafarig', 57), p('wobbuffet', 57), p('espeon', 58)]),
        t('Alto Mando Cicuta', [p('ariados', 56), p('qwilfish', 57), p('forretress', 57), p('crobat', 58), p('scizor', 58)]),
        t('Alto Mando Puño', [p('hitmontop', 57), p('heracross', 58), p('ursaring', 58), p('donphan', 58), p('steelix', 59)]),
        t('Alto Mando Noctis', [p('murkrow', 58), p('houndoom', 58), p('sneasel', 58), p('umbreon', 59), p('tyranitar', 60)]),
        t('Campeón Albor', [p('skarmory', 60), p('ampharos', 60), p('scizor', 61), p('kingdra', 61), p('heracross', 61), p('tyranitar', 62)]),
    ],
    rewards: { levelBonus: 10, items: [{ item: 'heart-scale', quantity: 5 }, { item: 'tm-earthquake', quantity: 1 }, { item: 'life-orb', quantity: 1 }, { item: 'choice-specs', quantity: 1 }] },
};

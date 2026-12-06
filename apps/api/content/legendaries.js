/**
 * Leyendas (post-juego de la 1ª generación): encuentros especiales con un pokemon legendario.
 * No salen al azar: cada uno espera en una zona cuando se cumple lo anterior (`after`):
 *   chapter:  terminar ese capítulo del Equipo Ocaso
 *   caught:   haber capturado esas especies
 * `clue`: la pista que se ve en el mapa mientras no lo encuentras; `intro`: lo que pasa al acercarte.
 * Si no lo capturas (huyes, lo debilitas o pierdes), sigue ahí: puedes volver a intentarlo.
 * `speciesId`: número de especie (la Pokédex guarda números).
 */
export const LEGENDARIES = [
    {
        id: 'articuno', species: 'articuno', speciesId: 144, zone: 'Bahía Coralina', level: 60,
        after: { chapter: 'gen1-santuario' },
        clue: 'Los marineros hablan de un pájaro de hielo que congela las olas mar adentro, en la Bahía Coralina.',
        intro: 'El aire se vuelve helado de golpe. Sobre los arrecifes, un pájaro de cristal te mira sin pestañear.',
    },
    {
        id: 'zapdos', species: 'zapdos', speciesId: 145, zone: 'Metrópolis Luminosa', level: 60,
        after: { chapter: 'gen1-santuario' },
        clue: 'Desde que estalló la máquina de Umbra, en la central de la Metrópolis Luminosa caen rayos sin que haya tormenta.',
        intro: 'Todas las luces de la central se encienden a la vez. Entre chispas, un pájaro eléctrico despliega las alas.',
    },
    {
        id: 'moltres', species: 'moltres', speciesId: 146, zone: 'Cañón Escarpado', level: 60,
        after: { chapter: 'gen1-santuario' },
        clue: 'En el Cañón Escarpado las rocas arden de noche, como si algo enorme volara entre ellas.',
        intro: 'Una ola de calor recorre el cañón. Un pájaro de fuego se posa en lo alto de las rocas.',
    },
    {
        id: 'mewtwo', species: 'mewtwo', speciesId: 150, zone: 'Santuario Arcano', level: 70,
        after: { caught: ['articuno', 'zapdos', 'moltres'] },
        clue: 'Con las tres aves en calma, en lo más hondo del Santuario Arcano algo ha abierto los ojos.',
        intro: 'Una presencia enorme llena las ruinas. Un pokemon que no debería existir te habla sin palabras: «¿Tú también vienes a usarme?»',
    },
    {
        id: 'mew', species: 'mew', speciesId: 151, zone: 'Bosque Susurrante', level: 50,
        after: { caught: ['mewtwo'] },
        clue: 'Desde que encontraste a Mewtwo, en el Bosque Susurrante se ve a veces un destello rosa entre las ramas.',
        intro: 'Un pokemon diminuto flota entre las hojas, riéndose. Parece que solo quiere jugar contigo.',
    },

    // --- Brumaria: despiertan con el eco de las campanas (capítulo gen2-templo) ---------------------
    {
        id: 'raikou', species: 'raikou', speciesId: 243, zone: 'Villa Farolillos', level: 60,
        after: { chapter: 'gen2-templo' },
        clue: 'En Villa Farolillos los farolillos se encienden solos cuando cae un rayo... y no hay tormenta.',
        intro: 'Un trueno parte el cielo despejado. Entre los farolillos, una bestia amarilla te mira con los colmillos al aire.',
    },
    {
        id: 'entei', species: 'entei', speciesId: 244, zone: 'Cumbre del Dragón Dormido', level: 60,
        after: { chapter: 'gen2-templo' },
        clue: 'En la Cumbre del Dragón Dormido la nieve se derrite de golpe, como si algo ardiente corriera por ella.',
        intro: 'El suelo tiembla y el aire quema. Sobre las rocas, una bestia de fuego ruge como un volcán.',
    },
    {
        id: 'suicune', species: 'suicune', speciesId: 245, zone: 'Lago Escarcha', level: 60,
        after: { chapter: 'gen2-templo' },
        clue: 'El hielo del Lago Escarcha se ha vuelto tan claro como el cristal. Dicen que algo camina sobre el agua.',
        intro: 'Un viento del norte recorre el lago. Sobre el agua, sin hundirse, una bestia azul te observa en silencio.',
    },
    {
        id: 'lugia', species: 'lugia', speciesId: 249, zone: 'Puerto Faro', level: 70,
        after: { caught: ['raikou', 'entei', 'suicune'] },
        clue: 'Los pescadores de Puerto Faro ven de noche una sombra enorme bajo el agua, más grande que cualquier barco.',
        intro: 'El mar se abre frente al faro. De las olas surge un pokemon plateado que agita el agua con sus alas.',
    },
    {
        id: 'ho-oh', species: 'ho-oh', speciesId: 250, zone: 'Templo de las Campanas', level: 70,
        after: { caught: ['raikou', 'entei', 'suicune'] },
        clue: 'Desde que las tres bestias están en calma, sobre el Templo de las Campanas se ve un arcoíris que no se va nunca.',
        intro: 'Las campanas suenan todas a la vez. Del arcoíris baja un ave de fuego dorado que ilumina todo el templo.',
    },
    {
        id: 'celebi', species: 'celebi', speciesId: 251, zone: 'Bosque de Bambú', level: 50,
        after: { caught: ['lugia', 'ho-oh'] },
        clue: 'En el Bosque de Bambú las cañas crecen de un día para otro, como si el tiempo corriera más deprisa.',
        intro: 'El bosque se queda en silencio. Un pokemon diminuto, verde como un brote, aparece y desaparece entre las cañas.',
    },

    // --- Coralia: despiertan cuando huye el Equipo Ocaso (capítulo gen3-cielo) ---------------------
    {
        id: 'regirock', species: 'regirock', speciesId: 377, zone: 'Volcán Ceniza', level: 60,
        after: { chapter: 'gen3-cielo' },
        clue: 'En la falda del Volcán Ceniza hay unas ruinas con puntos grabados en la piedra. Dicen que algo se mueve dentro.',
        intro: 'La pared de las ruinas se derrumba. Un gigante de roca se levanta, con unos ojos que brillan como puntos.',
    },
    {
        id: 'regice', species: 'regice', speciesId: 378, zone: 'Islas Gemelas', level: 60,
        after: { chapter: 'gen3-cielo' },
        clue: 'Bajo el observatorio de las Islas Gemelas hay una cueva helada en pleno trópico.',
        intro: 'Una niebla helada llena la cueva. Un gigante de hielo se despierta con un crujido.',
    },
    {
        id: 'registeel', species: 'registeel', speciesId: 379, zone: 'Ciudad Dinamo', level: 60,
        after: { chapter: 'gen3-cielo' },
        clue: 'Los aparatos de Ciudad Dinamo se vuelven locos cerca de una vieja cámara de metal que nadie sabe abrir.',
        intro: 'La cámara se abre con un chirrido. Un gigante de metal da un paso hacia ti.',
    },
    {
        id: 'latias', species: 'latias', speciesId: 380, zone: 'Isla Palmera', level: 55,
        after: { chapter: 'gen3-cielo' },
        clue: 'Los surfistas de Isla Palmera juran que un pokemon rojo vuela sobre las olas más rápido que el viento.',
        intro: 'Algo rojo pasa rozando el agua y se detiene frente a ti. Te mira con curiosidad, como si te conociera.',
    },
    {
        id: 'latios', species: 'latios', speciesId: 381, zone: 'Acantilados Plumilla', level: 55,
        after: { chapter: 'gen3-cielo' },
        clue: 'En los Acantilados Plumilla los pájaros se apartan de golpe cuando pasa una sombra azul.',
        intro: 'Una sombra azul baja en picado desde los acantilados y frena justo delante de ti.',
    },
    {
        id: 'kyogre', species: 'kyogre', speciesId: 382, zone: 'Ciudad Arrecife', level: 70,
        after: { caught: ['regirock', 'regice', 'registeel'] },
        clue: 'En la cueva bajo Ciudad Arrecife el agua sube y baja como si algo enorme respirara en el fondo.',
        intro: 'El mar entero se agita. Del fondo de la cueva surge un coloso azul y empieza a llover a cántaros.',
    },
    {
        id: 'groudon', species: 'groudon', speciesId: 383, zone: 'Volcán Ceniza', level: 70,
        after: { caught: ['regirock', 'regice', 'registeel'] },
        clue: 'El Volcán Ceniza ha dejado de echar humo. El suelo está tan caliente que nadie puede acercarse al cráter.',
        intro: 'El cráter se abre y la lava sube. Un coloso rojo sale del volcán y el sol empieza a quemar.',
    },
    {
        id: 'rayquaza', species: 'rayquaza', speciesId: 384, zone: 'Cielo Antiguo', level: 70,
        after: { caught: ['kyogre', 'groudon'] },
        clue: 'Con el mar y la tierra en calma, algo verde vuela sin parar alrededor de la cima del Cielo Antiguo.',
        intro: 'Un rugido baja de las nubes. Un dragón inmenso aterriza en lo alto de la torre y el viento lo envuelve todo.',
    },
    {
        id: 'jirachi', species: 'jirachi', speciesId: 385, zone: 'Pueblo Molino', level: 50,
        after: { caught: ['rayquaza'] },
        clue: 'En Pueblo Molino dicen que esta noche pasa una estrella fugaz que concede deseos. Quizá deberías mirar al cielo.',
        intro: 'Una estrella baja del cielo y se posa entre los molinos. Un pokemon pequeñito abre los ojos y bosteza.',
    },
];

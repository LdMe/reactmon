/**
 * Leyendas (post-juego de la 1ª generación): encuentros especiales con un pokemon legendario.
 * No salen al azar: cada uno espera en una zona cuando se cumple lo anterior (`after`):
 *   chapter:  terminar ese capítulo del Equipo Ocaso
 *   caught:   haber capturado esas especies
 * `clue`: la pista que se ve en el mapa mientras no lo encuentras; `intro`: lo que pasa al acercarte.
 * Si no lo capturas (huyes, lo debilitas o pierdes), sigue ahí: puedes volver a intentarlo.
 */
export const LEGENDARIES = [
    {
        id: 'articuno', species: 'articuno', zone: 'Bahía Coralina', level: 60,
        after: { chapter: 'gen1-santuario' },
        clue: 'Los marineros hablan de un pájaro de hielo que congela las olas mar adentro, en la Bahía Coralina.',
        intro: 'El aire se vuelve helado de golpe. Sobre los arrecifes, un pájaro de cristal te mira sin pestañear.',
    },
    {
        id: 'zapdos', species: 'zapdos', zone: 'Metrópolis Luminosa', level: 60,
        after: { chapter: 'gen1-santuario' },
        clue: 'Desde que estalló la máquina de Umbra, en la central de la Metrópolis Luminosa caen rayos sin que haya tormenta.',
        intro: 'Todas las luces de la central se encienden a la vez. Entre chispas, un pájaro eléctrico despliega las alas.',
    },
    {
        id: 'moltres', species: 'moltres', zone: 'Cañón Escarpado', level: 60,
        after: { chapter: 'gen1-santuario' },
        clue: 'En el Cañón Escarpado las rocas arden de noche, como si algo enorme volara entre ellas.',
        intro: 'Una ola de calor recorre el cañón. Un pájaro de fuego se posa en lo alto de las rocas.',
    },
    {
        id: 'mewtwo', species: 'mewtwo', zone: 'Santuario Arcano', level: 70,
        after: { caught: ['articuno', 'zapdos', 'moltres'] },
        clue: 'Con las tres aves en calma, en lo más hondo del Santuario Arcano algo ha abierto los ojos.',
        intro: 'Una presencia enorme llena las ruinas. Un pokemon que no debería existir te habla sin palabras: «¿Tú también vienes a usarme?»',
    },
    {
        id: 'mew', species: 'mew', zone: 'Bosque Susurrante', level: 50,
        after: { caught: ['mewtwo'] },
        clue: 'Desde que encontraste a Mewtwo, en el Bosque Susurrante se ve a veces un destello rosa entre las ramas.',
        intro: 'Un pokemon diminuto flota entre las hojas, riéndose. Parece que solo quiere jugar contigo.',
    },
];

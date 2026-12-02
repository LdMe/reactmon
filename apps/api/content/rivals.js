/**
 * Rivales: a cada jugador le toca uno al elegir su inicial. Elige el inicial con ventaja de tipo
 * sobre el del jugador y le espera en varios momentos de la aventura (RIVAL_ENCOUNTERS).
 *
 * Cada rival tiene 5 compañeros (líneas evolutivas: [especie, nivel desde el que la usa]) que van
 * entrando en su equipo encuentro a encuentro, y sus frases para cada encuentro:
 *   intro: al empezar; defeated: cuando le ganas; victory: cuando te gana (la misma siempre).
 * En las frases, {player} es el nombre del jugador.
 */

export const RIVALS = {
    alex: {
        name: 'Álex', personality: 'Arrogante',
        companions: [
            [['pidgey', 0], ['pidgeotto', 18], ['pidgeot', 36]],
            [['abra', 0], ['kadabra', 16], ['alakazam', 40]],
            [['magikarp', 0], ['gyarados', 20]],
            [['rhyhorn', 0], ['rhydon', 42]],
            [['exeggcute', 0], ['exeggutor', 38]],
        ],
        intro: [
            '¿{player}? Ah, sí, el que eligió después que yo. Vamos a acabar rápido.',
            'Mira quién sigue intentándolo. Yo ya voy por delante, que lo sepas.',
            'He entrenado más que tú, he viajado más que tú y voy a ganarte otra vez. Bueno, esta vez sí.',
            'Llegar hasta aquí no está mal... para ti. Para mí, es lo normal.',
            'La Liga es mía, {player}. Apártate o te aparto.',
        ],
        defeated: [
            'Ha sido suerte. Pura suerte. La próxima vez ni lo intentes.',
            'Tsk. Mis pokemon estaban cansados, nada más.',
            '¿Otra vez? ...Vale. Puede que no seas tan malo.',
            'No lo entiendo. Hago todo bien y aun así...',
            'Ve a la Liga. Y gana, ¿eh? Que si pierdes, es como si hubiera perdido yo.',
        ],
        victory: 'Lo que yo decía: no estás a mi altura. Vuelve cuando hayas entrenado.',
    },
    noa: {
        name: 'Noa', personality: 'Entusiasta',
        companions: [
            [['pikachu', 0], ['raichu', 30]],
            [['clefairy', 0], ['clefable', 30]],
            [['eevee', 0], ['vaporeon', 28]],
            [['lapras', 0]],
            [['snorlax', 0]],
        ],
        intro: [
            '¡{player}! ¡Qué ganas tenía de verte! ¿Combatimos? ¡Di que sí!',
            '¡Mira, mira! ¡Mis pokemon han crecido un montón! ¡Vamos a ver los tuyos!',
            '¡Esta bahía es preciosa! Pero no me distraigo: ¡hoy te gano!',
            '¡Hasta aquí arriba! ¡Ya casi tocamos las nubes! ¿Un combate para celebrarlo?',
            'Antes de la Liga quería combatir contigo una última vez. ¡Con todo!',
        ],
        defeated: [
            '¡Jo, qué bueno eres! ¡La próxima vez te gano, ya verás!',
            '¡Increíble! ¡Tengo que contarle a todo el mundo lo fuerte que eres!',
            '¡Otra vez! ¡Me encanta combatir contigo, aunque pierda!',
            '¡Uf! Ha estado muy reñido, ¿verdad? ¿Verdad que sí?',
            '¡Eres la persona más fuerte que conozco! ¡Ve a por la Liga, yo te animo!',
        ],
        victory: '¡He ganado! ¡He ganado! ...Perdona, ¿estás bien? ¡Cura a tus pokemon y volvemos a intentarlo!',
    },
    bruma: {
        name: 'Bruma', personality: 'Misterioso',
        companions: [
            [['gastly', 0], ['haunter', 25], ['gengar', 38]],
            [['zubat', 0], ['golbat', 22]],
            [['drowzee', 0], ['hypno', 26]],
            [['ekans', 0], ['arbok', 22]],
            [['onix', 0]],
        ],
        intro: [
            'Te estaba esperando, {player}. Bueno... alguien te estaba esperando.',
            'Las luces de esta ciudad no dejan ver las sombras. Yo sí las veo.',
            'El agua está fría aquí. Como lo que viene ahora.',
            'Entre la niebla se oyen cosas. Tu derrota, por ejemplo.',
            'Más allá de la Liga hay algo. Antes de verlo, tengo que saber si lo mereces.',
        ],
        defeated: [
            'Interesante. Muy interesante.',
            'No ha sido una derrota. Ha sido una observación.',
            'Tus pokemon confían en ti. Eso no se entrena.',
            'Las sombras se apartan para ti. No sé si eso es bueno.',
            'Lo mereces. Ve. Nos volveremos a ver... donde nadie ha estado.',
        ],
        victory: 'Era previsible. Vuelve cuando la niebla se aclare.',
    },
    vera: {
        name: 'Vera', personality: 'Estratega',
        companions: [
            [['magnemite', 0], ['magneton', 30]],
            [['nidoran-f', 0], ['nidorina', 16], ['nidoqueen', 36]],
            [['slowpoke', 0], ['slowbro', 37]],
            [['scyther', 0]],
            [['dratini', 0], ['dragonair', 30], ['dragonite', 55]],
        ],
        intro: [
            'He calculado que tienes un 38 % de probabilidades de ganarme. Demuéstrame que me equivoco.',
            'He estudiado tus combates. Sé exactamente lo que vas a hacer.',
            'Esta vez he preparado el equipo pensando en ti. Nada de improvisar.',
            'He revisado cada error de nuestros combates. Ya no queda ninguno.',
            'El último dato que me falta para entenderte. Combatamos, {player}.',
        ],
        defeated: [
            'Mis cálculos tenían un fallo. Lo corregiré.',
            'Has hecho algo que no estaba en mis notas. Lo apunto.',
            'Ajusto la estimación: 51 %. A tu favor. No te acostumbres.',
            'Hay variables que no se pueden medir. Tú eres una de ellas.',
            'Conclusión: eres más fuerte que yo. Es un buen resultado para la ciencia. Gana la Liga.',
        ],
        victory: 'Resultado esperado. Revisa tu estrategia y vuelve.',
    },
};

/** Inicial del rival según el del jugador: el que tiene ventaja de tipo. */
export const STARTER_COUNTER = { 1: 'charmander', 4: 'squirtle', 7: 'bulbasaur' };

/** Líneas evolutivas de los iniciales (el rival evoluciona el suyo con el nivel). */
export const STARTER_LINES = {
    bulbasaur: [['bulbasaur', 0], ['ivysaur', 16], ['venusaur', 32]],
    charmander: [['charmander', 0], ['charmeleon', 16], ['charizard', 36]],
    squirtle: [['squirtle', 0], ['wartortle', 16], ['blastoise', 36]],
};

/**
 * Encuentros con el rival (1ª generación): en una zona y, el último, con todas las medallas
 * (antes de la Liga). `companions`: cuántos compañeros lleva además de su inicial.
 * `level`: nivel de su equipo (el inicial, dos más). Premios al ganarle por primera vez.
 */
export const RIVAL_ENCOUNTERS = [
    { id: 'gen1-1', zone: 'Bosque Susurrante', minBadges: 1, level: 14, companions: 1, money: 800, items: [{ item: 'great-ball', quantity: 3 }] },
    { id: 'gen1-2', zone: 'Metrópolis Luminosa', minBadges: 3, level: 24, companions: 2, money: 1500, items: [{ item: 'heart-scale', quantity: 1 }, { item: 'super-potion', quantity: 3 }] },
    { id: 'gen1-3', zone: 'Bahía Coralina', minBadges: 5, level: 34, companions: 3, money: 2500, items: [{ item: 'revive', quantity: 2 }, { item: 'quick-claw', quantity: 1 }] },
    { id: 'gen1-4', zone: 'Picos Neblinosos', minBadges: 7, level: 44, companions: 4, money: 3500, items: [{ item: 'tm-rock-slide', quantity: 1 }, { item: 'choice-scarf', quantity: 1 }] },
    // Justo antes de la Liga: en los Picos, después de ganar la octava medalla
    { id: 'gen1-5', zone: 'Picos Neblinosos', minBadges: 8, level: 56, companions: 5, money: 6000, items: [{ item: 'max-elixir', quantity: 2 }, { item: 'choice-specs', quantity: 1 }] },
];

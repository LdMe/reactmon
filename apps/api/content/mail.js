/**
 * Correo: cartas que llegan al Diario cuando pasa algo en la aventura (ver src/journal.js).
 *
 * Cada carta: id (único; las de región llevan la región al final), from y sprite (quién la manda),
 * subject, body (párrafos separados por línea en blanco), items (adjuntos, se recogen al abrirla) y
 * `when(user, helpers)`: si ya le toca. En los textos: {player}, {rival} y {region} (nombre de la región).
 *
 * Las de región (`perRegion: true`) se generan para cada región con su id `<id>-<región>`; `when` recibe
 * la región como tercer argumento. Profesores: uno por región (PROFESSORS).
 */

export const PROFESSORS = {
    auria: { name: 'Profesora Retama', sprite: 'scientistf' },
    brumaria: { name: 'Profesor Cedro', sprite: 'scientist' },
    coralia: { name: 'Profesora Marea', sprite: 'scientistf' },
};

const FAMILY = { name: 'Mamá', sprite: 'madame' };
const UNKNOWN = { name: 'Remitente desconocido', sprite: null };

/** Lo que dice cada profesor al llegar a su región (o al empezar en ella). */
const WELCOME = {
    auria: 'Auria es una región de llanuras doradas y bosques espesos, y la Metrópolis Luminosa no duerme nunca. Muchos entrenadores empezaron aquí... y muchos vuelven.',
    brumaria: 'En Brumaria la niebla no se va nunca del todo. Los templos guardan tradiciones muy antiguas y en las montañas se oyen campanas que nadie toca.',
    coralia: 'Coralia son islas, volcanes y un mar enorme. Los marineros dicen que bajo el agua duerme algo tan viejo como la propia región.',
};

export const MAIL = [
    {
        id: 'welcome', perRegion: true, from: (region) => PROFESSORS[region],
        subject: 'Bienvenida a {region}',
        body: (region, first) => [
            first ? 'Hola, {player}:' : 'Hola, {player}. Así que vienes de ganar una Liga. ¡Te doy la bienvenida a {region}!',
            WELCOME[region],
            first
                ? 'Te dejo una cosa que te servirá mucho: un Diario. Ahí guardarás las cartas que te lleguen y los rumores que te cuenten por el camino. Cuando alguien te diga que ha visto un pokemon raro, apúntalo... y ve a buscarlo.'
                : 'Aquí nadie sabe quién eres, así que te toca empezar de cero: ocho medallas y una Liga. Los entrenadores de {region} no te lo van a poner fácil. Te mando unas Ultra Ball para el camino.',
        ].join('\n\n'),
        items: (region, first) => (first ? [] : [{ item: 'ultra-ball', quantity: 5 }]),
        when: (user, h, region) => h.visited(user, region),
    },
    {
        id: 'first-badge', from: () => FAMILY,
        subject: '¡Tu primera medalla!',
        body: () => 'Cariño:\n\nMe lo ha contado la vecina, que lo ha visto en el tablón del Centro Pokémon. ¡Tu primera medalla! No sabes lo orgullosa que estoy.\n\nTe mando unas pociones, que seguro que no te acuerdas de comprarlas. Y come bien, que te conozco.',
        items: () => [{ item: 'super-potion', quantity: 3 }],
        when: (user) => (user.badges || []).length >= 1,
    },
    {
        id: 'half-badges', perRegion: true, from: (region) => PROFESSORS[region],
        subject: 'Cuatro medallas de {region}',
        body: () => '{player}:\n\nCuatro medallas ya. Vas por la mitad, y a partir de aquí los gimnasios se ponen serios.\n\nUn consejo: no lleves seis pokemon del mismo tipo. Los líderes que vienen saben aprovechar cualquier debilidad. Y si alguien te habla de un pokemon raro, hazle caso: a veces los mejores compañeros salen de un rumor.\n\nTe mando un par de Revivir. Ojalá no los necesites.',
        items: () => [{ item: 'revive', quantity: 2 }],
        when: (user, h, region) => h.regionBadges(user, region) >= 4,
    },
    {
        id: 'champion', perRegion: true, from: (region) => PROFESSORS[region],
        subject: 'La Liga de {region}',
        body: (region, first, h, user) => [
            '{player}:',
            '¡Lo has conseguido! Ya tienes el título de {region} y tu nombre está en el Salón de la Fama.',
            h.championCount(user) < 3
                ? 'Pero no te duermas: dicen que lo que queda del Equipo Ocaso no ha terminado aquí, y hay otras regiones esperando. Ahora que eres campeón, no tardará en aparecer quien te proponga un viaje.'
                : 'Con este, tienes el título de las tres regiones. No conozco a nadie que lo haya hecho. Bueno... conocí a alguien, hace mucho.',
        ].join('\n\n'),
        items: () => [{ item: 'ultra-ball', quantity: 5 }],
        when: (user, h, region) => h.isChampionOf(user, region),
    },
    {
        id: 'family-champion', from: () => FAMILY,
        subject: '¡Te he visto en la tele!',
        body: () => 'Cariño:\n\n¡Te han sacado en las noticias! Quien más rápido ha ganado la Liga esta temporada, decían. Tu abuela ha llamado tres veces para preguntar si eras tú.\n\nYa sé que ahora querrás viajar a otras regiones. Hazlo, pero escribe de vez en cuando. Y no te olvides de curar a tus pokemon antes de dormir.',
        items: () => [{ item: 'hyper-potion', quantity: 3 }],
        when: (user, h) => h.championCount(user) >= 1,
    },
    {
        id: 'explorer-page', from: () => UNKNOWN,
        subject: 'Una página arrancada',
        body: () => 'Dentro del sobre no hay carta. Solo una hoja arrancada de un cuaderno viejo, con la tinta corrida por el agua:\n\n«Día 212. Ya no me cabe duda: las tres regiones guardan la misma historia, contada a trozos. Auria la recuerda, Brumaria la canta y Coralia la sueña. Dejaré mis notas donde solo las encuentre quien las busque. Si alguien lee esto: sigue los rumores. Ellos saben más que los mapas.»\n\nAbajo, una sola letra a modo de firma: A.',
        items: () => [],
        when: (user, h) => h.championCount(user) >= 1,
    },
    {
        id: 'explorer-boat', from: () => ({ name: 'Pescador Marlo', sprite: 'sailor' }),
        subject: 'Las corrientes están en calma',
        body: () => '¡{player}!\n\nMe han dicho en el puerto que tienes todas las páginas de esa tal A. Y que las tres corrientes llevan días en calma, cosa que no había visto en mi vida.\n\nLlevo toda la vida pescando en Coralia y nunca he podido llegar a esa isla. Si tú vas, yo te llevo: mi barco está listo. Cuando quieras zarpar a la Isla Meridiana, búscalo en tu Diario, en la pestaña Historia.\n\nMarlo',
        items: () => [],
        when: (user, h) => h.diaryComplete(user),
    },
    {
        id: 'explorer-thanks', from: () => ({ name: 'Ariadna', sprite: 'veteranf' }),
        subject: 'La última página',
        body: () => '{player}:\n\nVuelvo a casa después de veinte años. Los profesores de las tres regiones me han reñido a la vez, cada uno por carta; me lo merezco.\n\nGracias por terminar lo que yo empecé. Cuida de Deoxys: parece un pokemon de otro mundo, pero en el fondo solo quería que alguien viniera a buscarle.\n\nSi algún día escribes tu propio diario, guárdame una página.\n\nA.',
        items: () => [{ item: 'ultra-ball', quantity: 10 }],
        when: (user, h) => h.finaleDone(user),
    },
    {
        id: 'rival-1', from: (region, user, h) => h.rival(user),
        subject: (user, h) => h.rivalLetter(user, 1).subject,
        body: (region, first, h, user) => h.rivalLetter(user, 1).body,
        items: () => [],
        when: (user, h) => Boolean(h.rival(user)) && h.championCount(user) >= 1,
    },
    {
        id: 'rival-2', from: (region, user, h) => h.rival(user),
        subject: (user, h) => h.rivalLetter(user, 2).subject,
        body: (region, first, h, user) => h.rivalLetter(user, 2).body,
        items: () => [],
        when: (user, h) => Boolean(h.rival(user)) && h.championCount(user) >= 2,
    },
    {
        id: 'first-legend', from: () => FAMILY,
        subject: '¿Era de verdad?',
        body: () => 'Cariño:\n\nEn el pueblo no se habla de otra cosa. Dicen que has atrapado a un pokemon de las leyendas, de esos que salen en los cuentos que te leía antes de dormir.\n\nYo ya sabía que eras especial. Pero ten cuidado: hay gente a la que no le va a gustar que lo tengas tú.',
        items: () => [],
        when: (user, h) => h.legendsCaught(user) >= 1,
    },
];

/**
 * Cartas del rival por personalidad, tras ganar tu primera y tu segunda Liga.
 * Van por clave de rival (content/rivals.js).
 */
export const RIVAL_LETTERS = {
    alex: {
        1: { subject: 'No te creas mucho', body: '{player}:\n\nHe visto lo de la Liga. Enhorabuena, supongo.\n\nQue sepas que yo también me voy de viaje. Otra región, otros gimnasios, y esta vez voy a llegar antes que tú. Cuando nos crucemos, prepárate: mis pokemon ya no son los de antes.\n\nÁlex' },
        2: { subject: 'Dos Ligas', body: '{player}:\n\nDos Ligas. Vale. Lo admito: eres bueno. No lo voy a repetir.\n\nPero he oído cosas raras. Gente del Equipo Ocaso preguntando por viejas leyendas en todas las regiones a la vez. Eso no es casualidad. Si te enteras de algo, avísame. Y no te lo digo porque me importes, que conste.\n\nÁlex' },
    },
    noa: {
        1: { subject: '¡¡¡LO HAS CONSEGUIDO!!!', body: '¡{player}!\n\n¡Lo sabía! ¡Sabía que ibas a ganar! ¡Se lo he dicho a todo el mundo!\n\nYo me voy a otra región a seguir entrenando. ¡Así la próxima vez que combatamos te lo pondré más difícil! ¿Vale? ¡Vale!\n\nNoa :D' },
        2: { subject: 'Te echo de menos', body: '{player}:\n\nDos Ligas ya... ¡eres increíble! Yo sigo entrenando, aunque a veces me cuesta.\n\nOye, ¿tú también has oído los rumores? Dicen que hay pokemon que solo salen cuando nadie los busca. He empezado a apuntarlos en una libreta. ¡Si encuentras alguno, cuéntamelo!\n\nNoa' },
    },
    bruma: {
        1: { subject: 'Sin asunto', body: '{player}.\n\nUna Liga. El primer paso, como te dije.\n\nYo ya no estoy en esta región. Hay algo que se mueve entre las tres, por debajo, como una corriente. Lo sigo. Si tú también lo notas, nos volveremos a ver.\n\n— B.' },
        2: { subject: 'Sin asunto', body: '{player}.\n\nAlguien escribió hace años lo mismo que yo estoy viendo ahora. Una historia contada a trozos, repartida entre tres regiones.\n\nNo sé quién era. Firmaba con una letra. Si encuentras sus páginas, no se las des a Ocaso.\n\n— B.' },
    },
    vera: {
        1: { subject: 'Análisis de tu Liga', body: '{player}:\n\nHe revisado tus combates de la Liga. Buen manejo de los cambios; mejorable la cobertura de tipos.\n\nMe voy a otra región: sus líderes usan estrategias que aún no domino. La próxima vez que combatamos, llevaré un equipo pensado para ganarte a ti. Considéralo un cumplido.\n\nVera' },
        2: { subject: 'Un patrón', body: '{player}:\n\nHe cruzado datos de las tres regiones: los movimientos del Equipo Ocaso siguen un patrón. Siempre aparecen cerca de lugares con leyendas antiguas, y siempre después de que alguien gane una Liga.\n\nNo creo en las casualidades. Te aconsejo que tampoco.\n\nVera' },
    },
};

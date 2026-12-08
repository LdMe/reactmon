/**
 * Viajes entre regiones (ver src/travel.js).
 *
 * - La primera vez que vas a una región no se va en la línea normal: te lleva un gancho (HOOKS), que te
 *   ofrecen al ganar una Liga. Al aceptarlo viajas al momento, estés donde estés, y llegas a su primera zona.
 *   Tras la 1.ª Liga, uno hacia cada región que falta; tras la 2.ª, dos distintos hacia la última.
 * - Después se viaja en tren o en ferry (LINES), desde la estación o el puerto de una zona (stops), y solo a
 *   regiones que ya has visitado. Se llega a la parada de la otra región. El primer viaje en una línea se paga
 *   (TICKET_PRICE) y te da su pase: los siguientes son gratis.
 * - Mientras no puedes ir, la línea está en obras: te lo cuenta quien trabaja allí (WORKERS).
 *
 * Auria y Brumaria siguen unidas por tierra (el tren cruza las montañas); a Coralia, que son islas, solo se
 * llega en barco. En Brumaria la estación y el puerto están en zonas distintas.
 */

export const LINES = [
    { key: 'auria-brumaria', mode: 'train', name: 'Tren del Paso Brumoso', stops: { auria: 'Metrópolis Luminosa', brumaria: 'Villa Farolillos' } },
    { key: 'auria-coralia', mode: 'ferry', name: 'Ferry del Sur', stops: { auria: 'Metrópolis Luminosa', coralia: 'Ciudad Dinamo' } },
    { key: 'brumaria-coralia', mode: 'ferry', name: 'Ferry de los Faros', stops: { brumaria: 'Puerto Faro', coralia: 'Ciudad Dinamo' } },
];

/** Cómo se llama cada medio y su parada. */
export const MODES = {
    train: { name: 'tren', place: 'Estación' },
    ferry: { name: 'ferry', place: 'Puerto' },
};

/** Primer viaje en una línea (luego, con el pase, gratis). */
export const TICKET_PRICE = { train: 2000, ferry: 3000 };

/**
 * Quien trabaja en la parada: lo que dice si la línea está cortada (`closed`) y, si tienes un gancho hacia esa
 * región sin aceptar, la pista (`hint`). {to}: la región de destino; {giver}: quien te ofrece el gancho.
 */
export const WORKERS = {
    train: {
        name: 'Operaria del tren', sprite: 'worker',
        closed: 'Lo siento, el tren a {to} no sale. Un desprendimiento cortó las vías en el paso de montaña y estamos en ello... pero va para largo.',
        hint: 'Aunque he oído que {giver} anda buscando a alguien para ir a {to}. Si hay otra manera de llegar, seguro que lo sabe.',
    },
    ferry: {
        name: 'Marinero del puerto', sprite: 'sailor',
        closed: 'El ferry a {to} está en el astillero: una tormenta le abrió el casco y no zarpará hasta que lo reparen.',
        hint: 'Eso sí, {giver} conoce a gente con barco propio. Si te ha hablado de {to}, yo no lo dejaría pasar.',
    },
};

/**
 * Una línea frente a la otra región, al llegar por primera vez (según de dónde vienes). Se cuenta.
 */
export const CONTRASTS = {
    auria: {
        brumaria: 'Después de tanta niebla, el sol de Auria casi deslumbra. Las llanuras se abren hasta donde alcanza la vista.',
        coralia: 'Sin olor a sal ni arena en los zapatos, Auria parece enorme y seca. A lo lejos brillan las torres de la metrópolis.',
    },
    brumaria: {
        auria: 'El tren deja atrás las llanuras doradas y se mete entre montañas. Al salir del último túnel, la niebla lo cubre todo.',
        coralia: 'Del calor de las islas a un aire frío y húmedo: el barco avanza despacio entre la niebla, guiado por campanas.',
    },
    coralia: {
        auria: 'Tras días de mar abierto aparecen las islas: palmeras, arena blanca y, al fondo, el humo del volcán.',
        brumaria: 'La niebla se queda atrás de golpe. El agua se vuelve turquesa y el sol pega fuerte sobre la cubierta.',
    },
};

/**
 * Ganchos: lo que te lleva a una región nueva. Cada uno vale para cualquier región de origen y de destino.
 * - speaker: 'giver' (quien te pidió los encargos en la región que dejas), 'rival' o { name, sprite }.
 * - title, offer (lo que te dicen al ofrecértelo), arrival (lo que pasa al llegar) y echo (lo que se cuenta si
 *   lo rechazaste y acabas llegando a esa región por otro camino).
 * - ride: cómo te lleva la primera vez, según el medio de la línea entre las dos regiones ({ride} en los textos).
 * Líneas: [quién, texto]; quién: 'speaker' o null (se cuenta). En los textos: {player}, {from}, {to},
 * {speaker}, {ride}.
 */
export const HOOKS = [
    {
        key: 'carta', speaker: 'giver',
        title: 'Una carta para {to}',
        ride: { train: 'en el tren de mercancías de un amigo', ferry: 'en el barco de pesca de su tío' },
        offer: [
            ['speaker', '¡{player}! ¡Campeón de {from}! Ahora que no hay quien te pare... ¿me harías un favor?'],
            ['speaker', 'Mi hermana se fue a vivir a {to} hace años y hace meses que no sé nada de ella. Le he escrito esta carta.'],
            ['speaker', 'La línea normal está cortada, pero puedo conseguirte sitio {ride}. ¿Se la llevarías?'],
        ],
        arrival: [
            [null, 'El viaje termina. Bajas con la carta bien guardada en la mochila.'],
            [null, 'Alguien en {to} reconoce el apellido del sobre: «Vive más adelante, pasando los primeros gimnasios. Te acompañaré cuando llegues».'],
        ],
        echo: 'Te acuerdas de la carta que no llegaste a traer. Quizá alguien en {from} siga esperando noticias.',
    },
    {
        key: 'ocaso', speaker: { name: 'El agente Ortega', sprite: 'policeman' },
        title: 'Tras la pista del Equipo Ocaso',
        ride: { train: 'en un tren especial de la policía', ferry: 'en una lancha patrullera' },
        offer: [
            ['speaker', '{player}, tengo malas noticias. Esta mañana, unos reclutas del Equipo Ocaso han huido de {from}.'],
            ['speaker', 'Todo apunta a que van hacia {to}. Allí nadie les conoce... pero tú sí.'],
            ['speaker', 'Sale un convoy {ride} dentro de una hora. Nos vendría bien un campeón a bordo.'],
        ],
        arrival: [
            [null, 'Cuando llegáis a {to}, los reclutas ya se han dispersado.'],
            ['speaker', 'Se han escondido bien. Quédate por aquí, entrena y no les pierdas de vista: volverán a dar la cara.'],
        ],
        echo: 'Los carteles de «Se busca» del Equipo Ocaso también han llegado a {to}. Se te escaparon en {from}...',
    },
    {
        key: 'reportaje', speaker: { name: 'Fotógrafa Lía', sprite: 'backpackerf' },
        title: 'Reportaje en {to}',
        ride: { train: 'en el vagón de la revista', ferry: 'en el barco que ha alquilado la revista' },
        offer: [
            ['speaker', '¡Mi campeón favorito! La revista me manda a {to} a hacer un reportaje sobre sus pokemon.'],
            ['speaker', 'Necesito a alguien que sepa moverse entre salvajes... y que salga bien en las fotos.'],
            ['speaker', 'Vamos {ride}. ¿Te apuntas?'],
        ],
        arrival: [
            ['speaker', '¡Mira esa luz! Aquí hay fotos para llenar diez revistas.'],
            ['speaker', 'Yo me quedo trabajando. Tú ve haciéndote un nombre, que la portada tiene que ser tuya.'],
        ],
        echo: 'En un quiosco de {to} ves la revista de Lía: el reportaje lo ha hecho sin ti. Las fotos son preciosas.',
    },
    {
        key: 'rival', speaker: 'rival',
        title: 'El reto de {speaker}',
        ride: { train: 'en el último tren antes de que cortaran la línea', ferry: 'en un velero que ha encontrado en el puerto' },
        offer: [
            ['speaker', 'Así que campeón de {from}. Felicidades... supongo.'],
            ['speaker', 'Yo me voy a {to}, {ride}. Allí nadie sabe quién eres. Veremos quién gana su Liga antes.'],
            ['speaker', 'Queda un sitio libre. Si no te da miedo, claro.'],
        ],
        arrival: [
            ['speaker', 'Bienvenido a {to}. Desde aquí, cada uno por su lado.'],
            [null, '{speaker} se aleja sin mirar atrás. Esto no ha hecho más que empezar.'],
        ],
        echo: 'Te dicen que {speaker} llegó a {to} hace tiempo y ya tiene medallas. Te lleva ventaja.',
    },
    {
        key: 'muestras', speaker: { name: 'La científica Vega', sprite: 'scientistf' },
        title: 'Muestras de {to}',
        ride: { train: 'en el tren del laboratorio', ferry: 'en el barco de investigación' },
        offer: [
            ['speaker', 'Disculpa, ¿eres {player}? Estudio cómo se adaptan los pokemon a cada región.'],
            ['speaker', 'Necesito datos de {to} y allí no conozco a nadie. Con un campeón, el trabajo de campo es mucho más seguro.'],
            ['speaker', 'Salimos {ride}. Te dejo una libreta: apunta todo lo que veas.'],
        ],
        arrival: [
            ['speaker', 'Fascinante. Los mismos pokemon que en {from}, y sin embargo... se comportan distinto.'],
            ['speaker', 'Captura, observa y gana combates. Cuanto más lejos llegues, más interesantes serán tus notas.'],
        ],
        echo: 'En {to} se habla de una científica de {from} que vino a tomar muestras. Dicen que no encontró a nadie que la ayudara.',
    },
    {
        key: 'liga', speaker: { name: 'Mensajero de la Liga', sprite: 'gentleman' },
        title: 'Una invitación de {to}',
        ride: { train: 'en el tren oficial de la Liga', ferry: 'en el yate de la Liga' },
        offer: [
            ['speaker', 'Campeón {player}, traigo una invitación de la Liga de {to}.'],
            ['speaker', 'Quieren conocer al nuevo campeón de {from}. Eso sí: allí tendrás que ganar sus medallas desde el principio.'],
            ['speaker', 'Le esperan {ride}. ¿Acepta?'],
        ],
        arrival: [
            ['speaker', 'Bienvenido a {to}. Su Liga le espera... cuando tenga las ocho medallas.'],
            [null, 'El mensajero se despide con una reverencia. Toca empezar de cero, pero ya sabes cómo se hace.'],
        ],
        echo: 'Hubo una invitación de la Liga de {to} que nunca aceptaste. Ahora vienes por tu cuenta.',
    },
];

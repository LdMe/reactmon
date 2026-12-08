/**
 * Encargos: pequeñas historias sin combates. No están fijas: al empezar la partida se reparte a cada jugador
 * una historia distinta por región (ARCS), con un protagonista (CHARACTERS) y unos secundarios (NPCS) al azar,
 * en zonas, tipos y premios al azar (ver src/errandPlan.js). Así cada partida es diferente.
 *
 * Cada historia tiene tres capítulos, cada uno más avanzado en la región (medallas: CHAPTER_BADGES). El primero
 * te lo piden en una zona y los siguientes, al terminar el anterior, en otras.
 *
 * Capítulo: title, offer (lo que te piden), steps, thanks (lo que te dice quien te lo pidió al terminar; puede
 * faltar) y outro (lo que pasa después, contado). Paso: zone (hueco de zona: at = donde te lo piden; a, b, c =
 * otras de la región), npc (n1, n2 = secundarios; null = quien te lo pidió; 'none' = nadie habla, se cuenta),
 * needs (hueco de tipo: t, u, v; hay que llevar uno de ese tipo en el equipo), hint (lo que pone el Diario) y
 * text (lo que te dicen al hacerlo).
 * {o}: «o» o «a» según quien te lo pide (f: true en CHARACTERS), para concordar («contentísim{o}»).
 *
 * En los textos: {player}, {pokemon} (el de tu equipo que lo cumple), {giver}, {n1}, {n2}, {at}, {a}, {b}, {c},
 * {home} (donde empezó la historia), {t}, {u}, {v} (tipos) y {region}.
 *
 * REPORTAGE: la fotógrafa Lía, la misma en todas las regiones (con zonas y tipos al azar en cada partida).
 */

/** Medallas de la región para que te pidan cada capítulo. */
export const CHAPTER_BADGES = [0, 3, 5];

/** Protagonistas: quien te pide los encargos de una región. */
export const CHARACTERS = [
    { key: 'tino', name: 'Tino', sprite: 'pokekid' },
    { key: 'nerea', name: 'Nerea', sprite: 'lass', f: true },
    { key: 'bruno', name: 'Bruno', sprite: 'youngster' },
    { key: 'olivia', name: 'Olivia', sprite: 'picnicker', f: true },
    { key: 'dani', name: 'Dani', sprite: 'camper' },
    { key: 'martina', name: 'Martina', sprite: 'schoolkidf', f: true },
    { key: 'leo', name: 'Leo', sprite: 'schoolkid' },
    { key: 'rocio', name: 'Rocío', sprite: 'pokefanf', f: true },
    { key: 'hector', name: 'Héctor', sprite: 'backpacker' },
    { key: 'valeria', name: 'Valeria', sprite: 'cyclistf', f: true },
    { key: 'saul', name: 'Saúl', sprite: 'sage' },
    { key: 'brisa', name: 'Brisa', sprite: 'swimmerf', f: true },
];

/** Secundarios: con quien hablas en los pasos. */
export const NPCS = [
    { key: 'anselmo', name: 'el pescador Anselmo', sprite: 'fisherman' },
    { key: 'iker', name: 'el guardabosques Íker', sprite: 'pokemonranger' },
    { key: 'clara', name: 'la enfermera Clara', sprite: 'nurse' },
    { key: 'sol', name: 'la criadora Sol', sprite: 'pokemonbreederf' },
    { key: 'gil', name: 'el montañero Gil', sprite: 'hiker' },
    { key: 'marta', name: 'la panadera Marta', sprite: 'baker' },
    { key: 'flor', name: 'la jardinera Flor', sprite: 'gardener' },
    { key: 'lucas', name: 'el marinero Lucas', sprite: 'sailor' },
    { key: 'rosa', name: 'la abuela Rosa', sprite: 'madame' },
    { key: 'iris', name: 'la médium Iris', sprite: 'medium' },
    { key: 'petra', name: 'la ruinóloga Petra', sprite: 'ruinmaniac' },
    { key: 'tomas', name: 'el granjero Tomás', sprite: 'rancher' },
    { key: 'vega', name: 'la científica Vega', sprite: 'scientistf' },
    { key: 'kenji', name: 'el maestro Kenji', sprite: 'blackbelt' },
    { key: 'paz', name: 'la doctora Paz', sprite: 'doctor' },
    { key: 'ortega', name: 'el agente Ortega', sprite: 'policeman' },
];

/** Tipos que pueden pedirse en cada capítulo (los primeros, más fáciles de tener). */
export const TYPE_POOLS = [
    ['water', 'grass', 'fire', 'bug', 'normal', 'flying', 'electric', 'poison'],
    ['water', 'grass', 'fire', 'bug', 'normal', 'flying', 'electric', 'poison', 'rock', 'ground', 'psychic', 'fighting'],
    ['water', 'grass', 'fire', 'flying', 'electric', 'poison', 'rock', 'ground', 'psychic', 'fighting', 'ice', 'ghost', 'steel', 'dark'],
];

/** Premios de cada capítulo: dinero (se adapta al acto de la región) y uno de estos objetos al azar. */
export const CHAPTER_MONEY = [600, 1200, 2000];
export const CHAPTER_ITEMS = [
    [[['great-ball', 3]], [['super-potion', 3]], [['full-heal', 3]], [['lure', 1]], [['incense', 1]]],
    // El 2º: el objeto del tipo del capítulo (ver TYPE_ITEMS)
    null,
    [[['expert-belt', 1]], [['soothe-bell', 1]], [['quick-claw', 1]], [['kings-rock', 1]], [['heart-scale', 2]],
        [['moon-stone', 1]], [['sun-stone', 1]], [['up-grade', 1]], [['prism-scale', 1]]],
];
/** Lo que da el 3º además de su objeto. */
export const FINAL_EXTRA = [['ultra-ball', 3]];
export const TYPE_ITEMS = {
    water: 'mystic-water', fire: 'charcoal', grass: 'miracle-seed', electric: 'magnet', ice: 'never-melt-ice',
    fighting: 'black-belt', poison: 'poison-barb', ground: 'soft-sand', flying: 'sharp-beak', psychic: 'twisted-spoon',
    bug: 'silver-powder', rock: 'hard-stone', ghost: 'spell-tag', dragon: 'dragon-fang', dark: 'black-glasses',
    steel: 'metal-coat', normal: 'silk-scarf',
};

/** Nombre de cada historia (para el panel). */
export const ARC_NAMES = {
    aprendiz: 'El aprendiz', mascota: 'La mascota', cartero: 'El cartero',
    festival: 'El festival', investigacion: 'La investigación', rivalidad: 'La rivalidad',
};

/** Huecos que puede usar cada paso (ver la cabecera). */
export const ZONE_SLOTS = ['at', 'a', 'b', 'c'];
export const NPC_SLOTS = ['n1', 'n2', 'none'];
export const TYPE_SLOTS = ['t', 'u', 'v'];
/** Lo que se puede escribir entre llaves en los textos de las historias. */
export const PLACEHOLDERS = ['player', 'pokemon', 'giver', 'o', 'n1', 'n2', 'at', 'home', 'a', 'b', 'c', 't', 'u', 'v', 'region'];

export const ARCS = {
    aprendiz: [
        {
            title: 'Un consejo de experto',
            offer: '¡Hola! Quiero ser entrenador de pokemon de tipo {t}, pero no sé por dónde empezar.\n\nDicen que {n1}, en {a}, sabe mucho de eso. ¿Le preguntarías por mí? Yo me quedo aquí practicando.',
            steps: [
                { zone: 'a', npc: 'n1', hint: 'Pregunta a {n1}, en {a}, por un consejo para {giver}.',
                    text: '¿Un consejo para {giver}? Dile que un entrenador de tipo {t} empieza por conocer a sus pokemon: qué comen, cómo duermen, qué les asusta. Lo demás viene solo.' },
                { zone: 'at', hint: 'Vuelve con {giver} a {at}.',
                    text: '¿Conocerlos primero? ¡Claro! ¡Eso haré! Gracias, {player}.' },
            ],
            outro: '{giver} se queda mirando la hierba alta, buscando ya su primer pokemon de tipo {t}.',
        },
        {
            title: 'Ver para aprender',
            offer: '¡{player}! ¡Ya tengo mi primer pokemon de tipo {t}! Pero no sé cómo entrenarlo.\n\n¿Me enseñas cómo se mueve uno de verdad? Y {n1} dice que también tengo que ver uno de tipo {u}, para saber contra qué voy a luchar.',
            steps: [
                { zone: 'at', needs: 't', hint: 'Enséñale a {giver} un pokemon de tipo {t} en {at}.',
                    text: '¡Mira cómo se mueve tu {pokemon}! Espera, que lo apunto todo...' },
                { zone: 'a', npc: 'n1', needs: 'u', hint: 'Lleva un pokemon de tipo {u} a {a}, donde {n1} os espera.',
                    text: 'Así que este es tu {pokemon}. {giver} tiene que aprender a no tenerle miedo. Le diré que lo has traído.' },
            ],
            thanks: '¡{n1} me lo ha contado todo! Ya sé cómo plantarle cara a uno de tipo {u}. Toma, esto es para ti.',
            outro: '{giver} se va a entrenar con más ganas que nunca.',
        },
        {
            title: 'El primer gran combate',
            offer: '{player}, ¡me han invitado a un torneo en {b}! Estoy nerviosísim{o}.\n\n¿Vendrías a animarme? Y si puedes, trae un pokemon de tipo {t}: dicen que da suerte.',
            steps: [
                { zone: 'b', npc: 'n2', hint: 'Busca a {giver} en el torneo de {b}. {n2} lo organiza.',
                    text: '¿Vienes con {giver}? Está calentando detrás del escenario, muert{o} de nervios. Ponte en primera fila, que te vea.' },
                { zone: 'b', needs: 't', hint: 'Anima a {giver} desde la grada de {b} con un pokemon de tipo {t}.',
                    text: 'Con tu {pokemon} en la grada... ¡he ganado! ¡He ganado mi primer torneo, {player}! Sin ti no habría llegado hasta aquí.' },
            ],
            outro: 'Entre aplausos, {giver} te regala el premio que más le gustaba del torneo.',
        },
    ],

    mascota: [
        {
            title: 'Se ha escapado',
            offer: 'Mi pokemon se ha escapado esta mañana. Es pequeño y muy curioso...\n\nAlguien lo vio camino de {a}. ¿Puedes ir a preguntar? Yo me quedo aquí por si vuelve.',
            steps: [
                { zone: 'a', npc: 'n1', hint: 'Pregunta en {a} si alguien ha visto al pokemon de {giver}.',
                    text: '¿Uno pequeño y curioso? Sí, pasó por aquí. Estuvo jugando con unos de tipo {t} y luego salió corriendo hacia {at}. Seguro que ya está en casa.' },
                { zone: 'at', hint: 'Vuelve a {at} a contarle a {giver} lo que sabes.',
                    text: '¡Ha vuelto! Estaba escondido detrás de casa, lleno de barro. ¡Gracias por buscarlo, {player}!' },
            ],
            outro: '{giver} abraza a su pokemon, que no para de mover la cola.',
        },
        {
            title: 'Una amistad nueva',
            offer: '¡{player}! Desde aquella escapada, mi pokemon está muy triste. Creo que echa de menos a sus amigos de tipo {t}.\n\n¿Le enseñarías uno de los tuyos?',
            steps: [
                { zone: 'at', needs: 't', hint: 'Enséñale al pokemon de {giver} uno de tipo {t} en {at}.',
                    text: '¡Mira cómo juegan con tu {pokemon}! Hacía días que no lo veía tan contento.' },
                { zone: 'a', npc: 'n1', needs: 'u', hint: 'Lleva un pokemon de tipo {u} a {n1}, en {a}: quiere ver si se lleva bien con los suyos.',
                    text: 'Mira, mira: tu {pokemon} y los míos ya son amigos. Dile a {giver} que puede venir a jugar cuando quiera.' },
            ],
            thanks: '¡{n1} dice que podemos ir a visitarle! Mi pokemon ha encontrado esto escarbando. Quédatelo.',
            outro: 'Desde entonces, {giver} y su pokemon van a {a} cada semana.',
        },
        {
            title: 'Hora de evolucionar',
            offer: '¡{player}! Mi pokemon brilla de una forma muy rara... ¡Creo que va a evolucionar!\n\n{n2} sabe mucho de esto y está en {b}. ¿Vienes conmigo?',
            steps: [
                { zone: 'b', npc: 'n2', hint: 'Ve a {b} a ver a {n2} con {giver}.',
                    text: 'Sí, está a punto. Le falta un empujón: tiene que ver a un pokemon de tipo {t} fuerte, para saber hasta dónde puede llegar.' },
                { zone: 'b', needs: 't', hint: 'Enséñale al pokemon de {giver} uno de tipo {t} fuerte, en {b}.',
                    text: '¡Está brillando! ¡Ha evolucionado, {player}! Mira qué grande se ha puesto...' },
            ],
            outro: '{giver} no deja de sonreír. «Él quería que te diera esto», te dice.',
        },
    ],

    cartero: [
        {
            title: 'Una carta importante',
            offer: '¡Por fin alguien con pokemon! Tengo que llevar esta carta a {n1}, en {a}, pero el camino está lleno de pokemon salvajes y yo no tengo ninguno.\n\n¿Me harías el favor?',
            steps: [
                { zone: 'a', npc: 'n1', hint: 'Lleva la carta de {giver} a {n1}, en {a}.',
                    text: '¿Una carta de {giver}? ¡Cuánto tiempo! Dile que le contestaré pronto, de verdad.' },
                { zone: 'at', hint: 'Vuelve a {at} y cuéntale a {giver} que la carta ha llegado.',
                    text: '¿Ha llegado? ¿Y le ha gustado? ¡Qué alegría! ¡Qué bien repartes, {player}!' },
            ],
            outro: '{giver} se pone a escribir otra carta en cuanto te das la vuelta.',
        },
        {
            title: 'Paquete frágil',
            offer: 'Esta vez es un paquete, y muy delicado. Va para {n2}, en {b}.\n\nPor el camino hay que cruzar {a}, y dicen que solo se pasa bien con un pokemon de tipo {t}. ¿Te atreves?',
            steps: [
                { zone: 'a', npc: 'none', needs: 't', hint: 'Cruza {a} con un pokemon de tipo {t} que te abra camino.',
                    text: 'Tu {pokemon} va delante, abriendo camino. El paquete llega sano y salvo al otro lado de {a}.' },
                { zone: 'b', npc: 'n2', hint: 'Entrega el paquete de {giver} a {n2}, en {b}.',
                    text: '¡Mi paquete! Y sin un rasguño. Dale las gracias a {giver} de mi parte... y a ti también.' },
            ],
            thanks: '(Al rato te llega una nota de {giver}) «¿Ha llegado entero? ¡Eres de fiar, {player}! Te dejo un regalo en la próxima carta.»',
            outro: 'Con la nota viene un pequeño paquete. Para ti, esta vez.',
        },
        {
            title: 'La entrega imposible',
            offer: '{player}, ¡me han ofrecido trabajo en Correos! Pero antes tengo que hacer una entrega imposible: un saco de cartas para la gente de {c}, adonde no llega nadie.\n\nNecesito a alguien con un pokemon de tipo {t} y otro de tipo {u}. ¿Me acompañas?',
            steps: [
                { zone: 'b', npc: 'none', needs: 't', hint: 'Acompaña a {giver}: en {b} hace falta un pokemon de tipo {t}.',
                    text: 'Tu {pokemon} abre el camino por {b}. {giver} va detrás, abrazado al saco de cartas.' },
                { zone: 'c', npc: 'none', needs: 'u', hint: 'Llega a {c} con un pokemon de tipo {u} y reparte el correo.',
                    text: 'Con tu {pokemon} delante llegáis por fin a {c}. La gente sale de sus casas: hay quien lleva años sin recibir una carta.' },
            ],
            thanks: '¡Entrega imposible completada! Mañana empiezo en Correos. Esto es para ti, {player}.',
            outro: 'Desde entonces, {giver} reparte el correo de toda la región con una sonrisa enorme.',
        },
    ],

    festival: [
        {
            title: 'Los farolillos',
            offer: 'Este año me toca organizar el festival de {at} y no llego a todo.\n\n¿Me ayudas? Necesito que {n1}, en {a}, nos preste sus farolillos.',
            steps: [
                { zone: 'a', npc: 'n1', hint: 'Pide a {n1}, en {a}, los farolillos para el festival de {giver}.',
                    text: 'Para el festival de {at}, lo que haga falta. Llévatelos con cuidado, que son de papel.' },
                { zone: 'at', hint: 'Lleva los farolillos a {giver}, en {at}.',
                    text: '¡Los farolillos! Ahora sí que parece una fiesta. ¡Gracias, {player}!' },
            ],
            outro: 'Esa noche {at} se llena de luces. Hasta los pokemon salvajes se acercan a mirar.',
        },
        {
            title: 'El desfile',
            offer: '¡El festival gustó tanto que este año habrá desfile de pokemon!\n\n¿Desfilarías con uno de tipo {t}? Y {n1} quiere uno de tipo {u} en {a}, para el cartel.',
            steps: [
                { zone: 'at', needs: 't', hint: 'Desfila con un pokemon de tipo {t} en {at}.',
                    text: '¡Qué desfile! Todo el mundo aplaude a tu {pokemon}.' },
                { zone: 'a', npc: 'n1', needs: 'u', hint: 'Lleva un pokemon de tipo {u} a {n1}, en {a}, para el cartel del festival.',
                    text: 'Quieto ahí, {pokemon}... ¡Perfecto! Este va a ser el mejor cartel de la historia.' },
            ],
            thanks: '¡El cartel ha quedado precioso! Toma, te lo has ganado.',
            outro: 'El cartel con tu {pokemon} acaba colgado en todas las tiendas de {home}.',
        },
        {
            title: 'La gran noche',
            offer: 'Este año el festival se hace en {b} y vendrá gente de toda la región.\n\nMe falta lo más importante: un espectáculo. ¿Lo harías tú, con un pokemon de tipo {t}?',
            steps: [
                { zone: 'b', npc: 'n2', hint: 'Habla con {n2}, en {b}, para preparar el escenario.',
                    text: 'El escenario está listo. Cuando quieras, sal a escena. ¡Y que no se te olvide saludar!' },
                { zone: 'b', needs: 't', hint: 'Haz el espectáculo del festival en {b} con un pokemon de tipo {t}.',
                    text: '¡Increíble! ¡Tu {pokemon} ha sido lo mejor de la noche! El año que viene repetimos, ¿eh?' },
            ],
            outro: 'Al terminar, {giver} te da el regalo que guardaba para la estrella del festival.',
        },
    ],

    investigacion: [
        {
            title: 'Las muestras',
            offer: 'Estoy estudiando a los pokemon de tipo {t} de {region}, pero no puedo salir del laboratorio.\n\n¿Me traerías unas muestras de {a}? {n1} te las dará.',
            steps: [
                { zone: 'a', npc: 'n1', hint: 'Recoge las muestras para {giver}: {n1} te espera en {a}.',
                    text: 'Toma, unas escamas que dejan los pokemon de tipo {t} por aquí. Que no se mojen.' },
                { zone: 'at', hint: 'Lleva las muestras a {giver}, en {at}.',
                    text: '¡Perfectas! Con esto ya puedo empezar el estudio. Gracias, {player}.' },
            ],
            outro: '{giver} se encierra a mirar las escamas con una lupa enorme.',
        },
        {
            title: 'Observación de campo',
            offer: 'El estudio va bien, pero necesito ver de cerca un pokemon de tipo {t} y otro de tipo {u}.\n\n¿Me ayudas? El segundo, mejor en {a}: allí {n1} lo tiene todo montado.',
            steps: [
                { zone: 'at', needs: 't', hint: 'Enséñale a {giver} un pokemon de tipo {t} en {at}.',
                    text: 'Fascinante... Tu {pokemon} reacciona justo como esperaba.' },
                { zone: 'a', npc: 'n1', needs: 'u', hint: 'Lleva un pokemon de tipo {u} a {a}, donde {n1} tiene los aparatos de {giver}.',
                    text: 'Quieto, {pokemon}, que mido... ¡Listo! {giver} va a estar contentísim{o} con estos datos.' },
            ],
            thanks: '¡Tengo datos para un año entero! Toma, me sobraba esto del laboratorio.',
            outro: '{giver} publica su primer artículo, y tu {pokemon} sale en la portada.',
        },
        {
            title: 'El descubrimiento',
            offer: '¡{player}! He encontrado algo en {b}: unas marcas que solo dejan los pokemon de tipo {t}, y son muy antiguas.\n\n¿Vienes a comprobarlo? {n2} nos espera allí.',
            steps: [
                { zone: 'b', npc: 'n2', hint: 'Reúnete con {giver} y {n2} en {b}.',
                    text: '{giver} no exagera: estas marcas son antiguas, muy antiguas. Si un pokemon de tipo {t} las reconoce, tendremos la prueba.' },
                { zone: 'b', needs: 't', hint: 'Lleva un pokemon de tipo {t} a las marcas de {b}.',
                    text: '¡Tu {pokemon} las reconoce! ¡Es la prueba! Esto va a salir en todas las revistas, {player}.' },
            ],
            outro: '{giver} pone tu nombre junto al suyo en el estudio y te regala algo de su colección.',
        },
    ],

    rivalidad: [
        {
            title: 'Conoce a tu rival',
            offer: 'Hay alguien en {a}, {n1}, que siempre me gana. Siempre.\n\n¿Podrías ir a ver qué pokemon usa? Yo no me atrevo a preguntar.',
            steps: [
                { zone: 'a', npc: 'n1', hint: 'Averigua en {a} qué pokemon usa {n1}, el rival de {giver}.',
                    text: '¿Te manda {giver}? Ja. Dile que uso pokemon de tipo {t}, y que no tengo nada que esconder.' },
                { zone: 'at', hint: 'Vuelve a {at} y cuéntale a {giver} lo que has averiguado.',
                    text: '¿De tipo {t}? ¡Ya sé lo que tengo que hacer! Gracias, {player}.' },
            ],
            outro: '{giver} ya está repasando una tabla de tipos, con cara de concentración.',
        },
        {
            title: 'Entrenamiento',
            offer: 'He estado entrenando, pero contra los de tipo {t} me sigue costando.\n\n¿Me dejas practicar contra uno de tipo {u}? Y luego lleva uno de tipo {t} a {a}: quiero que {n1} vea que ya no le tengo miedo.',
            steps: [
                { zone: 'at', needs: 'u', hint: 'Deja que {giver} practique contra un pokemon de tipo {u} en {at}.',
                    text: 'Otra vez... ¡Otra vez! ¡Así, así! Gracias, {pokemon}, eres un buen sparring.' },
                { zone: 'a', npc: 'n1', needs: 't', hint: 'Lleva un pokemon de tipo {t} a {a} y díselo a {n1}.',
                    text: 'Así que {giver} ya no se esconde... Bien. Dile que la próxima vez va en serio.' },
            ],
            thanks: '¿Eso ha dicho? ¡Pues que se prepare! Toma, para tu equipo.',
            outro: '{giver} entrena hasta que se hace de noche.',
        },
        {
            title: 'El combate',
            offer: 'Ha llegado el día: {n1} y yo vamos a combatir en {b}, delante de todo el mundo.\n\n¿Serías el árbitro? Necesitamos a alguien imparcial... con un pokemon de tipo {t}, por si acaso.',
            steps: [
                { zone: 'b', npc: 'n1', hint: 'Busca a {n1} en {b} antes del combate.',
                    text: 'Llevo años esperando este combate. Que gane el mejor.' },
                { zone: 'b', needs: 't', hint: 'Arbitra el combate en {b} con un pokemon de tipo {t} a tu lado.',
                    text: '¡He ganado! ¡Por fin! Y {n1} me ha dado la mano... Creo que ahora somos amigos.' },
            ],
            outro: 'Los dos te dan algo entre risas: «Por el arbitraje más justo de {region}».',
        },
    ],
};

/** Lo que dice quien te pidió el último capítulo de una región si te da una página del diario de A. */
export const PAGE_HANDOVER = '¡Ah, una cosa más! Esto lleva años en mi casa y creo que es para ti: una hoja vieja, firmada con una «A.». Dicen que la dejó una exploradora que pasó por {region} hace mucho.';

/** Lía, la fotógrafa: un reportaje por región (tres fotos de tres tipos en tres zonas). */
export const REPORTAGE = {
    giver: { name: 'Fotógrafa Lía', sprite: 'backpackerf' },
    title: 'Reportaje en {region}',
    minBadges: 1,
    offer: 'Hola, {player}. Soy Lía, fotógrafa. Estoy haciendo un reportaje sobre los pokemon de {region}.\n\n¿Me ayudas? Necesito tres fotos: uno de tipo {t} en {a}, otro de tipo {u} en {b} y otro de tipo {v} en {c}.',
    offerAgain: '¡{player}! ¡Otra vez nos cruzamos! Ahora mi reportaje es sobre {region}.\n\nYa sabes cómo va: uno de tipo {t} en {a}, otro de tipo {u} en {b} y otro de tipo {v} en {c}.',
    steps: [
        { zone: 'a', needs: 't', hint: 'Lía quiere una foto de un pokemon de tipo {t} en {a}.', text: '¡Clic! Tu {pokemon} en {a}... ¡perfecto!' },
        { zone: 'b', needs: 'u', hint: 'Ahora, uno de tipo {u} en {b}.', text: 'Con esta luz... ¡Clic! Esta va a la portada, seguro.' },
        { zone: 'c', needs: 'v', hint: 'Por último, uno de tipo {v} en {c}.', text: '¡Clic! Reportaje terminado. ¡Gracias, {player}!' },
    ],
    outro: 'Lía te enseña las fotos en su cámara. Tu equipo sale genial en todas.',
    money: 1000,
    items: [['great-ball', 3]],
};

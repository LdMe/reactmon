/**
 * Encargos: pequeñas historias sin combates. Alguien te pide algo en una zona (offer) y lo vas haciendo
 * paso a paso: ir a otra zona a hablar con alguien o enseñarle un pokemon de cierto tipo. Ver src/errands.js.
 *
 * Personajes recurrentes: varios encargos del mismo personaje en orden (`after`), cada uno más avanzado
 * en la región (`minBadges`: medallas de la región para que te lo pida). Así su historia avanza contigo.
 * `series`: los de un mismo personaje en varias regiones; si ya hiciste alguno, te saluda con `offerAgain`.
 *
 * Cada encargo: id, zone (donde te lo piden), giver { name, sprite }, title, offer, steps, outro, rewards.
 * Cada paso: zone, npc (con quién hablas; si no, quien te lo pidió), hint (lo que pone el Diario),
 * text (lo que te dicen al hacerlo) y needs { types } (tienes que llevar en el equipo un pokemon de alguno).
 * En los textos: {player} y {pokemon} (el de tu equipo que lo cumple).
 * Los premios (dinero y objetos) se adaptan al acto de la región (ver actRewards en src/regions.js).
 */

const TINO = { name: 'Tino', sprite: 'pokekid' };
const LIA = { name: 'Fotógrafa Lía', sprite: 'backpackerf' };
const SAUL = { name: 'Novicio Saúl', sprite: 'sage' };
const BRISA = { name: 'Capitana Brisa', sprite: 'sailor' };

export const ERRANDS = [
    // --- Auria: Tino y su Magikarp ------------------------------------------------------------
    {
        id: 'tino-1', zone: 'Llanuras Doradas', minBadges: 0, giver: TINO, title: 'El cebo del tío Ramón',
        offer: '¡Eh! ¿Tú también eres entrenador? Yo tengo un Magikarp. Todos se ríen de él, pero va a ser el más fuerte, ya verás. Mi tío Ramón pesca en la Costa Espumosa y dice que tiene un truco para entrenarlos. ¿Le pedirías que me lo cuente? Yo no puedo ir tan lejos solo.',
        steps: [
            {
                zone: 'Costa Espumosa', npc: { name: 'Pescador Ramón', sprite: 'fisherman' }, hint: 'Habla con el tío de Tino, el pescador Ramón, en la Costa Espumosa.',
                text: '¿Te manda mi sobrino? Ese chico... Dile que el truco es la paciencia: un Magikarp no se rinde nunca, y él tampoco debería. Y llévale este cebo de mi parte.',
            },
            {
                zone: 'Llanuras Doradas', hint: 'Vuelve con Tino a las Llanuras Doradas.',
                text: '¿Paciencia? ¿Ese es el truco? ...Vale. Puedo tener paciencia. ¡Mucha! ¡Gracias, {player}!',
            },
        ],
        outro: 'Tino se va corriendo a entrenar con su Magikarp, que salta en su cubo como si lo hubiera entendido todo.',
        rewards: { money: 600, items: [{ item: 'great-ball', quantity: 3 }] },
    },
    {
        id: 'tino-2', after: 'tino-1', zone: 'Metrópolis Luminosa', minBadges: 3, giver: TINO, title: 'Un ejemplo para Magikarp',
        offer: '¡{player}! He venido a la ciudad a entrenar. Pero Magikarp está triste: aquí todos los pokemon son muy fuertes y él solo sabe salpicar. ¿Y si le enseñas uno de agua de verdad? A lo mejor se anima.',
        steps: [
            {
                zone: 'Metrópolis Luminosa', needs: { types: ['water'] }, hint: 'Enséñale a Tino un pokemon de tipo Agua en la Metrópolis Luminosa.',
                text: '¡Mira, mira! ¡Magikarp no para de saltar al ver a tu {pokemon}! Creo que quiere ser como él. ¡Gracias!',
            },
        ],
        outro: 'Tino te da algo que encontró en la fuente de la plaza. «Para que tu {pokemon} sea aún más fuerte».',
        rewards: { money: 1200, items: [{ item: 'mystic-water', quantity: 1 }] },
    },
    {
        id: 'tino-3', after: 'tino-2', zone: 'Bahía Coralina', minBadges: 5, giver: TINO, title: 'Lo que pasó en la bahía',
        offer: '¡{player}! ¡No te lo vas a creer! ¡Magikarp ha EVOLUCIONADO! ¡Es un Gyarados enorme! Nos vamos a los Picos Neblinosos a entrenar en serio. ¿Vienes a vernos allí arriba?',
        steps: [
            {
                zone: 'Picos Neblinosos', hint: 'Sube a ver a Tino y su Gyarados a los Picos Neblinosos.',
                text: 'Ya era hora, {player}. ¿Ves a Gyarados? Todos se reían de Magikarp... Ahora nadie se ríe. Gracias por no reírte tú nunca.',
            },
        ],
        outro: 'Tino te enseña una escama brillante que se le cayó a Gyarados al evolucionar. «Quédatela. Tú nos ayudaste a llegar aquí».',
        rewards: { money: 2500, items: [{ item: 'dragon-scale', quantity: 1 }, { item: 'expert-belt', quantity: 1 }] },
    },

    // --- Brumaria: el novicio Saúl ------------------------------------------------------------
    {
        id: 'saul-1', zone: 'Arrozales de Niebla', minBadges: 1, giver: SAUL, title: 'El farolillo apagado',
        offer: 'Disculpa... Soy novicio en el Templo de las Campanas. Me mandaron a encender este farolillo en Villa Farolillos, pero con la niebla me he perdido tres veces. ¿Me harías el favor de llevarlo tú?',
        steps: [
            {
                zone: 'Villa Farolillos', npc: { name: 'Farolera Aiko', sprite: 'maid' }, hint: 'Lleva el farolillo de Saúl a Villa Farolillos.',
                text: '¿Un farolillo del templo? Hacía años que no nos mandaban uno. Lo colgaré en la puerta principal. Dile al novicio que la villa se lo agradece.',
            },
            {
                zone: 'Arrozales de Niebla', hint: 'Cuéntale a Saúl, en los Arrozales de Niebla, que el farolillo ya está en su sitio.',
                text: '¿Ya está colgado? Qué alivio... Los maestros dicen que perderse también es aprender. Yo creo que hoy he aprendido muchísimo.',
            },
        ],
        outro: 'Saúl junta las manos y hace una reverencia. «Que la niebla te deje ver siempre el camino».',
        rewards: { money: 800, items: [{ item: 'incense', quantity: 1 }] },
    },
    {
        id: 'saul-2', after: 'saul-1', zone: 'Cascadas Rugientes', minBadges: 4, giver: SAUL, title: 'Meditar junto a la cascada',
        offer: 'Otra vez tú. Me alegro. Estoy intentando meditar junto a la cascada, pero el ruido no me deja. Dicen que un pokemon psíquico puede calmar la mente de quien tiene al lado. ¿Me dejarías probar con el tuyo?',
        steps: [
            {
                zone: 'Cascadas Rugientes', needs: { types: ['psychic'] }, hint: 'Acompaña a Saúl con un pokemon de tipo Psíquico en las Cascadas Rugientes.',
                text: '...Ya no oigo la cascada. Solo mi respiración. Y la de tu {pokemon}. Gracias, {player}. Creo que por fin lo entiendo.',
            },
        ],
        outro: 'Saúl abre los ojos más sereno que nunca. «Los maestros dicen que en la Cumbre del Dragón Dormido se aprende lo último. Allí te espero».',
        rewards: { money: 1600, items: [{ item: 'twisted-spoon', quantity: 1 }] },
    },
    {
        id: 'saul-3', after: 'saul-2', zone: 'Puerto Faro', minBadges: 6, giver: SAUL, title: 'La última lección',
        offer: 'He bajado al puerto a despedirme del mar antes de subir a la cumbre. Me gustaría que estuvieras allí arriba conmigo. ¿Subirás?',
        steps: [
            {
                zone: 'Cumbre del Dragón Dormido', hint: 'Reúnete con Saúl en la Cumbre del Dragón Dormido.',
                text: 'Desde aquí se ve toda Brumaria. Los maestros me han dicho que ya no soy novicio. Que lo último que había que aprender era a dejar que otros te ayuden. Tú me lo enseñaste.',
            },
        ],
        outro: 'Saúl te regala la campanilla que llevaba al cuello desde que entró en el templo.',
        rewards: { money: 3000, items: [{ item: 'soothe-bell', quantity: 1 }, { item: 'leftovers', quantity: 1 }] },
    },

    // --- Coralia: la capitana Brisa -------------------------------------------------------------
    {
        id: 'brisa-1', zone: 'Costa Caracola', minBadges: 0, giver: BRISA, title: 'Correo entre islas',
        offer: '¡Ah del muelle! Soy la capitana Brisa. Mi barco lleva el correo entre islas, pero el motor ha dicho basta. ¿Llevarías este saco de cartas a Isla Palmera? Eso sí: sin barco, solo se llega con un pokemon que nade.',
        steps: [
            {
                zone: 'Isla Palmera', needs: { types: ['water'] }, npc: { name: 'Cartero Iñaki', sprite: 'swimmer' }, hint: 'Lleva el correo de Brisa a Isla Palmera con un pokemon de tipo Agua que te lleve nadando.',
                text: '¿Has venido nadando con tu {pokemon}? ¡Qué valor! Llevábamos una semana sin cartas. Dale las gracias a la capitana de parte de toda la isla.',
            },
        ],
        outro: 'Brisa se ríe cuando se lo cuentas. «¡Tienes madera de marinero! Si arreglo el barco, te debo un viaje».',
        rewards: { money: 700, items: [{ item: 'super-potion', quantity: 3 }] },
    },
    {
        id: 'brisa-2', after: 'brisa-1', zone: 'Ciudad Dinamo', minBadges: 2, giver: BRISA, title: 'Un motor sin chispa',
        offer: '¡Mira quién está aquí! He traído el motor del barco a Ciudad Dinamo, pero los mecánicos dicen que le falta chispa. Literalmente. ¿Tienes algún pokemon eléctrico que le dé un empujón?',
        steps: [
            {
                zone: 'Ciudad Dinamo', needs: { types: ['electric'] }, hint: 'Arranca el motor de Brisa con un pokemon de tipo Eléctrico en Ciudad Dinamo.',
                text: '¡Brrrrum! ¡Ha arrancado! ¡Tu {pokemon} vale más que todos los mecánicos de la ciudad juntos!',
            },
        ],
        outro: 'El barco de Brisa vuelve a navegar. «Cuando llegues a las Islas Gemelas, búscame en el muelle. Tengo algo que enseñarte».',
        rewards: { money: 1300, items: [{ item: 'magnet', quantity: 1 }] },
    },
    {
        id: 'brisa-3', after: 'brisa-2', zone: 'Acantilados Plumilla', minBadges: 5, giver: BRISA, title: 'El mapa de la capitana',
        offer: '¡{player}! He encontrado algo en un naufragio cerca de los acantilados: un mapa viejo que marca un punto entre las Islas Gemelas. ¿Me acompañas a ver qué hay?',
        steps: [
            {
                zone: 'Islas Gemelas', hint: 'Busca a la capitana Brisa en el muelle de las Islas Gemelas.',
                text: 'Aquí era. Mira: un cofre, y dentro, conchas y una escama que brilla con todos los colores. El mapa estaba firmado con una sola letra: «A». ¿Te suena de algo?',
            },
        ],
        outro: 'Brisa insiste en que te quedes con lo que había en el cofre. «Yo ya tengo mi barco. Además, creo que esa letra es más asunto tuyo que mío».',
        rewards: { money: 2800, items: [{ item: 'prism-scale', quantity: 1 }, { item: 'max-elixir', quantity: 2 }] },
    },

    // --- La fotógrafa Lía, en todas las regiones ---------------------------------------------------
    {
        id: 'lia-auria', series: 'lia', zone: 'Bosque Susurrante', minBadges: 1, giver: LIA, title: 'Reportaje en Auria',
        offer: '¡Hola! Soy Lía, fotógrafa. Estoy haciendo un reportaje sobre los pokemon de Auria en su sitio, pero los salvajes se me escapan. ¿Me dejas fotografiar a los tuyos en unos cuantos lugares?',
        offerAgain: '¡{player}! ¡Otra vez nos cruzamos! Ahora el reportaje es de Auria. ¿Me ayudas como la otra vez?',
        steps: [
            { zone: 'Bosque Susurrante', needs: { types: ['bug', 'grass'] }, hint: 'Lía quiere una foto de un pokemon de tipo Bicho o Planta en el Bosque Susurrante.', text: '¡Clic! Tu {pokemon} entre los árboles... ¡perfecto!' },
            { zone: 'Costa Espumosa', needs: { types: ['water'] }, hint: 'Ahora, uno de tipo Agua en la Costa Espumosa.', text: 'Con las olas detrás... ¡Clic! Esta va a la portada, seguro.' },
            { zone: 'Gruta Cristalina', needs: { types: ['rock', 'ground'] }, hint: 'Por último, uno de tipo Roca o Tierra en la Gruta Cristalina.', text: 'Con los cristales brillando... ¡Clic! Reportaje terminado. ¡Gracias!' },
        ],
        outro: 'Lía te enseña las fotos en su cámara. Tu equipo sale genial en todas.',
        rewards: { money: 1500, items: [{ item: 'silk-scarf', quantity: 1 }] },
    },
    {
        id: 'lia-brumaria', series: 'lia', zone: 'Senda de los Cerezos', minBadges: 0, giver: LIA, title: 'Reportaje en Brumaria',
        offer: '¡Hola! Soy Lía, fotógrafa. Estoy haciendo un reportaje sobre los pokemon de Brumaria en su sitio, pero los salvajes se me escapan. ¿Me dejas fotografiar a los tuyos en unos cuantos lugares?',
        offerAgain: '¡{player}! ¡Otra vez nos cruzamos! Ahora el reportaje es de Brumaria. ¿Me ayudas como la otra vez?',
        steps: [
            { zone: 'Senda de los Cerezos', needs: { types: ['grass', 'fairy', 'normal'] }, hint: 'Lía quiere una foto de un pokemon de tipo Planta, Hada o Normal en la Senda de los Cerezos.', text: 'Con los pétalos cayendo... ¡Clic! Precioso.' },
            { zone: 'Villa Farolillos', needs: { types: ['ghost', 'dark', 'fire'] }, hint: 'Ahora, uno de tipo Fantasma, Siniestro o Fuego en Villa Farolillos.', text: 'Entre farolillos y sombras... ¡Clic! Da hasta un poco de miedo.' },
            { zone: 'Lago Escarcha', needs: { types: ['ice', 'water'] }, hint: 'Por último, uno de tipo Hielo o Agua en el Lago Escarcha.', text: 'Con el lago helado detrás... ¡Clic! Reportaje terminado. ¡Gracias!' },
        ],
        outro: 'Lía te enseña las fotos en su cámara. Tu equipo sale genial en todas.',
        rewards: { money: 1500, items: [{ item: 'spell-tag', quantity: 1 }] },
    },
    {
        id: 'lia-coralia', series: 'lia', zone: 'Isla Palmera', minBadges: 1, giver: LIA, title: 'Reportaje en Coralia',
        offer: '¡Hola! Soy Lía, fotógrafa. Estoy haciendo un reportaje sobre los pokemon de Coralia en su sitio, pero los salvajes se me escapan. ¿Me dejas fotografiar a los tuyos en unos cuantos lugares?',
        offerAgain: '¡{player}! ¡Otra vez nos cruzamos! Ahora el reportaje es de Coralia. ¿Me ayudas como la otra vez?',
        steps: [
            { zone: 'Isla Palmera', needs: { types: ['water', 'grass'] }, hint: 'Lía quiere una foto de un pokemon de tipo Agua o Planta en Isla Palmera.', text: 'Bajo las palmeras... ¡Clic! Parece una postal.' },
            { zone: 'Volcán Ceniza', needs: { types: ['fire', 'ground', 'rock'] }, hint: 'Ahora, uno de tipo Fuego, Tierra o Roca en el Volcán Ceniza.', text: 'Con el humo del volcán... ¡Clic! Qué fuerza transmite.' },
            { zone: 'Acantilados Plumilla', needs: { types: ['flying'] }, hint: 'Por último, uno de tipo Volador en los Acantilados Plumilla.', text: 'Con el viento y el mar... ¡Clic! Reportaje terminado. ¡Gracias!' },
        ],
        outro: 'Lía te enseña las fotos en su cámara. Tu equipo sale genial en todas.',
        rewards: { money: 1500, items: [{ item: 'sharp-beak', quantity: 1 }] },
    },
];

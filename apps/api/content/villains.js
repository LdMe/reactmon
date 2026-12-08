/**
 * Organización villana: Equipo Ocaso. Aparece en varias zonas (capítulos); en cada una hay que vencer
 * a sus miembros en orden. Mientras el capítulo de una zona no está terminado, su gimnasio está cerrado
 * (blocksGym). Cada paso: entrenador, equipo [especie, nivel] y lo que dice al empezar y al perder.
 * `taunt`: lo que dicen si te ganan. `story`: lo que pasa en la zona (aviso del mapa); `outro`: al terminar.
 *
 * Se puede empezar por cualquier región, así que lo que dicen puede depender de lo que ya hayas vivido: en vez de
 * un texto, { first, met, umbra } (ver src/villains.js):
 *   first  la primera vez que te cruzas con el Equipo Ocaso (o si no hace falta distinguir)
 *   met    si ya les has vencido en otra región
 *   umbra  si ya derrotaste a Umbra en los Picos Neblinosos
 * Si falta la que toca, vale la anterior (umbra → met → first).
 */

export const VILLAIN_TEAM = { name: 'Equipo Ocaso', boss: 'Umbra' };

const step = (trainer, team, before, after) => ({ trainer, team, before, after });

export const VILLAIN_CHAPTERS = [
    {
        id: 'gen1-bosque', zone: 'Bosque Susurrante', minBadges: 1, blocksGym: true,
        title: 'Redes en el bosque',
        story: 'El Equipo Ocaso está atrapando Butterfree y Beedrill para venderlos. La líder Hiedra no acepta retos mientras el bosque esté en peligro.',
        taunt: '¡Ja! Vuelve a casa, que el bosque ahora es nuestro.',
        steps: [
            step('Recluta de Ocaso', [['zubat', 12], ['weedle', 13]], {
                first: '¿Un crío con un pokemon? Fuera de aquí, esto es asunto del Equipo Ocaso.',
                met: '¿Tú? ¿El que nos ha estado fastidiando en otras regiones? Esto es Auria, la casa de Umbra. Aquí no vas a tener tanta suerte.',
            }, '¡Ay! Vale, vale, ya me voy...'),
            step('Recluta de Ocaso', [['ekans', 13], ['rattata', 13]], 'No pasarás de aquí. Las órdenes son claras.', 'Esto... no estaba en las órdenes.'),
            step('Grajo, administrador de Ocaso', [['zubat', 14], ['koffing', 14], ['raticate', 15]],
                {
                    first: 'Así que tú eres quien molesta a mis reclutas. Soy Grajo, y el Equipo Ocaso no deja cabos sueltos.',
                    met: 'Así que tú eres quien desbarató nuestros planes fuera de Auria. Soy Grajo. Aquí, en casa, el Equipo Ocaso no deja cabos sueltos.',
                },
                'Nos retiramos... por ahora. Esto no ha terminado, entrenador.'),
        ],
        outro: 'El Equipo Ocaso abandona el bosque y los pokemon salen de las redes. Hiedra vuelve a aceptar retos en su gimnasio.',
        rewards: { money: 1200, items: [{ item: 'great-ball', quantity: 5 }, { item: 'tm-toxic', quantity: 1 }] },
    },
    {
        id: 'gen1-metropolis', zone: 'Metrópolis Luminosa', minBadges: 3, blocksGym: true,
        title: 'Apagón en la ciudad',
        story: 'El Equipo Ocaso ha tomado la central eléctrica y la Metrópolis se está quedando a oscuras. Voltio no puede abrir su gimnasio sin luz.',
        taunt: 'Sin luz no hay héroes. Vuelve a intentarlo a oscuras.',
        steps: [
            step('Recluta de Ocaso', [['koffing', 22], ['grimer', 22]], 'La central es nuestra. ¿Vienes a apagar la luz tú también?', '¡Me has dejado a oscuras!'),
            step('Científica de Ocaso', [['voltorb', 23], ['magnemite', 23], ['porygon', 24]], 'Con esta energía, nuestras máquinas lo cambiarán todo. No lo vas a impedir.', 'Mis cálculos... era imposible.'),
            step('Cobalto, administrador de Ocaso', [['koffing', 25], ['raticate', 25], ['magneton', 26]],
                'Grajo me habló de ti. Yo no soy tan blando. ¡Prepárate!',
                'Llevaos lo que podáis, nos vamos. Umbra no va a estar contento...'),
        ],
        outro: 'La central vuelve a funcionar y la Metrópolis se ilumina otra vez. Voltio abre las puertas de su gimnasio.',
        rewards: { money: 2200, items: [{ item: 'tm-thunder-wave', quantity: 1 }, { item: 'ultra-ball', quantity: 3 }] },
    },
    {
        id: 'gen1-gruta', zone: 'Gruta Cristalina', minBadges: 4, blocksGym: true,
        title: 'Excavaciones ilegales',
        story: 'El Equipo Ocaso excava en busca de fósiles y está derrumbando la gruta. Cuarzo ha cerrado su gimnasio para vigilar los túneles.',
        taunt: 'Cuidado con los derrumbes... sobre todo con los que provocamos nosotros.',
        steps: [
            step('Recluta de Ocaso', [['zubat', 27], ['geodude', 28]], '¡Aquí no se mira! Estamos... haciendo obras.', 'Vale, igual sí era una obra ilegal.'),
            step('Recluta de Ocaso', [['sandshrew', 28], ['ekans', 28]], 'Los fósiles valen una fortuna. Y tú estás en medio.', 'La fortuna tendrá que esperar...'),
            step('Sílex, administradora de Ocaso', [['golbat', 29], ['graveler', 29], ['arbok', 30]],
                'Debajo de esta gruta hay pokemon de hace millones de años. Umbra los quiere, y yo se los daré.',
                'Te has ganado mi respeto. Pero Umbra no se detendrá por ti.'),
        ],
        outro: 'Los túneles quedan a salvo y los fósiles, en su sitio. Cuarzo vuelve a su gimnasio.',
        rewards: { money: 2800, items: [{ item: 'revive', quantity: 2 }, { item: 'focus-sash', quantity: 1 }, { item: 'tm-rock-slide', quantity: 1 }] },
    },
    {
        id: 'gen1-bahia', zone: 'Bahía Coralina', minBadges: 5, blocksGym: true,
        title: 'Redes en los arrecifes',
        story: 'Barcos del Equipo Ocaso están cazando Lapras en los arrecifes. Coral ha salido a buscarlos y su gimnasio está vacío.',
        taunt: 'El mar es muy grande y tú, muy pequeño.',
        steps: [
            step('Marinero de Ocaso', [['tentacool', 32], ['golbat', 32]], '¡Este barco es del Equipo Ocaso! Nadie sube sin permiso.', '¡Hombre al agua! Bueno, pokemon al agua.'),
            step('Recluta de Ocaso', [['seel', 33], ['arbok', 33]], 'Un Lapras vale más que tu sueldo de toda la vida.', 'Vale, vale, soltamos las redes...'),
            step('Marga, administradora de Ocaso', [['tentacruel', 34], ['golbat', 34], ['weezing', 35]],
                'Grajo, Cobalto, Sílex... todos han caído contigo. Yo no soy como ellos.',
                'Está bien. Pero escucha: Umbra ya va hacia las cumbres. A los Picos Neblinosos.'),
        ],
        outro: 'Los Lapras vuelven a nadar libres por los arrecifes. Coral regresa a su gimnasio con una sonrisa.',
        rewards: { money: 3500, items: [{ item: 'tm-sludge-bomb', quantity: 1 }, { item: 'ultra-ball', quantity: 5 }] },
    },
    {
        id: 'gen1-picos', zone: 'Picos Neblinosos', minBadges: 7, blocksGym: true,
        title: 'Tormenta en las cumbres',
        story: 'Umbra, el jefe del Equipo Ocaso, ha subido a los Picos con una máquina para atraer a las aves legendarias. Cima ha cerrado su gimnasio para vigilar las cumbres.',
        taunt: 'Nadie detiene al Equipo Ocaso. Y tú no eres nadie.',
        steps: [
            step('Recluta de élite de Ocaso', [['arbok', 42], ['muk', 42], ['golbat', 43]], 'Hasta aquí has llegado. El jefe no quiere interrupciones.', 'El jefe... no me lo va a perdonar.'),
            step('Cobalto, administrador de Ocaso', [['magneton', 43], ['electrode', 43], ['weezing', 44]], 'Otra vez tú. Esta máquina atraerá a las aves, y tú no vas a apagarla como la central.', 'La máquina... ¡se ha apagado! Umbra, lo siento.'),
            step('Umbra, jefe de Ocaso', [['persian', 44], ['nidoking', 45], ['gengar', 45], ['rhydon', 46]],
                {
                    first: 'Así que tú eres el entrenador que ha desmontado mi organización pieza a pieza. Las aves de estas cumbres serán mías. Y tú vas a mirar.',
                    met: 'Así que tú eres el entrenador que ha desmontado mi organización pieza a pieza, y no solo en Auria. Las aves de estas cumbres serán mías. Y tú vas a mirar.',
                },
                'Imposible... Has ganado esta vez. Pero las aves son solo el principio. Lo que duerme en el Santuario Arcano despertará, y estaré allí cuando lo haga.'),
        ],
        outro: 'Umbra desaparece entre la niebla y el Equipo Ocaso se disuelve. Las cumbres vuelven a estar en calma. Cima te espera en su gimnasio... y más allá, la Liga.',
        rewards: { money: 5000, items: [{ item: 'tm-shadow-ball', quantity: 1 }, { item: 'expert-belt', quantity: 1 }, { item: 'ultra-ball', quantity: 10 }] },
    },
    {
        // Post-juego: Umbra vuelve en el Santuario (solo campeones). Al echarle despiertan las leyendas.
        id: 'gen1-santuario', zone: 'Santuario Arcano', minBadges: 8, blocksGym: false,
        title: 'Lo que duerme en el Santuario',
        story: 'Umbra ha vuelto con lo que queda del Equipo Ocaso. Quiere despertar al pokemon que duerme bajo las ruinas del Santuario y controlarlo.',
        taunt: 'El Santuario es mío. Vuelve cuando seas algo más que un campeón.',
        steps: [
            step('Sílex, exadministradora de Ocaso', [['golem', 58], ['kabutops', 59], ['omastar', 59], ['aerodactyl', 60]],
                'Pensé que con la Liga te olvidarías de nosotros. Umbra no se olvida de nada.',
                'Tenías que ser tú... Umbra está en la cámara del fondo. Ten cuidado: esa cosa no es un pokemon cualquiera.'),
            step('Marga, exadministradora de Ocaso', [['tentacruel', 59], ['cloyster', 60], ['dewgong', 60], ['gyarados', 61]],
                'Las aves fueron solo una prueba. Lo de aquí abajo es de verdad.',
                'Vale. Me rindo. Pero no podrás detener lo que ya ha empezado.'),
            step('Umbra, jefe de Ocaso', [['persian', 62], ['kangaskhan', 63], ['nidoking', 63], ['gengar', 64], ['rhydon', 65]],
                'Campeón, ¿eh? Mejor. Así sabrás lo que se siente al perderlo todo. Cuando esta cámara se abra, ni la Liga podrá pararme.',
                'No... La máquina... ¡Se ha sobrecargado! ¡Corre!'),
        ],
        outro: 'La máquina de Umbra estalla y él huye para siempre. Entre los restos queda una Master Ball sin usar. En el mapa de la máquina brillan tres puntos: la Bahía Coralina, la Metrópolis Luminosa y el Cañón Escarpado. Algo ha despertado en ellos.',
        rewards: { money: 8000, items: [{ item: 'master-ball', quantity: 1 }, { item: 'ultra-ball', quantity: 10 }] },
    },

    // --- Brumaria: lo que queda del Equipo Ocaso busca a las bestias legendarias ---------------------
    {
        id: 'gen2-arrozales', zone: 'Arrozales de Niebla', minBadges: 1, blocksGym: true,
        title: 'Niebla en los arrozales',
        story: 'Unos tipos de uniforme oscuro han cortado el agua de los arrozales para buscar algo bajo el barro. Seda no abre su gimnasio mientras los pokemon de la zona sufren.',
        taunt: 'En la niebla nadie te oye perder. Vuelve a casa.',
        steps: [
            step('Recluta de Ocaso', [['spinarak', 12], ['hoothoot', 13]], {
                first: '¿Y tú quién eres? Somos el Equipo Ocaso, y desde hoy los arrozales son nuestros. Bueno, y Brumaria entera.',
                met: '¿Ocaso? Pensabas que nos habíamos ido, ¿eh? Ahora mandamos en Brumaria.',
            }, 'Vale, vale... Esto no se lo cuento a Cierzo.'),
            step('Recluta de Ocaso', [['wooper', 13], ['murkrow', 13]], 'Los arrozales están cerrados. Órdenes de arriba.', 'Me has dejado más embarrado que los arrozales...'),
            step('Cierzo, administrador de Ocaso', [['murkrow', 14], ['houndour', 14], ['gligar', 15]],
                {
                    first: 'Soy Cierzo. Mientras Umbra mueve los hilos desde Auria, Brumaria es cosa mía. Bajo esta tierra duerme algo que nos hará invencibles.',
                    met: 'Soy Cierzo. Ya sé lo que les hiciste a los nuestros fuera de aquí. Pero esto es Brumaria, y bajo esta tierra duerme algo que nos hará invencibles.',
                    umbra: 'Soy Cierzo. Umbra cayó, pero sus planes no. Bajo esta tierra duerme algo que nos devolverá el poder.',
                },
                'Tsk. Esto solo era el principio. Nébula no será tan amable.'),
        ],
        outro: 'El agua vuelve a los arrozales y los pokemon regresan a sus terrazas. Seda vuelve a abrir su gimnasio.',
        rewards: { money: 1200, items: [{ item: 'great-ball', quantity: 5 }, { item: 'tm-toxic', quantity: 1 }] },
    },
    {
        id: 'gen2-faro', zone: 'Puerto Faro', minBadges: 5, blocksGym: true,
        title: 'El faro apagado',
        story: 'El Equipo Ocaso ha apagado el faro para que los barcos no lleguen al puerto. Yunque no deja el faro solo ni para abrir su gimnasio.',
        taunt: 'A oscuras todos los barcos se hunden. Tú también.',
        steps: [
            step('Recluta de Ocaso', [['qwilfish', 32], ['remoraid', 32]], 'Sin faro no hay barcos, y sin barcos el puerto es nuestro.', '¡Ay! ¡Que alguien encienda la luz!'),
            step('Científica de Ocaso', [['elekid', 33], ['pineco', 33], ['porygon2', 34]], 'Con la energía del faro podemos localizar a las bestias. No lo vas a impedir.', 'Mis aparatos... ¡Has desordenado todo!'),
            step('Nébula, administradora de Ocaso', [['houndoom', 35], ['skarmory', 35], ['sneasel', 36], ['ariados', 36]],
                'Cierzo me habló de ti. Yo no pierdo el tiempo hablando. Acabemos.',
                'Esto no ha terminado. Lo que buscamos está en lo alto de la niebla, y llegaremos antes que tú.'),
        ],
        outro: 'El faro vuelve a brillar y los barcos entran en el puerto entre aplausos. Yunque vuelve a su gimnasio.',
        rewards: { money: 3000, items: [{ item: 'ultra-ball', quantity: 5 }, { item: 'leftovers', quantity: 1 }] },
    },
    {
        // Post-juego: en el Templo, solo campeones. Al echarles despiertan las leyendas de Brumaria.
        id: 'gen2-templo', zone: 'Templo de las Campanas', minBadges: 8, blocksGym: false,
        title: 'Las campanas del templo',
        story: 'Nébula y Cierzo han subido al Templo de las Campanas. Quieren hacerlas sonar todas a la vez para llamar a los pokemon legendarios de Brumaria.',
        taunt: 'Las campanas ya están sonando. Llegas tarde, campeón.',
        steps: [
            step('Cierzo, administrador de Ocaso', [['gligar', 58], ['houndoom', 59], ['crobat', 59], ['tyranitar', 60]],
                'Otra vez tú. Esta vez no hay arrozales que salvar: solo un templo y un final.',
                'Nébula... ya es cosa tuya.'),
            step('Nébula, administradora de Ocaso', [['skarmory', 60], ['sneasel', 60], ['houndoom', 61], ['scizor', 61], ['kingdra', 62]],
                'Si suenan todas las campanas, Brumaria será nuestra. Y lo harán, aunque tenga que apartarte yo misma.',
                'No... Las campanas se han callado. Se acabó.'),
        ],
        outro: 'Cierzo y Nébula huyen y las campanas se quedan en silencio. Pero el eco ha llegado lejos: dicen que tres bestias recorren ahora Brumaria y que dos aves gigantes han visto el templo desde el cielo.',
        rewards: { money: 8000, items: [{ item: 'ultra-ball', quantity: 10 }, { item: 'max-elixir', quantity: 2 }] },
    },

    // --- Coralia: el Equipo Ocaso quiere despertar a los colosos del mar y de la tierra -----------
    {
        id: 'gen3-volcan', zone: 'Volcán Ceniza', minBadges: 3, blocksGym: true,
        title: 'Humo en el volcán',
        story: 'El Equipo Ocaso ha instalado una máquina en la cima del Volcán Ceniza para hacerlo despertar. Lava no se mueve del volcán hasta echarlos.',
        taunt: 'El volcán va a despertar contigo dentro. Corre mientras puedas.',
        steps: [
            step('Recluta de Ocaso', [['numel', 22], ['poochyena', 22]], '¿Qué haces aquí? El volcán está en obras. Obras nuestras.', '¡Quema! ¡Quema! ¡Me voy!'),
            step('Recluta de Ocaso', [['carvanha', 23], ['spoink', 23]], 'Cuando el volcán despierte, todo Coralia sabrá quiénes somos.', 'No me esperaba esto... ¡Abismo! ¡Ayuda!'),
            step('Abismo, administrador de Ocaso', [['mightyena', 24], ['torkoal', 25], ['sharpedo', 25]],
                {
                    first: 'Soy Abismo. Otros del Equipo buscan leyendas lejos de aquí. Nosotros vamos a despertar a algo mucho más grande.',
                    met: 'Soy Abismo. Me han hablado de ti: el que nos persigue de región en región. Pues aquí se acaba el viaje: vamos a despertar a algo mucho más grande.',
                },
                'Retirada. Pero recuerda: lo que duerme bajo el mar no necesita volcanes.'),
        ],
        outro: 'La máquina se apaga y el volcán vuelve a su humo de siempre. Lava vuelve a su gimnasio, con más ganas que nunca de combatir.',
        rewards: { money: 2000, items: [{ item: 'great-ball', quantity: 5 }, { item: 'charcoal', quantity: 1 }] },
    },
    {
        id: 'gen3-arrecife', zone: 'Ciudad Arrecife', minBadges: 7, blocksGym: true,
        title: 'La cueva bajo el arrecife',
        story: 'El Equipo Ocaso ha tomado la cueva que hay bajo Ciudad Arrecife. Perla ha cerrado el gimnasio para vigilar los canales.',
        taunt: 'La marea sube. Y tú te hundes con ella.',
        steps: [
            step('Marinero de Ocaso', [['wailmer', 42], ['corphish', 42]], 'Los canales son nuestros. Da la vuelta o nada de vuelta.', '¡Me has dejado a la deriva!'),
            step('Recluta de Ocaso', [['sharpedo', 43], ['crawdaunt', 43]], 'Dentro de la cueva hay algo enorme durmiendo. Y lo vamos a despertar.', 'Abismo me va a echar la bronca...'),
            step('Resaca, administradora de Ocaso', [['sealeo', 44], ['whiscash', 44], ['sharpedo', 45], ['crawdaunt', 45]],
                'Soy Resaca. Abismo te subestimó. Yo no cometo el mismo error.',
                'Está bien. Pero lo que hemos visto ahí abajo ya no se puede olvidar. Ni detener.'),
        ],
        outro: 'El Equipo Ocaso abandona la cueva y los canales vuelven a llenarse de barcas. Perla te espera en su gimnasio.',
        rewards: { money: 4000, items: [{ item: 'ultra-ball', quantity: 5 }, { item: 'mystic-water', quantity: 1 }] },
    },
    {
        // Post-juego: en el Cielo Antiguo, solo campeones. Al echarles despiertan las leyendas de Coralia.
        id: 'gen3-cielo', zone: 'Cielo Antiguo', minBadges: 8, blocksGym: false,
        title: 'La torre del cielo',
        story: 'Abismo y Resaca han subido a la torre del Cielo Antiguo. Quieren despertar a la vez al coloso del mar y al de la tierra.',
        taunt: 'Desde aquí arriba se ve cómo pierdes. Vuelve abajo.',
        steps: [
            step('Resaca, administradora de Ocaso', [['walrein', 58], ['sharpedo', 59], ['crawdaunt', 59], ['milotic', 60]],
                'Si el mar y la tierra despiertan juntos, el mundo cambiará. Y nosotros estaremos arriba.',
                'Abismo... te toca.'),
            step('Abismo, administrador de Ocaso', [['mightyena', 60], ['camerupt', 60], ['cacturne', 61], ['absol', 61], ['salamence', 62]],
                'Hemos esperado mucho. Ni un campeón va a estropearlo ahora.',
                'Imposible... El cielo... algo se mueve en el cielo...'),
        ],
        outro: 'Abismo y Resaca huyen escaleras abajo. En lo alto de la torre ruge algo que vuela entre las nubes, y en todo Coralia la tierra y el mar se agitan.',
        rewards: { money: 8000, items: [{ item: 'ultra-ball', quantity: 10 }, { item: 'choice-band', quantity: 1 }] },
    },
];

/**
 * Organización villana: Equipo Ocaso. Aparece en varias zonas (capítulos); en cada una hay que vencer
 * a sus miembros en orden. Mientras el capítulo de una zona no está terminado, su gimnasio está cerrado
 * (blocksGym). Cada paso: entrenador, equipo [especie, nivel] y lo que dice al empezar y al perder.
 * `taunt`: lo que dicen si te ganan. `story`: lo que pasa en la zona (aviso del mapa); `outro`: al terminar.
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
            step('Recluta de Ocaso', [['zubat', 12], ['weedle', 13]], '¿Un crío con un pokemon? Fuera de aquí, esto es asunto del Equipo Ocaso.', '¡Ay! Vale, vale, ya me voy...'),
            step('Recluta de Ocaso', [['ekans', 13], ['rattata', 13]], 'No pasarás de aquí. Las órdenes son claras.', 'Esto... no estaba en las órdenes.'),
            step('Grajo, administrador de Ocaso', [['zubat', 14], ['koffing', 14], ['raticate', 15]],
                'Así que tú eres quien molesta a mis reclutas. Soy Grajo, y el Equipo Ocaso no deja cabos sueltos.',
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
        rewards: { money: 2800, items: [{ item: 'revive', quantity: 2 }, { item: 'heart-scale', quantity: 1 }, { item: 'tm-rock-slide', quantity: 1 }] },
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
                'Así que tú eres el entrenador que ha desmontado mi organización pieza a pieza. Las aves de estas cumbres serán mías. Y tú vas a mirar.',
                'Imposible... Has ganado esta vez. Pero las aves son solo el principio. Lo que duerme en el Santuario Arcano despertará, y estaré allí cuando lo haga.'),
        ],
        outro: 'Umbra desaparece entre la niebla y el Equipo Ocaso se disuelve. Las cumbres vuelven a estar en calma. Cima te espera en su gimnasio... y más allá, la Liga.',
        rewards: { money: 5000, items: [{ item: 'tm-shadow-ball', quantity: 1 }, { item: 'heart-scale', quantity: 3 }, { item: 'ultra-ball', quantity: 10 }] },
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
];

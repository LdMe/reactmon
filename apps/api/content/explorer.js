/**
 * El diario del explorador desaparecido: el hilo que une las tres regiones (ver src/explorer.js).
 *
 * Hace muchos años, alguien que firmaba «A.» fue la primera persona en ganar las tres Ligas. Después
 * desapareció, y dejó las páginas de su diario repartidas por Auria, Brumaria y Coralia. Se pueden encontrar
 * en cualquier orden; con todas, se sabe dónde está la Isla Meridiana y se puede zarpar (FINALE).
 *
 * Cada página: id, region, order (orden en el diario), title, text y `source`, cómo se consigue:
 *   { kind: 'mail', id }     al abrir esa carta (content/mail.js)
 *   { kind: 'secret', id }   al resolver ese secreto de zona (content/secrets.js)
 *   { kind: 'errand', id }   al terminar ese encargo (`${región}-3`: el último capítulo de la historia de la región)
 *   { kind: 'explore', zone, after: { chapter } }  explorando esa zona, tras terminar ese capítulo de Ocaso
 * `clue`: la pista que se ve en el Diario mientras no la tienes (con la carta de la primera página ya abierta).
 *   En las de encargos, {giver} y {home}: quien te pide los encargos en esa región en esta partida y dónde.
 */

export const EXPLORER = { name: 'Ariadna', title: 'Ariadna, la exploradora', sprite: 'veteranf' };

export const PAGES = [
    {
        id: 'prologo', region: null, order: 0, title: 'Día 212',
        source: { kind: 'mail', id: 'explorer-page' },
        clue: 'Una carta sin remitente llegará cuando ganes tu primera Liga.',
        text: 'Ya no me cabe duda: las tres regiones guardan la misma historia, contada a trozos. Auria la recuerda, Brumaria la canta y Coralia la sueña.\n\nDejaré mis notas donde solo las encuentre quien las busque. Si alguien lee esto: sigue los rumores. Ellos saben más que los mapas.',
    },

    // --- Auria: la recuerda (grabados en la piedra) -------------------------------------------------
    {
        id: 'auria-grabados', region: 'auria', order: 1, title: 'Lo que recuerda la piedra',
        source: { kind: 'secret', id: 'auria-pasadizo' },
        clue: 'En la Gruta Cristalina hay un pasadizo a oscuras que nadie ha recorrido entero.',
        text: 'Día 14. Al fondo del pasadizo, los cristales esconden grabados más viejos que cualquier ciudad. Tres aves vuelan sobre una sola tierra: no hay mar entre Auria, Brumaria y Coralia, solo un continente.\n\nEncima de las aves, una estrella que cae. Debajo, la tierra partida en tres.\n\nNadie en Auria sabe leerlos ya. Pero la piedra se acuerda.',
    },
    {
        id: 'auria-cabana', region: 'auria', order: 2, title: 'La cabaña del pescador',
        source: { kind: 'errand', id: 'auria-3' },
        clue: 'Dicen que {giver}, en {home}, guarda una hoja que dejó una viajera hace muchos años. Quizá te la dé si le ayudas.',
        text: 'Día 31. Me resguardo de la tormenta en la cabaña de un pescador joven. Tiene un Magikarp al que todos llaman inútil; yo le he dicho que espere.\n\nHe subido a los Picos: desde la cima se ve el mar, y en días muy claros, al sur, una isla que no sale en ningún mapa. Los pescadores la llaman Meridiana, «donde se juntan las corrientes». Dicen que ningún barco llega.\n\n(Debajo, con otra letra: «Esta hoja era de la señora del sombrero. Algún día vendrá alguien a buscarla».)',
    },
    {
        id: 'auria-aprendiz', region: 'auria', order: 3, title: 'Mi aprendiz',
        source: { kind: 'explore', zone: 'Santuario Arcano', after: { chapter: 'gen1-santuario' } },
        clue: 'Entre las ruinas del Santuario Arcano, cuando el Equipo Ocaso se haya ido, quedará algo por encontrar.',
        text: 'Día 96. He aceptado un aprendiz. Es listo, rápido, y escucha más de lo que habla. Le he enseñado a leer los grabados de la gruta.\n\nHoy me ha preguntado qué pasaría si alguien despertara a la estrella. Le he dicho que nadie debería. No me ha gustado cómo me ha mirado.\n\nDía 140. Se ha ido con la mitad de mis notas. Ha dejado una sola palabra escrita en la puerta: Ocaso.',
    },

    // --- Brumaria: la canta (campanas y monjes) -----------------------------------------------------
    {
        id: 'brumaria-ofrenda', region: 'brumaria', order: 4, title: 'La ofrenda',
        source: { kind: 'secret', id: 'brumaria-cascada' },
        clue: 'Detrás de las Cascadas Rugientes hay una cueva con una ofrenda muy antigua.',
        text: 'Día 158. Detrás de la cascada hay una cueva seca con una ofrenda: tres campanas pequeñas de bronce, una con un rayo, otra con una llama, otra con una gota.\n\nLos monjes dicen que cuando la estrella cayó, tres bestias nacieron de su fuego y corrieron por la tierra rota para que no se hundiera. Brumaria no escribe su historia: la canta, y cada campana es un verso.\n\nDejo esta hoja con la ofrenda. Quien llegue hasta aquí ya sabe escuchar.',
    },
    {
        id: 'brumaria-cancion', region: 'brumaria', order: 5, title: 'La canción de las tres voces',
        source: { kind: 'errand', id: 'brumaria-3' },
        clue: 'Dicen que {giver}, en {home}, guarda la letra de una canción que le enseñó una viajera. Quizá te la dé si le ayudas.',
        text: 'Día 171. El viejo maestro del templo me ha enseñado la canción entera:\n\n«Tres alas guardan lo que fue,\ntres patas corren lo que es,\ntres puños sueñan lo que vendrá.\nY en medio del mar, la estrella duerme\nhasta que alguien la llame por su nombre.»\n\nLe he preguntado por el nombre. Ha sonreído: «Eso no se canta. Se encuentra».',
    },
    {
        id: 'brumaria-campanas', region: 'brumaria', order: 6, title: 'Cuando sonaron las campanas',
        source: { kind: 'explore', zone: 'Templo de las Campanas', after: { chapter: 'gen2-templo' } },
        clue: 'En el Templo de las Campanas, cuando vuelvan a estar en calma, alguien dejó escrito lo que oyó.',
        text: 'Día 190. Esta noche las campanas han sonado solas. Todas a la vez, sin que nadie las tocara.\n\nLos monjes dicen que pasa cuando alguien que busca la estrella entra en Brumaria. Que la última vez fue hace cien años.\n\nYo sé que no es por mí. Es por él. Mi aprendiz está aquí, y ya no está solo: lleva gente vestida de negro y una máquina que zumba. Tengo que llegar antes.',
    },

    // --- Coralia: la sueña (el mar y el cielo) -----------------------------------------------------
    {
        id: 'coralia-volcan', region: 'coralia', order: 7, title: 'El calor de la estrella',
        source: { kind: 'secret', id: 'coralia-grieta' },
        clue: 'En la ladera del Volcán Ceniza, una grieta de lava corta el paso a una cueva.',
        text: 'Día 205. La cueva del volcán está llena de piedras que no son de aquí: verdes, frías al tacto aunque haga un calor terrible. Trozos de la estrella, estoy segura.\n\nAquí abajo he soñado lo mismo tres noches seguidas: un mar que se abre, una isla en medio y algo que me mira desde dentro de una roca. Los de Coralia dicen que todos sueñan con eso alguna vez. Ellos no le dan importancia.',
    },
    {
        id: 'coralia-mapa', region: 'coralia', order: 8, title: 'El mapa',
        source: { kind: 'errand', id: 'coralia-3' },
        clue: 'Dicen que {giver}, en {home}, encontró un cofre con un mapa firmado. Quizá te lo dé si le ayudas.',
        text: 'Día 213. He dibujado el mapa en esta hoja y la he guardado en un cofre: las tres corrientes, una de cada región, y el punto exacto donde se juntan. La Isla Meridiana.\n\nSolo se llega en barco cuando las tres corrientes están en calma, y eso pasa cuando las tres leyendas de cada región descansan. Si alguien encuentra esto, que no se lo enseñe a Ocaso.\n\nA.',
    },
    {
        id: 'coralia-torre', region: 'coralia', order: 9, title: 'Desde lo alto de la torre',
        source: { kind: 'explore', zone: 'Cielo Antiguo', after: { chapter: 'gen3-cielo' } },
        clue: 'En lo alto del Cielo Antiguo, cuando la torre vuelva a estar en calma, quizá se vea algo más.',
        text: 'Día 230. Desde lo alto de la torre se ve la isla. Él también la ha visto: su barco ya ha zarpado.\n\nMe voy detrás. Si no vuelvo, quien tenga todas estas páginas sabrá lo mismo que yo. Que no tenga miedo de la estrella: no es mala. Solo está sola y lejos de casa, como yo.\n\nLa última página no la escribo. La escribirás tú.\n\nA.',
    },
];

/** Todas las páginas: con todas, se puede zarpar. */
export const PAGE_COUNT = PAGES.length;

/**
 * El final: la Isla Meridiana. Se abre con todas las páginas, desde el Diario. Pasos en orden:
 * combates (`battle`: entrenador, sprite, equipo [especie, nivel escrito] y lo que dice antes y al perder)
 * y al final una leyenda (`legend`). Los niveles se trasladan al acto según las Ligas ganadas, como el resto
 * del contenido (escritos de 5 a 60; esto es de después de la Liga: hasta 70, el final de la franja). `rewards` al terminar (se adaptan al acto).
 */
export const FINALE = {
    place: 'Isla Meridiana',
    intro: 'Con el mapa de A. y las tres corrientes en calma, el pescador Marlo te lleva en su barco. Tras una noche entera de mar, la niebla se abre y aparece la isla: una playa de arena negra, rocas verdes que brillan y, en el centro, un cráter enorme.\n\nEn la playa hay un barco con una bandera que conoces. El Equipo Ocaso ha llegado antes.',
    steps: [
        {
            kind: 'battle', id: 'umbra', title: 'La playa', trainer: 'Umbra, jefe de Ocaso',
            text: 'Umbra te espera en la playa, delante de una máquina enorme que apunta al cráter.',
            team: [['crobat', 66], ['houndoom', 66], ['tyranitar', 67], ['gengar', 67], ['nidoking', 68], ['absol', 69]],
            before: 'Así que tú también has seguido las páginas. Yo las leí primero, ¿sabes? Hace veinte años, cuando era su aprendiz. Ella quería proteger a la estrella. Yo quiero que me obedezca.',
            after: '¿Otra vez...? Ella me dijo una vez que la estrella no se deja llamar por quien la quiere usar. No la creí.',
            outro: 'La máquina de Umbra se apaga para siempre. Umbra se sienta en la arena, sin fuerzas, y señala el cráter: «Está ahí arriba. Lleva veinte años ahí. Esperándote, supongo».',
        },
        {
            kind: 'battle', id: 'ariadna', title: 'El borde del cráter', trainer: 'Ariadna, la exploradora',
            text: 'En el borde del cráter, alguien con un sombrero viejo te espera sentada en una roca, con un cuaderno sin hojas en las manos.',
            team: [['aerodactyl', 67], ['lapras', 67], ['ampharos', 68], ['metagross', 68], ['kingdra', 69], ['dragonite', 70]],
            before: 'Has encontrado todas mis páginas. Hace mucho que nadie me sorprendía. Soy Ariadna... o A., si lo prefieres.\n\nLa estrella solo sale si alguien demuestra que la merece. Llevo veinte años esperando a esa persona. Enséñame cómo ha sido tu viaje.',
            after: 'Las tres regiones te han hecho fuerte, igual que a mí. Ve. Te está esperando.',
            outro: 'Ariadna se aparta del cráter. «La última página no la escribí yo», te recuerda. «Escríbela tú».',
        },
        {
            kind: 'legend', id: 'deoxys', title: 'La estrella', species: 386, speciesId: 386, level: 70,
            text: 'Dentro del cráter, una roca verde late como un corazón. Al acercarte, se abre.',
            intro: 'La roca se parte en mil trozos de luz. Un pokemon que no se parece a ninguno se levanta en el centro del cráter: la estrella que cayó hace siglos y partió la tierra en tres.',
        },
    ],
    epilogue: 'Deoxys se queda contigo, tranquilo por primera vez en siglos. Ariadna escribe tu nombre en la última hoja de su cuaderno y te la da.\n\n«Auria la recordaba, Brumaria la cantaba, Coralia la soñaba», dice. «Y tú la has terminado».\n\nUmbra se marcha en su barco, solo. En las tres regiones, esa noche, todo el mundo sueña lo mismo: una tierra entera, sin mares, y alguien que viajó por ella de punta a punta.',
    rewards: { money: 8000, items: [{ item: 'master-ball', quantity: 1 }, { item: 'life-orb', quantity: 1 }, { item: 'leftovers', quantity: 1 }, { item: 'revive', quantity: 5 }] },
};

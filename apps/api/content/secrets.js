/**
 * Secretos de las zonas: un sitio al que solo se llega con un pokemon de cierto tipo en el equipo (como
 * las antiguas MO, pero sin cortar el camino principal). Se hacen una vez y dan premios. Ver src/secrets.js.
 *
 * Cada uno: id, zone, types (vale cualquiera de ellos), title, obstacle (lo que ves al llegar),
 * success (lo que pasa al usar a tu pokemon; {pokemon} es el que lo hace) y rewards { money, items }
 * (se adaptan al acto de la región, ver actRewards en src/regions.js).
 */
export const SECRETS = [
    // --- Auria
    {
        id: 'auria-zarzas', zone: 'Bosque Susurrante', types: ['grass', 'bug'], title: 'El sendero de las zarzas',
        obstacle: 'Un muro de zarzas cierra un sendero estrecho. Al otro lado se ve un claro con algo que brilla. Un pokemon de tipo Planta o Bicho sabría abrirse paso.',
        success: '{pokemon} aparta las zarzas con cuidado y llegáis al claro. Entre la hierba hay un pequeño tesoro olvidado.',
        rewards: { money: 500, items: [{ item: 'miracle-seed', quantity: 1 }, { item: 'leaf-stone', quantity: 1 }] },
    },
    {
        id: 'auria-cala', zone: 'Costa Espumosa', types: ['water'], title: 'La cala escondida',
        obstacle: 'Al otro lado de las rocas hay una cala a la que no se llega andando. Con un pokemon de tipo Agua podrías llegar nadando.',
        success: '{pokemon} te lleva hasta la cala. En la arena, medio enterrado, hay un cofre de algún barco perdido.',
        rewards: { money: 800, items: [{ item: 'water-stone', quantity: 1 }, { item: 'ultra-ball', quantity: 2 }] },
    },
    {
        id: 'auria-pasadizo', zone: 'Gruta Cristalina', types: ['fire', 'electric'], title: 'El pasadizo a oscuras',
        obstacle: 'Un pasadizo se pierde en la oscuridad total. Sin luz no se puede seguir. Un pokemon de tipo Fuego o Eléctrico podría alumbrar el camino.',
        success: 'La luz de {pokemon} hace brillar los cristales de las paredes. Al fondo del pasadizo hay una roca que parece una luna.',
        rewards: { money: 1000, items: [{ item: 'moon-stone', quantity: 1 }, { item: 'hard-stone', quantity: 1 }] },
    },
    // --- Brumaria
    {
        id: 'brumaria-nido', zone: 'Bosque de Bambú', types: ['flying'], title: 'El nido entre los bambúes',
        obstacle: 'En lo alto de los bambúes hay un nido abandonado, demasiado alto para trepar. Un pokemon de tipo Volador podría subir a mirar.',
        success: '{pokemon} sube volando y baja con lo que había en el nido: cosas brillantes que algún pokemon fue guardando.',
        rewards: { money: 900, items: [{ item: 'sharp-beak', quantity: 1 }, { item: 'heart-scale', quantity: 1 }] },
    },
    {
        id: 'brumaria-cascada', zone: 'Cascadas Rugientes', types: ['water'], title: 'Detrás de la cascada',
        obstacle: 'Detrás de la cascada grande se adivina una cueva, pero la corriente es demasiado fuerte. Con un pokemon de tipo Agua podrías atravesarla.',
        success: '{pokemon} cruza la corriente contigo. La cueva está seca y en silencio, y en el fondo alguien dejó una ofrenda hace mucho.',
        rewards: { money: 1200, items: [{ item: 'tm-water-pulse', quantity: 1 }, { item: 'max-elixir', quantity: 1 }] },
    },
    {
        id: 'brumaria-hielo', zone: 'Lago Escarcha', types: ['fire'], title: 'El arcón helado',
        obstacle: 'En la orilla del lago hay un arcón atrapado en un bloque de hielo. Un pokemon de tipo Fuego podría derretirlo.',
        success: '{pokemon} calienta el hielo hasta que el arcón se suelta. Dentro hay provisiones de algún viajero.',
        rewards: { money: 1500, items: [{ item: 'never-melt-ice', quantity: 1 }, { item: 'revive', quantity: 2 }] },
    },
    // --- Coralia
    {
        id: 'coralia-islote', zone: 'Isla Palmera', types: ['water'], title: 'El islote de las conchas',
        obstacle: 'Frente a la playa hay un islote lleno de conchas. Solo se llega nadando: con un pokemon de tipo Agua podrías ir.',
        success: '{pokemon} te lleva al islote. Entre las conchas hay una escama que brilla con todos los colores.',
        rewards: { money: 700, items: [{ item: 'prism-scale', quantity: 1 }, { item: 'great-ball', quantity: 3 }] },
    },
    {
        id: 'coralia-molino', zone: 'Pueblo Molino', types: ['electric', 'flying'], title: 'El molino parado',
        obstacle: 'El molino viejo del pueblo lleva años parado y el molinero no puede arreglarlo. Un pokemon de tipo Eléctrico o Volador podría ponerlo en marcha.',
        success: 'Gracias a {pokemon}, las aspas vuelven a girar. El molinero, emocionado, te da lo que guardaba para quien lo consiguiera.',
        rewards: { money: 1300, items: [{ item: 'magnet', quantity: 1 }, { item: 'thunder-stone', quantity: 1 }] },
    },
    {
        id: 'coralia-grieta', zone: 'Volcán Ceniza', types: ['water', 'ground'], title: 'La grieta de lava',
        obstacle: 'Una grieta de lava corta el paso a una cueva de la ladera. Un pokemon de tipo Agua o Tierra podría enfriarla o taparla.',
        success: '{pokemon} cierra el paso a la lava y entráis en la cueva. Hace un calor terrible, pero merece la pena.',
        rewards: { money: 1100, items: [{ item: 'fire-stone', quantity: 1 }, { item: 'charcoal', quantity: 1 }] },
    },
];

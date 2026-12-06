/**
 * Regiones del juego. Cada una tiene sus zonas (zone.region), sus gimnasios y su Liga (gym.region), sus
 * iniciales y las especies de su generación. Se empieza en la que se elige al crear la partida; al ganar
 * su Liga se puede viajar a las demás (ver src/regions.js).
 *
 * Las zonas de antes de las regiones no tienen `region`: cuentan como de la región de su generación.
 */
export const DEFAULT_REGION = 'auria';

export const REGIONS = {
    auria: {
        name: 'Auria', order: 1, generations: [1],
        description: 'Llanuras doradas, bosques espesos y una gran metrópolis. La región donde empezó todo.',
        starters: [1, 4, 7],
    },
    brumaria: {
        name: 'Brumaria', order: 2, generations: [2],
        description: 'Montañas envueltas en niebla, templos con campanas y pueblos que guardan viejas tradiciones.',
        starters: [152, 155, 158],
    },
    coralia: {
        name: 'Coralia', order: 3, generations: [3],
        description: 'Islas tropicales, un volcán que nunca duerme y un mar inmenso lleno de secretos.',
        starters: [252, 255, 258],
    },
};

/**
 * Iniciales de todas las regiones con sus evoluciones (nº de especie). No salen salvajes: solo se
 * consiguen al empezar, por intercambio, en el mercado o como premio.
 */
export const STARTER_LINE_IDS = new Set(Object.values(REGIONS).flatMap((r) => r.starters.flatMap((id) => [id, id + 1, id + 2])));

/**
 * Pesca (ver src/fishing.js). En los sitios de pesca de cada región se puede pescar con una caña.
 *
 * - SPOTS: zona → región. Solo allí se puede pescar.
 * - RODS: las cañas, de peor a mejor. Te las regala el pescador de la región en la que estés (FISHERS)
 *   cuando cumples lo que pide cada una (`gift`): la vieja, nada más llegar; la buena, con 4 medallas en
 *   alguna región; la súper, con alguna Liga ganada.
 * - CATCHES: lo que pica en cada región, por caña ([especie, rareza]). Con una caña mejor también pica lo de
 *   las anteriores. La rareza es la de spawns.js (common, uncommon, rare, very-rare).
 * - TREASURES: a veces no sale un pokemon sino algo del fondo, según la caña.
 */
export const SPOTS = {
    'Costa Espumosa': 'auria', 'Bahía Coralina': 'auria', 'Gruta Cristalina': 'auria',
    'Arrozales de Niebla': 'brumaria', 'Cascadas Rugientes': 'brumaria', 'Puerto Faro': 'brumaria', 'Lago Escarcha': 'brumaria',
    'Costa Caracola': 'coralia', 'Isla Palmera': 'coralia', 'Islas Gemelas': 'coralia', 'Ciudad Arrecife': 'coralia',
};

export const RODS = [
    { key: 'old-rod', tier: 1, label: 'vieja', levelShift: -5, gift: { badges: 0 } },
    { key: 'good-rod', tier: 2, label: 'buena', levelShift: 0, gift: { badges: 4 } },
    { key: 'super-rod', tier: 3, label: 'súper', levelShift: 3, gift: { champion: true } },
];

export const FISHERS = {
    auria: { name: 'Pescador Ramón', sprite: 'fisherman' },
    brumaria: { name: 'Pescadora Koi', sprite: 'kimonogirl' },
    coralia: { name: 'Pescador Marlo', sprite: 'sailor' },
};

/** Lo que dice el pescador al darte cada caña. */
export const ROD_GIFTS = {
    'old-rod': '¿No tienes caña? Toma, esta vieja era mía. Lánzala, espera a que pique y tira en el momento justo. ¡Ni antes ni después!',
    'good-rod': 'Con esas medallas ya sabes lo que haces. Esta caña es buena de verdad: aquí abajo hay pokemon que con la vieja ni se acercan.',
    'super-rod': 'Un campeón con una caña vieja... eso no puede ser. Llévate la mía, la súper. En lo más hondo hay cosas que nadie ha visto.',
};

export const CATCHES = {
    auria: {
        1: [['magikarp', 'common'], ['goldeen', 'common'], ['poliwag', 'uncommon'], ['tentacool', 'uncommon']],
        2: [['krabby', 'uncommon'], ['horsea', 'uncommon'], ['shellder', 'uncommon'], ['staryu', 'uncommon'], ['seel', 'rare']],
        3: [['seaking', 'rare'], ['kingler', 'rare'], ['gyarados', 'rare'], ['lapras', 'very-rare'], ['dratini', 'very-rare']],
    },
    brumaria: {
        1: [['magikarp', 'common'], ['wooper', 'common'], ['remoraid', 'common'], ['chinchou', 'uncommon']],
        2: [['qwilfish', 'uncommon'], ['corsola', 'uncommon'], ['slowpoke', 'uncommon'], ['mantine', 'rare']],
        3: [['quagsire', 'rare'], ['octillery', 'rare'], ['lanturn', 'rare'], ['kingdra', 'very-rare']],
    },
    coralia: {
        1: [['magikarp', 'common'], ['carvanha', 'common'], ['barboach', 'common'], ['luvdisc', 'uncommon']],
        2: [['corphish', 'uncommon'], ['wailmer', 'uncommon'], ['clamperl', 'rare'], ['feebas', 'rare']],
        3: [['sharpedo', 'rare'], ['whiscash', 'rare'], ['relicanth', 'very-rare'], ['wailord', 'very-rare']],
    },
};

/** Probabilidad de sacar un objeto en vez de un pokemon. */
export const TREASURE_CHANCE = 0.15;
export const TREASURES = {
    1: [['poke-ball', 3], ['potion', 2], ['heart-scale', 1]],
    2: [['great-ball', 3], ['super-potion', 2], ['heart-scale', 1], ['water-stone', 1]],
    3: [['ultra-ball', 3], ['hyper-potion', 2], ['mystic-water', 1], ['dragon-scale', 1], ['max-elixir', 1]],
};

import { Compass, PawPrint, Backpack, UserRound } from "lucide-react";

/**
 * Secciones del juego (las pestañas de la barra de abajo). Aventura y Entrenador son pestañas del mapa;
 * Pokémon y Objetos abren directamente su primera pantalla, y sus pantallas se eligen con segmentos.
 */
export const SECTIONS = {
    adventure: { label: "Aventura", icon: Compass },
    pokemon: {
        label: "Pokémon", icon: PawPrint,
        segments: [["list", "Equipo y PC"], ["pokedex", "Pokédex"], ["daycare", "Guardería"]],
    },
    items: {
        label: "Objetos", icon: Backpack,
        segments: [["bag", "Mochila"], ["shop", "Tienda"], ["market", "Mercado"], ["wardrobe", "Armario"]],
    },
    trainer: { label: "Entrenador", icon: UserRound },
};
export const SECTION_ORDER = ["adventure", "pokemon", "items", "trainer"];
/** Pestañas que son el propio mapa. */
export const MAP_TABS = ["adventure", "trainer"];

/**
 * Pantallas con la barra de pestañas: su sección y su título. Las que no están (combates, explorar,
 * Centro Pokémon, elegir inicial, login, panel de administración) van a pantalla completa.
 */
export const SCREENS = {
    zone: { section: "adventure", title: "Viajar" },
    missions: { section: "adventure", title: "Misiones y eventos" },
    gym: { section: "adventure", title: "Gimnasio" },
    list: { section: "pokemon", title: "Equipo y PC" },
    pokedex: { section: "pokemon", title: "Pokédex" },
    daycare: { section: "pokemon", title: "Guardería" },
    bag: { section: "items", title: "Mochila" },
    shop: { section: "items", title: "Tienda" },
    market: { section: "items", title: "Mercado" },
    wardrobe: { section: "items", title: "Armario" },
    league: { section: "trainer", title: "Liga" },
    tower: { section: "trainer", title: "Torre de combate" },
    stadium: { section: "trainer", title: "Estadio" },
    trades: { section: "trainer", title: "Intercambios" },
    leaderboard: { section: "trainer", title: "Clasificación" },
    badges: { section: "trainer", title: "Medallas" },
};

/** Sección de una pantalla (en el mapa, la pestaña que tenga abierta); null si va a pantalla completa. */
export const sectionOf = (state, mapTab) => (state === "map" ? mapTab : SCREENS[state]?.section || null);

/** Primera pantalla de una sección ("map" para las pestañas del mapa). */
export const sectionHome = (section) => SECTIONS[section]?.segments?.[0][0] || "map";

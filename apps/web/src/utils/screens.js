import { Compass, PawPrint, Backpack, UserRound, ShieldCheck } from "lucide-react";

/**
 * Secciones del juego (las pestañas de la barra de abajo). Aventura y Entrenador son pestañas del mapa;
 * Pokémon y Objetos abren directamente su primera pantalla, y sus pantallas se eligen con segmentos
 * ([pantalla, texto, texto corto para el móvil si el normal no cabe]).
 */
export const SECTIONS = {
    adventure: { label: "Aventura", icon: Compass },
    pokemon: {
        label: "Pokémon", icon: PawPrint,
        segments: [["list", "Equipo y PC", "Equipo"], ["pokedex", "Pokédex"], ["daycare", "Guardería"], ["market", "Mercado"]],
    },
    items: {
        label: "Objetos", icon: Backpack,
        segments: [["bag", "Mochila"], ["shop", "Tienda"], ["wardrobe", "Armario"]],
    },
    trainer: { label: "Entrenador", icon: UserRound },
    // Panel de administración: con cabecera y barra de pestañas, pero sin pestaña propia
    admin: { label: "Administración", icon: ShieldCheck },
};
export const SECTION_ORDER = ["adventure", "pokemon", "items", "trainer"];
/** Pestañas que son el propio mapa. */
export const MAP_TABS = ["adventure", "trainer"];

/**
 * Pantallas con la barra de pestañas: su sección y su título. Las que no están (combates, elegir inicial,
 * login, panel de administración) van a pantalla completa; los combates (también al explorar) esconden
 * el marco mientras se lucha (useImmersive).
 */
export const SCREENS = {
    zone: { section: "adventure", title: "Viajar" },
    missions: { section: "adventure", title: "Misiones y eventos" },
    journal: { section: "adventure", title: "Diario" },
    gym: { section: "adventure", title: "Gimnasio" },
    explore: { section: "adventure", title: "Explorar" },
    fishing: { section: "adventure", title: "Pescar" },
    album: { section: "adventure", title: "Álbum de fotos" },
    heal: { section: "adventure", title: "Centro Pokémon" },
    list: { section: "pokemon", title: "Equipo y PC" },
    pokedex: { section: "pokemon", title: "Pokédex" },
    daycare: { section: "pokemon", title: "Guardería" },
    market: { section: "pokemon", title: "Mercado" },
    bag: { section: "items", title: "Mochila" },
    shop: { section: "items", title: "Tienda" },
    wardrobe: { section: "items", title: "Armario" },
    league: { section: "trainer", title: "Liga" },
    tower: { section: "trainer", title: "Torre de combate" },
    stadium: { section: "trainer", title: "Estadio" },
    trades: { section: "trainer", title: "Intercambios" },
    leaderboard: { section: "trainer", title: "Clasificación" },
    badges: { section: "trainer", title: "Medallas" },
    admin: { section: "admin", title: "Panel" },
};

/** Sección de una pantalla (en el mapa, la pestaña que tenga abierta); null si va a pantalla completa. */
export const sectionOf = (state, mapTab) => (state === "map" ? mapTab : SCREENS[state]?.section || null);

/** Primera pantalla de una sección ("map" para las pestañas del mapa). */
export const sectionHome = (section) => SECTIONS[section]?.segments?.[0][0] || "map";

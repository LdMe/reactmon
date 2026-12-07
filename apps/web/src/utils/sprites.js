/**
 * Copia local de los sprites de PokeAPI (la descarga `npm run setup` en la API y la sirve en /api/sprites).
 * La base de datos guarda las direcciones de GitHub; aquí se cambian por las locales al mostrarlas.
 * Si una imagen local no está (todavía no se ha descargado), se usa la de GitHub.
 */
export const POKEAPI_SPRITES = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/";
const LOCAL = `${import.meta.env.VITE_BACKEND_HOST || ""}/api/sprites/`;

/** Dirección local de un sprite de PokeAPI (las demás, igual). */
export const localSprite = (url) => (typeof url === "string" && url.startsWith(POKEAPI_SPRITES) ? LOCAL + url.slice(POKEAPI_SPRITES.length) : url);

/**
 * Para <img> sueltos: onError={remoteFallback(remota)} cambia a la de GitHub si la local falla (una vez).
 */
export const remoteFallback = (remote) => (event) => {
    const img = event.currentTarget;
    if (remote && img.src !== remote) img.src = remote;
};

// --- Pokemon ---
const STATIC_BASE = `${POKEAPI_SPRITES}pokemon`;

/** Sprite guardado del pokemon (animado de PokeAPI): de frente o de espaldas, normal o shiny. */
export const spriteOf = (pokemon, { back = false } = {}) =>
    pokemon?.sprites?.[`${back ? "back" : "front"}_${pokemon?.shiny ? "shiny" : "default"}`] || null;

/** Imagen fija de PokeAPI por número: existe para todas las especies. */
export const staticSprite = (id, { back = false, shiny = false } = {}) =>
    (Number(id) > 0 ? `${STATIC_BASE}/${back ? "back/" : ""}${shiny ? "shiny/" : ""}${Number(id)}.png` : null);

// --- Objetos ---
/** Imagen de un objeto de PokeAPI por nombre, en GitHub (los iconos que se pueden elegir en el panel). */
export const remoteItemSprite = (icon) => `${POKEAPI_SPRITES}items/${icon}.png`;
/** La misma, en la copia local. Para <img> sueltos: onError={remoteFallback(remoteItemSprite(icon))}. */
export const itemSprite = (icon) => localSprite(remoteItemSprite(icon));

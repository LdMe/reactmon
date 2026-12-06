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

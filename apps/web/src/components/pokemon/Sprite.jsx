import { useEffect, useState } from "react";

const STATIC_BASE = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";

/** Sprite guardado del pokemon (animado de PokeAPI): de frente o de espaldas, normal o shiny. */
export const spriteOf = (pokemon, { back = false } = {}) =>
    pokemon?.sprites?.[`${back ? "back" : "front"}_${pokemon?.shiny ? "shiny" : "default"}`] || null;

/** Imagen fija de PokeAPI por número: existe para todas las especies. */
export const staticSprite = (id, { back = false, shiny = false } = {}) =>
    (Number(id) > 0 ? `${STATIC_BASE}/${back ? "back/" : ""}${shiny ? "shiny/" : ""}${Number(id)}.png` : null);

/**
 * Imagen de un pokemon. Si no tiene sprite guardado o no carga, usa la imagen fija de PokeAPI
 * por su número; si tampoco hay, muestra un hueco con "?".
 * `pokemon` ({ sprites, id, shiny }) o bien `src` + `id` (+ `shiny`).
 */
const Sprite = ({ pokemon, src, id, shiny, back = false, className = "", alt = "", ...props }) => {
    const primary = src ?? spriteOf(pokemon, { back });
    const fallback = staticSprite(id ?? pokemon?.id, { back, shiny: shiny ?? pokemon?.shiny });
    const [failed, setFailed] = useState(0); // 0 = principal, 1 = imagen fija, 2 = ninguna
    useEffect(() => setFailed(0), [primary, fallback]);

    const url = failed === 0 && primary ? primary : failed <= 1 ? fallback : null;
    if (!url) return <span className={"sprite-missing " + className} aria-hidden="true">?</span>;
    // key: con otra imagen se monta un <img> nuevo. Si se cambiara solo el src, el navegador seguiría
    // enseñando la imagen anterior (el pokemon que se ha ido) hasta que termine de cargar la nueva.
    return (
        <img key={url} src={url} alt={alt} className={className} {...props}
            onError={() => setFailed((f) => (f === 0 && primary ? 1 : 2))} />
    );
};

export default Sprite;

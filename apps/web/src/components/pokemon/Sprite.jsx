import { useEffect, useState } from "react";
import { localSprite, POKEAPI_SPRITES } from "../../utils/sprites";

const STATIC_BASE = `${POKEAPI_SPRITES}pokemon`;

/** Sprite guardado del pokemon (animado de PokeAPI): de frente o de espaldas, normal o shiny. */
export const spriteOf = (pokemon, { back = false } = {}) =>
    pokemon?.sprites?.[`${back ? "back" : "front"}_${pokemon?.shiny ? "shiny" : "default"}`] || null;

/** Imagen fija de PokeAPI por número: existe para todas las especies. */
export const staticSprite = (id, { back = false, shiny = false } = {}) =>
    (Number(id) > 0 ? `${STATIC_BASE}/${back ? "back/" : ""}${shiny ? "shiny/" : ""}${Number(id)}.png` : null);

/**
 * Imagen de un pokemon. Prueba, por orden: su sprite guardado en la copia local, el mismo en GitHub,
 * la imagen fija por número (local y GitHub) y, si nada carga, un hueco con "?".
 * `pokemon` ({ sprites, id, shiny }) o bien `src` + `id` (+ `shiny`).
 */
const Sprite = ({ pokemon, src, id, shiny, back = false, className = "", alt = "", ...props }) => {
    const primary = src ?? spriteOf(pokemon, { back });
    const fallback = staticSprite(id ?? pokemon?.id, { back, shiny: shiny ?? pokemon?.shiny });
    const candidates = [...new Set([localSprite(primary), primary, localSprite(fallback), fallback].filter(Boolean))];
    const key = candidates.join("|");
    const [step, setStep] = useState(0);
    useEffect(() => setStep(0), [key]);

    const url = candidates[step];
    if (!url) return <span className={"sprite-missing " + className} aria-hidden="true">?</span>;
    // key: con otra imagen se monta un <img> nuevo. Si se cambiara solo el src, el navegador seguiría
    // enseñando la imagen anterior (el pokemon que se ha ido) hasta que termine de cargar la nueva.
    return (
        <img key={url} src={url} alt={alt} className={className} {...props}
            onError={() => setStep((s) => s + 1)} />
    );
};

export default Sprite;

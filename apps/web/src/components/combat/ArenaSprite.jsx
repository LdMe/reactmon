import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Sprite, { spriteOf } from "../pokemon/Sprite";
import "./ArenaSprite.css";

/**
 * Los sprites del combate son GIF animados de Negro/Blanco, cada uno de su tamaño (recortados al pokemon).
 * Las imágenes fijas de reserva (6.ª generación en adelante) llevan mucho margen transparente: se ven algo
 * más grandes y se bajan para que pisen el suelo como las demás.
 */
const STATIC_BOOST = 1.3;

/**
 * Sprite de un pokemon en la arena: a su tamaño real por un factor fijo (así un Onix se ve más grande que
 * un Pidgey), sin deformarse, con un tope y con los pies en el suelo. Debajo, su sombra proyectada (su
 * silueta tumbada hacia atrás) y una sombra de contacto del ancho del pokemon.
 * El factor y el tope salen de las variables CSS del hueco (--sprite-scale, --sprite-max), distintas para
 * el rival (lejos, más pequeño) y para el tuyo (cerca, más grande): ver ArenaSprite.css.
 */
const ArenaSprite = ({ pokemon, back = false, alt = "", onLoad }) => {
    const boxRef = useRef(null);
    // Imagen cargada: { w, h, src } (tamaño natural)
    const [natural, setNatural] = useState(null);
    const [size, setSize] = useState(null);
    const key = `${spriteOf(pokemon, { back }) || ""}|${pokemon?.id}|${pokemon?.shiny}`;

    // Otro pokemon: hasta que cargue no se sabe su tamaño (ni se enseña la sombra del anterior)
    useEffect(() => {
        setNatural(null);
        setSize(null);
    }, [key]);

    const measure = useCallback(() => {
        const box = boxRef.current;
        if (!box || !natural) return;
        const style = getComputedStyle(box);
        const scale = parseFloat(style.getPropertyValue("--sprite-scale")) || 1.5;
        const max = parseFloat(style.getPropertyValue("--sprite-max")) || 1;
        const isStatic = !/\.gif(\?|$)/i.test(natural.src);
        const factor = scale * (isStatic ? STATIC_BOOST : 1);
        const w = natural.w * factor;
        const h = natural.h * factor;
        // Tope: los más grandes se encogen hasta caber (sin deformarse)
        const cap = box.clientWidth * max * (isStatic ? STATIC_BOOST : 1);
        const k = Math.min(1, cap / Math.max(w, h));
        setSize({ w: Math.round(w * k), h: Math.round(h * k), isStatic });
    }, [natural]);

    useLayoutEffect(measure, [measure]);
    useEffect(() => {
        const box = boxRef.current;
        if (!box || typeof ResizeObserver === "undefined") return undefined;
        const observer = new ResizeObserver(() => measure());
        observer.observe(box);
        return () => observer.disconnect();
    }, [measure]);

    const handleLoad = (event) => {
        const img = event.currentTarget;
        setNatural({ w: img.naturalWidth || 96, h: img.naturalHeight || 96, src: img.currentSrc || img.src });
        onLoad?.(event);
    };

    const style = size ? { "--sw": `${size.w}px`, "--sh": `${size.h}px` } : undefined;
    return (
        <div ref={boxRef} className={"pokemon-card__sprite arena-sprite" + (size ? " sized" : "") + (size?.isStatic ? " static" : "")} style={style}>
            {size && <span className="arena-sprite__ground" aria-hidden="true" />}
            {size && <span className="arena-sprite__shadow" aria-hidden="true"><img src={natural.src} alt="" /></span>}
            <Sprite pokemon={pokemon} back={back} alt={alt} className="arena-sprite__img" onLoad={handleLoad} />
        </div>
    );
};

export default ArenaSprite;

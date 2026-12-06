import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Sprite, { spriteOf } from "../pokemon/Sprite";
import { contentBox, isAnimated } from "../../utils/spriteBox";
import "./ArenaSprite.css";

/** Sin poder medir una imagen fija: se amplía y se baja lo que suele traer de margen. */
const STATIC_FALLBACK = { boost: 1.3, drop: 0.14 };

/**
 * Pokemon "de pie" en su hueco: a su tamaño real por un factor fijo (así un Onix se ve más grande que un
 * Pidgey), sin deformarse, con un tope y con los pies en el suelo. Debajo, dos sombras sacadas de su
 * propia silueta (siempre centradas en el pokemon): la proyectada, tumbada hacia atrás, y la de contacto,
 * muy aplastada bajo los pies.
 *
 * Los GIF animados de Negro/Blanco ya vienen recortados al pokemon. Las imágenes fijas (6.ª generación en
 * adelante) traen margen transparente: se mide el contorno del dibujo (utils/spriteBox.js) y se escala y
 * coloca ese contorno, no la imagen entera.
 *
 * El factor y el tope salen de variables CSS del hueco (--sprite-scale, --sprite-max: veces el ancho del
 * hueco), distintas en la arena para el rival (lejos) y el tuyo (cerca) y en las filas de la caja.
 * boxClass: clase del hueco (en la arena, la de la tarjeta; en la caja, la de la fila).
 */
const ArenaSprite = ({ pokemon, back = false, alt = "", onLoad, boxClass = "pokemon-card__sprite", loading }) => {
    const boxRef = useRef(null);
    // Última imagen cargada: una medida que llega tarde de otra anterior no cuenta
    const latest = useRef(null);
    // Imagen cargada: { w, h, src, box } (tamaño natural y contorno del dibujo, si es fija y se ha podido medir)
    const [natural, setNatural] = useState(null);
    const [size, setSize] = useState(null);
    const key = `${spriteOf(pokemon, { back }) || ""}|${pokemon?.id}|${pokemon?.shiny}|${back}`;

    // Otro pokemon: hasta que cargue no se sabe su tamaño (ni se enseña la sombra del anterior)
    useEffect(() => {
        latest.current = null;
        setNatural(null);
        setSize(null);
    }, [key]);

    const measure = useCallback(() => {
        const el = boxRef.current;
        if (!el || !natural) return;
        const style = getComputedStyle(el);
        const scale = parseFloat(style.getPropertyValue("--sprite-scale")) || 1.5;
        const max = parseFloat(style.getPropertyValue("--sprite-max")) || 1;
        const cap = el.clientWidth * max;
        const { w, h, box } = natural;
        const fixed = !isAnimated(natural.src);
        if (fixed && box) {
            // Lo que cuenta es el dibujo: se escala como si fuera un GIF recortado y se coloca por él
            const cw = box.x1 - box.x0;
            const ch = box.y1 - box.y0;
            const s = scale * Math.min(1, cap / (Math.max(cw, ch) * scale));
            setSize({
                w: Math.round(w * s), h: Math.round(h * s),
                dx: Math.round((w / 2 - (box.x0 + box.x1) / 2) * s), dy: Math.round((h - box.y1) * s),
            });
            return;
        }
        const boost = fixed ? STATIC_FALLBACK.boost : 1;
        const s = scale * boost * Math.min(1, (cap * boost) / (Math.max(w, h) * scale * boost));
        setSize({ w: Math.round(w * s), h: Math.round(h * s), dx: 0, dy: fixed ? Math.round(h * s * STATIC_FALLBACK.drop) : 0 });
    }, [natural]);

    useLayoutEffect(measure, [measure]);
    useEffect(() => {
        const el = boxRef.current;
        if (!el || typeof ResizeObserver === "undefined") return undefined;
        const observer = new ResizeObserver(() => measure());
        observer.observe(el);
        return () => observer.disconnect();
    }, [measure]);

    const handleLoad = (event) => {
        const img = event.currentTarget;
        const src = img.currentSrc || img.src;
        const base = { w: img.naturalWidth || 96, h: img.naturalHeight || 96, src, box: null };
        latest.current = src;
        onLoad?.(event);
        if (isAnimated(src)) {
            setNatural(base);
            return;
        }
        // Imagen fija: primero se mide su dibujo (si no se puede, ajuste aproximado)
        contentBox(src).then((box) => { if (latest.current === src) setNatural({ ...base, box }); });
    };

    const style = size ? { "--sw": `${size.w}px`, "--sh": `${size.h}px`, "--dx": `${size.dx}px`, "--dy": `${size.dy}px` } : undefined;
    return (
        <div ref={boxRef} className={`${boxClass} arena-sprite` + (size ? " sized" : "")} style={style}>
            {/* Sombras sacadas de su propia silueta: siempre centradas en el pokemon (no en el hueco) */}
            {size && <span className="arena-sprite__shadow" aria-hidden="true"><img src={natural.src} alt="" /></span>}
            {size && <span className="arena-sprite__shadow contact" aria-hidden="true"><img src={natural.src} alt="" /></span>}
            <Sprite pokemon={pokemon} back={back} alt={alt} className="arena-sprite__img" onLoad={handleLoad} loading={loading} />
        </div>
    );
};

export default ArenaSprite;

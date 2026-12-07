import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Sprite from "../pokemon/Sprite";
import { spriteOf } from "../../utils/sprites";
import { contentBox, isAnimated } from "../../utils/spriteBox";
import "./ArenaSprite.css";

/** Sin poder medir una imagen fija: se amplía y se baja lo que suele traer de margen. */
const STATIC_FALLBACK = { boost: 1.3, drop: 0.14 };

/**
 * Pokemon "de pie" en su hueco: a su tamaño real por un factor fijo (así un Onix se ve más grande que un
 * Pidgey), sin deformarse, con un tope y con los pies en el suelo. Debajo, su sombra: su propia silueta
 * en gris, tumbada hacia atrás desde los pies (siempre centrada en el pokemon).
 *
 * Los GIF animados de Negro/Blanco ya vienen recortados al pokemon. Las imágenes fijas (6.ª generación en
 * adelante) traen margen transparente: se mide el contorno del dibujo (utils/spriteBox.js) y se escala y
 * coloca ese contorno, no la imagen entera.
 *
 * El factor y el tope salen de variables CSS del hueco (--sprite-scale, --sprite-max: veces el ancho del
 * hueco; --sprite-max-h: veces su alto, si no puede salirse por arriba), distintas en la arena para el
 * rival (lejos) y el tuyo (cerca) y en cada sitio donde sale un pokemon (tarjetas, caja, guardería...).
 * boxClass: clase del hueco, que le da el tamaño. pokemon, o bien src + id (+ shiny), como en Sprite.
 */
const ArenaSpriteBox = ({ pokemon, src, id, shiny, back = false, alt = "", onLoad, boxClass = "pokemon-card__sprite", loading }) => {
    const boxRef = useRef(null);
    // Última imagen cargada: una medida que llega tarde de otra anterior no cuenta
    const latest = useRef(null);
    // Imagen cargada: { w, h, src, box } (tamaño natural y contorno del dibujo, si es fija y se ha podido medir)
    const [natural, setNatural] = useState(null);
    const [size, setSize] = useState(null);

    const measure = useCallback(() => {
        const el = boxRef.current;
        if (!el || !natural) return;
        const style = getComputedStyle(el);
        const scale = parseFloat(style.getPropertyValue("--sprite-scale")) || 1.5;
        const max = parseFloat(style.getPropertyValue("--sprite-max")) || 1;
        const maxH = parseFloat(style.getPropertyValue("--sprite-max-h"));
        // Tope del lado mayor por el ancho del hueco y, si se pide, del alto por su altura
        const capW = el.clientWidth * max;
        const capH = maxH > 0 ? el.clientHeight * maxH : Infinity;
        const fit = (bw, bh) => Math.min(scale, capW / Math.max(bw, bh), capH / bh);
        const { w, h, box } = natural;
        const fixed = !isAnimated(natural.src);
        if (fixed && box) {
            // Lo que cuenta es el dibujo: se escala como si fuera un GIF recortado y se coloca por él
            const cw = box.x1 - box.x0;
            const ch = box.y1 - box.y0;
            const s = fit(cw, ch);
            setSize({
                w: Math.round(w * s), h: Math.round(h * s),
                dx: Math.round((w / 2 - (box.x0 + box.x1) / 2) * s), dy: Math.round((h - box.y1) * s),
                cw: Math.round(cw * s),
            });
            return;
        }
        const boost = fixed ? STATIC_FALLBACK.boost : 1;
        const s = fixed ? fit(w / boost, h / boost) * boost : fit(w, h);
        setSize({
            w: Math.round(w * s), h: Math.round(h * s), dx: 0, dy: fixed ? Math.round(h * s * STATIC_FALLBACK.drop) : 0,
            cw: Math.round((w * s) / boost),
        });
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

    // --cw: ancho del dibujo (sin el margen de las imágenes fijas), para el suelo
    const style = size ? { "--sw": `${size.w}px`, "--sh": `${size.h}px`, "--dx": `${size.dx}px`, "--dy": `${size.dy}px`, "--cw": `${size.cw}px` } : undefined;
    return (
        <div ref={boxRef} className={`${boxClass} arena-sprite` + (size ? " sized" : "")} style={style}>
            {/* Suelo (solo en la arena): un óvalo claro centrado bajo sus pies */}
            {size && <span className="arena-sprite__ground" aria-hidden="true" />}
            {/* Sombra sacada de su propia silueta: siempre centrada en el pokemon (no en el hueco) */}
            {size && <span className="arena-sprite__shadow" aria-hidden="true"><img src={natural.src} alt="" /></span>}
            <Sprite pokemon={pokemon} src={src} id={id} shiny={shiny} back={back} alt={alt} className="arena-sprite__img" onLoad={handleLoad} loading={loading} />
        </div>
    );
};

/**
 * Con otro pokemon se monta de nuevo (key): empieza sin medida ni sombra del anterior. Reiniciar el estado
 * con un efecto no vale: si la imagen ya estaba en caché, puede cargar antes del efecto, que borraría
 * su medida, y el pokemon se quedaría oculto.
 */
const ArenaSprite = (props) => {
    const { pokemon, src, id, shiny, back = false } = props;
    const key = `${src ?? spriteOf(pokemon, { back }) ?? ""}|${id ?? pokemon?.id}|${shiny ?? pokemon?.shiny}|${back}`;
    return <ArenaSpriteBox key={key} {...props} />;
};

export default ArenaSprite;

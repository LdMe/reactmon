import { useRef } from "react";
import { Plus, Tag } from "lucide-react";
import Sprite from "./Sprite";
import GradeBadge from "./GradeBadge";
import { cap } from "../../utils/battleEvents";
import "./PokeSlot.css";

/** Lo que hay que mantener pulsado para que cuente como pulsación larga. */
const LONG_PRESS_MS = 450;
/** Si el dedo se mueve más que esto (está desplazando la pantalla), no es pulsación larga. */
const LONG_PRESS_SLOP = 10;

/**
 * Hueco de un pokemon (equipo, PC, tira del mapa): sprite, nivel, vida y marcas (shiny, favorito,
 * calidad, en venta). Sin `pokemon`, hueco libre con un "+".
 *   variant   "team" (más grande, con vida) | "box" (rejilla del PC, compacto)
 *   state     clases extra: "selected", "target" (se puede soltar/tocar aquí), "dim", "picked", "drop"
 *   lead      marca "1º" (el que sale a combatir)
 *   onLongPress  mantener pulsado (elegir varios)
 *   drag      manejadores de arrastrar y soltar (solo con ratón), se pasan tal cual al botón
 */
const PokeSlot = ({ pokemon = null, variant = "box", state = "", lead = false, showHp = variant === "team", showName = false,
    onClick, onLongPress, drag = {}, label, disabled = false, title }) => {
    const timer = useRef(null);
    const fired = useRef(false);
    const start = useRef(null);
    const cancel = () => {
        clearTimeout(timer.current);
        timer.current = null;
    };
    const press = onLongPress ? {
        onPointerDown: (e) => {
            if (e.button > 0) return;
            fired.current = false;
            start.current = { x: e.clientX, y: e.clientY };
            cancel();
            timer.current = setTimeout(() => {
                timer.current = null;
                fired.current = true;
                navigator.vibrate?.(15);
                onLongPress();
            }, LONG_PRESS_MS);
        },
        onPointerMove: (e) => {
            if (timer.current && start.current
                && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > LONG_PRESS_SLOP) cancel();
        },
        onPointerUp: cancel,
        onPointerLeave: cancel,
        onPointerCancel: cancel,
        onContextMenu: (e) => e.preventDefault(),
    } : {};
    // Tras una pulsación larga, el clic que llega al soltar no cuenta
    const click = (e) => {
        if (fired.current) {
            fired.current = false;
            return;
        }
        onClick?.(e);
    };

    const classes = ["poke-slot", variant, state].filter(Boolean).join(" ");
    if (!pokemon) {
        return (
            <button type="button" className={classes + " empty"} onClick={click} disabled={disabled} aria-label={label || "Hueco libre"} title={title} {...drag}>
                <Plus size={variant === "team" ? 22 : 16} aria-hidden="true" />
            </button>
        );
    }

    const ratio = pokemon.maxHp ? pokemon.hp / pokemon.maxHp : 0;
    const tone = ratio > 0.5 ? "ok" : ratio > 0.2 ? "warn" : "low";
    return (
        <button type="button" className={classes + (pokemon.hp === 0 ? " fainted" : "")} onClick={click} disabled={disabled}
            aria-label={label || `${cap(pokemon.name)}, nivel ${pokemon.level}`} title={title} {...press} {...drag}>
            <Sprite pokemon={pokemon} alt="" loading="lazy" draggable={false} className="poke-slot__img" />
            <span className="poke-slot__level">{showName ? `Nv ${pokemon.level}` : pokemon.level}</span>
            <span className="poke-slot__marks" aria-hidden="true">
                {lead && <span className="poke-slot__lead">1º</span>}
                {pokemon.shiny && <span className="poke-slot__shiny">★</span>}
                {pokemon.favorite && <span className="poke-slot__fav">♥</span>}
                {pokemon.listed && <span className="poke-slot__listed"><Tag size={10} /></span>}
            </span>
            {pokemon.grade && variant === "box" && <GradeBadge grade={pokemon.grade} className="poke-slot__grade" />}
            {showName && <span className="poke-slot__name">{cap(pokemon.name)}</span>}
            {showHp &&
                <span className={`poke-slot__hp ${tone}`} aria-hidden="true"><span style={{ width: `${ratio * 100}%` }} /></span>}
        </button>
    );
};

export default PokeSlot;

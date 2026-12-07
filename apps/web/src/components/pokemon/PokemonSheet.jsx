import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Modal from "../modal/Modal";
import Pokemon from "./PokemonComponent";
import { cap } from "../../utils/battleEvents";
import "./PokemonSheet.css";
import GradeBadge from "./GradeBadge";
import GenderIcon from "./GenderIcon";

/** Lo que hay que deslizar en horizontal para pasar de pokemon. */
const SWIPE = 60;

/**
 * Ficha completa de un pokemon en una ventana. Con flechas, las teclas ← → o deslizando a los lados
 * se pasa al anterior o al siguiente de `list` sin cerrarla: las estadísticas quedan siempre en el
 * mismo sitio y es fácil compararlas. footer(pokemon): botones fijos abajo.
 * pokemonProps: lo que se pasa a la ficha (reordenar movimientos, quitar objeto, mostrar PS...).
 * inline: en un panel de la página (columna lateral en pantallas anchas) en vez de en una ventana.
 */
const PokemonSheet = ({ list, index, onIndex, onClose, footer = null, pokemonProps = {}, where = null, showSellPrice = true, inline = false }) => {
    const pokemon = list[index];
    const touch = useRef(null);
    const direction = useRef("");
    const go = (step) => {
        const next = index + step;
        if (next < 0 || next >= list.length) return;
        direction.current = step > 0 ? "from-right" : "from-left";
        onIndex(next);
    };
    useEffect(() => {
        // En un panel, las flechas del teclado son para la página (no para pasar de pokemon)
        if (inline) return undefined;
        const onKey = (e) => {
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });
    if (!pokemon) return null;

    const onTouchStart = (e) => {
        // Arrastrar para reordenar movimientos no cuenta como deslizar
        if (e.target.closest(".moves-table__grip")) return;
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onTouchEnd = (e) => {
        if (!touch.current) return;
        const dx = e.changedTouches[0].clientX - touch.current.x;
        const dy = e.changedTouches[0].clientY - touch.current.y;
        touch.current = null;
        if (Math.abs(dx) > SWIPE && Math.abs(dx) > 1.5 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
    };

    const title = (
        <div className="sheet-nav">
            <button type="button" className="btn-ghost sheet-nav__arrow" onClick={() => go(-1)} disabled={index === 0} aria-label="Anterior">
                <ChevronLeft size={24} aria-hidden="true" />
            </button>
            <span className="sheet-nav__label">
                <strong>{cap(pokemon.name)} <GenderIcon gender={pokemon.gender} /></strong>
                <small>{where ? `${where} · ` : ""}{index + 1} de {list.length}</small>
            </span>
            <button type="button" className="btn-ghost sheet-nav__arrow" onClick={() => go(1)} disabled={index === list.length - 1} aria-label="Siguiente">
                <ChevronRight size={24} aria-hidden="true" />
            </button>
        </div>
    );

    const page = (
            <div className={"pokemon-sheet__page " + direction.current} key={pokemon._id} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
                <Pokemon data={pokemon} fullInfo={true} defaultClassName="sheet-detail" {...pokemonProps} />
                {pokemon.grade &&
                    <p className="sheet-quality muted small">
                        <GradeBadge grade={pokemon.grade} /> Calidad {pokemon.grade}
                        {pokemon.quality ? ` · stats ×${pokemon.quality.toFixed(2).replace(".", ",")} de media` : ""}
                        {showSellPrice && pokemon.sellPrice ? ` · se vende por ${pokemon.sellPrice} monedas` : ""}
                    </p>}
                {list.length > 1 && !inline && <p className="pokemon-sheet__hint muted">Desliza a los lados para ver el anterior o el siguiente.</p>}
            </div>
    );

    if (inline) {
        const actions = footer?.(pokemon);
        return (
            <aside className="panel pokemon-sheet inline" aria-label={`Ficha de ${cap(pokemon.name)}`}>
                <header className="pokemon-sheet__head">
                    {title}
                    {onClose &&
                        <button type="button" className="btn-ghost pokemon-sheet__close" onClick={onClose} aria-label="Cerrar la ficha">
                            <X size={18} aria-hidden="true" />
                        </button>}
                </header>
                <div className="pokemon-sheet__scroll">{page}</div>
                {actions && <footer className="pokemon-sheet__actions">{actions}</footer>}
            </aside>
        );
    }

    return (
        <Modal onClose={onClose} title={title} footer={footer?.(pokemon)} className="pokemon-sheet">
            {page}
        </Modal>
    );
};

export default PokemonSheet;

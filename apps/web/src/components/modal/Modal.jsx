import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import "./Modal.css"

/** Lo que hay que arrastrar hacia abajo el asa para cerrar la ventana. */
const CLOSE_DRAG = 90;

/**
 * Ventana modal: se cierra con el botón, al tocar fuera, con Escape o (en el móvil, donde sale desde
 * abajo) arrastrando hacia abajo el asa o el título.
 * title: cabecera fija; footer: botones fijos abajo, al alcance del pulgar; className: para el cuerpo.
 * Se pinta en <body> (portal): dentro de un panel con backdrop-filter o transform, `position: fixed`
 * quedaría relativo a ese panel y la ventana saldría recortada.
 */
const Modal = ({ children, onClose, title = null, footer = null, className = "" }) => {
    const [drag, setDrag] = useState(0);
    const start = useRef(null);
    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose?.();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    // Arrastrar hacia abajo desde el asa o el título
    const dragHandlers = {
        onTouchStart: (e) => { start.current = e.touches[0].clientY; },
        onTouchMove: (e) => {
            if (start.current === null) return;
            setDrag(Math.max(0, e.touches[0].clientY - start.current));
        },
        onTouchEnd: () => {
            if (start.current === null) return;
            start.current = null;
            if (drag > CLOSE_DRAG) onClose?.();
            setDrag(0);
        },
    };

    return createPortal(
        <div className="modal" onClick={onClose} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
            <div className={"modal-body" + (footer ? " with-footer" : "") + (className ? " " + className : "")}
                onClick={(e) => e.stopPropagation()}
                style={drag ? { transform: `translateY(${drag}px)`, transition: "none" } : undefined}>
                <div className="modal-handle" aria-hidden="true" {...dragHandlers}><span /></div>
                <button onClick={onClose} className="close-button btn-ghost" aria-label="Cerrar">
                    <X size={20} aria-hidden="true" />
                </button>
                {title && <header className="modal-title" {...dragHandlers}>{title}</header>}
                <div className="modal-content">{children}</div>
                {footer && <footer className="modal-footer">{footer}</footer>}
            </div>
        </div>,
        document.body,
    )
}

export default Modal;

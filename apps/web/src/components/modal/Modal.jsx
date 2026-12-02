import { useEffect } from "react";
import { X } from "lucide-react";
import "./Modal.css"

/** Ventana modal: se cierra con el botón, al tocar fuera o con Escape. */
const Modal = ({ children, onClose }) => {
    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose?.();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    return (
        <div className="modal" onClick={onClose} role="dialog" aria-modal="true">
            <div className="modal-body" onClick={(e) => e.stopPropagation()}>
                <button onClick={onClose} className="close-button btn-ghost" aria-label="Cerrar">
                    <X size={20} aria-hidden="true" />
                </button>
                {children}
            </div>
        </div>
    )
}

export default Modal;

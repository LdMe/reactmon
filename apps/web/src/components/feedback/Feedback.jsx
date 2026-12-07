import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import Modal from "../modal/Modal";
import "./Feedback.css";

/** Lo que dura a la vista un aviso. Los de error, algo más. */
const TOAST_MS = 4000;
const ERROR_MS = 6000;
const ICONS = { ok: CheckCircle2, error: AlertTriangle, info: Info };

const FeedbackContext = createContext({
    notify: () => { },
    confirm: async () => false,
});

/**
 * Avisos y confirmaciones del juego, iguales en todas las pantallas (en lugar de `alert()` y `confirm()`
 * del navegador y de un aviso distinto en cada pantalla).
 *   notify(type, text)  aviso flotante arriba ("ok" | "error" | "info"); se va solo o tocándolo
 *   confirm(opciones)   ventana de confirmar; devuelve una promesa con true (aceptar) o false
 */
export const FeedbackProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);
    const [dialog, setDialog] = useState(null);
    const nextId = useRef(0);

    const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
    const notify = useCallback((type, text) => {
        if (!text) return;
        const id = ++nextId.current;
        // Como mucho tres a la vez; el mismo texto no se repite
        setToasts((list) => [...list.filter((t) => t.text !== text), { id, type: type || "info", text }].slice(-3));
        setTimeout(() => dismiss(id), type === "error" ? ERROR_MS : TOAST_MS);
    }, [dismiss]);

    const confirm = useCallback((options) => new Promise((resolve) => {
        const opts = typeof options === "string" ? { message: options } : options;
        setDialog({ ...opts, resolve });
    }), []);
    const answer = (value) => {
        dialog?.resolve(value);
        setDialog(null);
    };

    const value = useMemo(() => ({ notify, confirm }), [notify, confirm]);
    return (
        <FeedbackContext.Provider value={value}>
            {children}
            {toasts.length > 0 && createPortal(
                <div className="toast-stack" role="status" aria-live="polite">
                    {toasts.map((t) => {
                        const Icon = ICONS[t.type] || Info;
                        return (
                            <button key={t.id} type="button" className={"toast-float " + t.type} onClick={() => dismiss(t.id)}>
                                <Icon size={20} aria-hidden="true" />
                                <span>{t.text}</span>
                                <X size={16} aria-hidden="true" className="toast-float__close" />
                            </button>
                        );
                    })}
                </div>,
                document.body,
            )}
            {dialog &&
                <Modal onClose={() => answer(false)} className="confirm-dialog"
                    title={<h2>{dialog.title || "¿Seguro?"}</h2>}
                    footer={<>
                        <button type="button" className="btn-ghost" onClick={() => answer(false)}>{dialog.cancelLabel || "Cancelar"}</button>
                        <button type="button" className={dialog.danger ? "btn-danger-solid" : "btn-primary"} onClick={() => answer(true)} autoFocus>
                            {dialog.confirmLabel || "Aceptar"}
                        </button>
                    </>}>
                    {dialog.message && <p className="confirm-dialog__text">{dialog.message}</p>}
                    {dialog.note && <p className="muted small">{dialog.note}</p>}
                </Modal>}
        </FeedbackContext.Provider>
    );
};

/** notify(type, text): aviso flotante. */
export const useToast = () => useContext(FeedbackContext).notify;

/**
 * confirm({ title, message, note, confirmLabel, cancelLabel, danger }) o confirm("texto"):
 * promesa con true si se acepta.
 */
export const useConfirm = () => useContext(FeedbackContext).confirm;

/**
 * Para las pantallas que guardan su aviso en un estado ({ type, text }): lo saca como aviso flotante
 * y vacía el estado (onClose). Así basta con cambiar el `<p className="toast">` por `<Toast ... />`.
 */
export const Toast = ({ message, onClose }) => {
    const notify = useToast();
    useEffect(() => {
        if (!message?.text) return;
        notify(message.type, message.text);
        onClose?.();
    }, [message]); // eslint-disable-line react-hooks/exhaustive-deps
    return null;
};

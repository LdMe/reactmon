import { createContext, useContext } from "react";

/** Contexto de los avisos y confirmaciones (lo da FeedbackProvider, en Feedback.jsx). */
export const FeedbackContext = createContext({
    notify: () => { },
    confirm: async () => false,
});

/** notify(type, text): aviso flotante. */
export const useToast = () => useContext(FeedbackContext).notify;

/**
 * confirm({ title, message, note, confirmLabel, cancelLabel, danger }) o confirm("texto"):
 * promesa con true si se acepta.
 */
export const useConfirm = () => useContext(FeedbackContext).confirm;

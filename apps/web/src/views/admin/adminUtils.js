import { createContext, useContext, useEffect, useRef, useState } from "react";

/**
 * Piezas comunes del panel de administración.
 * AdminContext: { notify(text, type), data: { species, habitats, types, items, zones, settings }, reload(key), goTo(tab, id) }
 */
export const AdminContext = createContext(null);
export const useAdmin = () => useContext(AdminContext);

/** Ejecuta una llamada al API y avisa del resultado. Devuelve los datos o null si hubo error. */
export const useAction = () => {
    const { notify } = useAdmin();
    const [busy, setBusy] = useState(false);
    const run = async (promise, okText) => {
        setBusy(true);
        const data = await promise;
        setBusy(false);
        if (data?.error) {
            notify(data.error, "error");
            return null;
        }
        if (okText) notify(okText, "ok");
        return data;
    };
    return [run, busy];
};

/** Fecha relativa corta en castellano ("hace 3 h"). */
export const timeAgo = (date) => {
    if (!date) return "nunca";
    const seconds = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return "ahora";
    const units = [[60, "min"], [24, "h"], [30, "d"], [12, "meses"]];
    let value = seconds / 60;
    for (const [size, label] of units) {
        if (value < size) return `hace ${Math.floor(value)} ${label}`;
        value /= size;
    }
    return `hace ${Math.floor(value)} años`;
};

/** Ruta de la imagen de día tal como se guarda en la zona (para enseñarla, dayImage de utils/zoneArt). */
export const zoneImage = (zone) => zone.image || `/${zone.name.toLowerCase().replace(/\s/g, "-")}.png`;

/** Nombre bonito de una especie (los de PokeAPI van en minúsculas y con guiones). */
export const speciesLabel = (name = "") => name.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

/**
 * Cambios sin guardar de un formulario: compara con el original, avisa al padre con el borrador
 * (para que la lista lo refleje) y pide confirmación al cerrar la pestaña.
 */
export const useUnsaved = (form, original, onDraft) => {
    const json = JSON.stringify(form);
    const dirty = json !== JSON.stringify(original);
    // Solo se avisa cuando cambia el contenido (el objeto puede ser nuevo en cada render)
    const sent = useRef(null);
    useEffect(() => {
        const key = dirty ? json : null;
        if (sent.current === key) return;
        sent.current = key;
        onDraft?.(dirty ? form : null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [json, dirty]);
    useEffect(() => () => onDraft?.(null), []); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (!dirty) return undefined;
        const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);
    return dirty;
};

/** Antes de cambiar de elemento con cambios sin guardar. */
export const confirmDiscard = (draft) => !draft || window.confirm("Tienes cambios sin guardar. ¿Descartarlos?");

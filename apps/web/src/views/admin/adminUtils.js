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

/**
 * Nivel escrito (gimnasios, zonas) → nivel al que se juega en un acto (0, 1 o 2), con la curva de la API
 * (`data.levels`, ver regions.js: es la misma cuenta).
 */
export const playLevel = (level, act = 0, levels = null) => {
    const curve = levels?.curve;
    const bands = levels?.bands;
    if (!curve?.length || !bands?.length) return level;
    const w = Number(level) || 0;
    let first;
    if (w <= curve[0][0]) first = w;
    else if (w >= curve.at(-1)[0]) first = curve.at(-1)[1] + (w - curve.at(-1)[0]) / 2;
    else {
        const i = curve.findIndex(([x]) => x >= w);
        const [w0, l0] = curve[i - 1];
        const [w1, l1] = curve[i];
        first = l0 + (w - w0) * (l1 - l0) / (w1 - w0);
    }
    const clamp = (n) => Math.min(100, Math.max(1, Math.round(n)));
    if (!act) return clamp(first);
    const [from, to] = bands[0];
    const [low, high] = bands[Math.min(act, bands.length - 1)];
    return clamp(low + (Math.max(from, first) - from) * (high - low) / (to - from));
};

/** «20 → 25 en la partida (acto II: 50 → 54 · III: 75 → 79)» para un nivel escrito y lo que sube al ganarlo. */
export const playLevelsText = (level, bonus, levels) => {
    if (!levels?.curve) return "";
    const pair = (act) => {
        const fight = playLevel(level, act, levels);
        const cap = bonus > 0 ? playLevel(Number(level) + Number(bonus), act, levels) : fight;
        return cap > fight ? `${fight} → ${cap}` : `${fight} (no sube)`;
    };
    return `En la partida: ${pair(0)} · en el acto II: ${pair(1)} · en el III: ${pair(2)}`;
};

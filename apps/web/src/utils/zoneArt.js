/**
 * Imágenes de las zonas y la noche del juego.
 * - De 21:00 a 7:00 (hora de España, como en el servidor) es de noche: se usa la imagen de noche de la
 *   zona o, si no tiene, la de día oscurecida con CSS (clase `night-filter`).
 * - Las imágenes subidas desde el panel las sirve la API (/api/uploads/...): van con su dominio delante.
 */
import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_BACKEND_HOST || "";
export const NIGHT = { timeZone: "Europe/Madrid", start: 21, end: 7 };

/** Ruta de una imagen tal cual se puede usar en src/url(). */
export const assetUrl = (path) => (typeof path === "string" && path.startsWith("/api/") ? `${API_URL}${path}` : path);

/** Imagen de día de una zona (sin imagen propia, la de /public con su nombre). */
export const dayImage = (zone) => assetUrl(zone?.image) || (zone?.name ? `/${zone.name.toLowerCase().replace(/\s/g, "-")}.png` : null);

/** Lo que se pinta: { src, filter } (filter = oscurecer la de día porque no hay de noche). */
export const zoneArt = (zone, night) => {
    if (night && zone?.nightImage) return { src: assetUrl(zone.nightImage), filter: false };
    return { src: dayImage(zone), filter: Boolean(night) };
};

export const isNightAt = (date = new Date()) => {
    const hour = Number(new Intl.DateTimeFormat("es-ES", { hour: "numeric", hourCycle: "h23", timeZone: NIGHT.timeZone }).format(date));
    return hour >= NIGHT.start || hour < NIGHT.end;
};

/** true de noche; se actualiza cada minuto. */
export const useNight = () => {
    const [night, setNight] = useState(() => isNightAt());
    useEffect(() => {
        const timer = setInterval(() => setNight(isNightAt()), 60 * 1000);
        return () => clearInterval(timer);
    }, []);
    return night;
};

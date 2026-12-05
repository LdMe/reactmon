/** Cuánto falta hasta `until`, en corto: "45 min", "5 h", "3 días". */
export const timeLeft = (until, now = Date.now()) => {
    const ms = new Date(until).getTime() - now;
    if (ms <= 0) return "nada";
    const minutes = Math.ceil(ms / 60000);
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 48) return `${hours} h`;
    return `${Math.floor(hours / 24)} días`;
};

/** Texto de cuándo acaba un producto estrella: "termina en 5 h". */
export const endsIn = (until, now = Date.now()) => `termina en ${timeLeft(until, now)}`;

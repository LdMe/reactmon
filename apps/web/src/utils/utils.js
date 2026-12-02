const getName = (element, lang = "es") => {
    const translated = element?.names?.find((name) => name.language?.name === lang)?.name;
    return translated || element?.name;
}

/** Nombre en castellano del primer movimiento pendiente de un pokemon. */
const pendingMoveLabel = (pokemon) => {
    const name = pokemon.pendingMoves?.[0];
    const data = pokemon.pendingMoveData?.find((move) => move.name === name);
    return data ? getName(data) : name;
}
/**
 * Color según el multiplicador individual (de 0,75 a 1,25): rojo si es peor, verde si es mejor.
 * `bar`: colores más vivos para barras (el neutro es azul en vez de negro).
 */
const getMultiplierColor = (multiplier, bar = false) => {
    const m = multiplier || 1;
    if (m > 1.05) return bar ? "var(--green)" : "rgb(0," + Math.round((m - 1) / 0.25 * 160) + ",0)";
    if (m < 0.95) return bar ? "var(--danger)" : "rgb(" + Math.round((1 - m) / 0.25 * 220) + ",0,0)";
    return bar ? "var(--blue)" : "inherit";
}
const getStatWithMultiplier = (stat) => {
    return Math.round(stat.base_stat * (stat.multiplier || 1));
}
/**
 * Estadística a un nivel, igual que en el servidor (battle/snapshot.js y statsController.js):
 * base · 2 · nivel / 100 + 5, o para los PS base · 2 · nivel / 100 + nivel + 10.
 */
const statAtLevel = (stat, level = 1, hp = false) => {
    const base = stat.base_stat * (stat.multiplier || 1);
    if (hp) return Math.floor(0.01 * 2 * Math.floor(base) * level) + 10 + level;
    return Math.floor(2 * base * level / 100) + 5;
}
/** Clase de daño de un movimiento: físico (ataque/defensa), especial (at./def. esp.) o de estado. */
const DAMAGE_CLASSES = { physical: "Físico", special: "Especial", status: "Estado" };
const damageClassLabel = (damageClass) => DAMAGE_CLASSES[damageClass?.name ?? damageClass] || "";
/**
 * Cantidad abreviada para espacios pequeños: 950, 1.2k, 12k, 123k, 1.2M...
 * Se trunca (no se redondea hacia arriba) para no mostrar más dinero del que hay.
 */
const formatCompact = (value) => {
    const n = Math.floor(Number(value) || 0);
    const abs = Math.abs(n);
    const units = [[1e9, "B"], [1e6, "M"], [1e3, "k"]];
    for (const [size, suffix] of units) {
        if (abs >= size) {
            const scaled = abs / size;
            const shown = scaled < 10 ? Math.floor(scaled * 10) / 10 : Math.floor(scaled);
            return (n < 0 ? "-" : "") + String(shown) + suffix;
        }
    }
    return String(n);
}
export { formatCompact, damageClassLabel, getName, pendingMoveLabel, getMultiplierColor, getStatWithMultiplier, statAtLevel }

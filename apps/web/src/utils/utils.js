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
const getMultiplierColor = (multiplier) => {
    if(!multiplier) return "black";
    // multiplier goes from 0.75 to 1.25
    if (multiplier > 1) {
        // return color between black and green
        const green = (multiplier - 1) / 0.25 * 255;
        return "rgb(0," + green + ",0)";

    }
    if (multiplier < 1) {
        // return color between black and red .
        const red = (1 - multiplier) / 0.25 * 255;
        return "rgb(" + red + ",0,0)";

    }
    return "black";
}
const getStatWithMultiplier = (stat) => {
    return Math.round(stat.base_stat * (stat.multiplier || 1));
}
export { getName, pendingMoveLabel, getMultiplierColor, getStatWithMultiplier }





function misPokemonsReducer(misPokemons, action) {
    switch (action.type) {
        case "add":
            return [...misPokemons, action.payload];
        case "remove":
            return misPokemons.filter((pokemon) => pokemon._id !== action.payload._id);
        case "update":
            return misPokemons.map((pokemon) => {
                if (pokemon._id === action.payload._id) {
                    return action.payload;
                }
                return pokemon;
            });
        case "set":
            return action.payload;
        default:
            return misPokemons;
    }
}

export default misPokemonsReducer;
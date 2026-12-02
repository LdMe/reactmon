/**
 * Modelo para guardar los datos de los gimnasios
 * Las medallas se guardan en el usuario (user.badges) al ganar el gimnasio.
 * cada gimnasio tiene un lider (un array de plantillas de pokemons), un campeón (el último jugador que ganó el gimnasio) y un nivel máximo para los pokemons que se pueden usar en el gimnasio
 */

import mongoose, { Schema } from "mongoose";

const gymSchema = new Schema({
    name: String,
    types:[
        {
            type: Schema.Types.ObjectId,
            ref: "Type",
        },
    ],
    trainers : [
        {
            "name": String,
            "pokemons": [
                {
                    level: Number,
                    id: String,
                    name: String,
                }
            ]
        }
    ],
    leaderPokemons: [
        {
        level: Number,
        _id: {
            type: Schema.Types.ObjectId,
            ref: "PokemonTemplate",
        },
        }
    ],
    championPokemons: [
        {
            type: Schema.Types.ObjectId,
            ref: "Pokemon",
        },
    ],
    maxLevel: Number,
    /** Liga Pokémon: sin zona; se entra con las medallas necesarias (ver Ajustes) */
    league: { type: Boolean, default: false },
    zone: {
        type: Schema.Types.ObjectId,
        ref: "Zone",
    }
});

gymSchema.pre("find",  function () {
    this.populate("types");
}).pre("findOne",  async function () {
    this.populate("types");
})
const Gym = mongoose.model("Gym", gymSchema);
export default Gym;
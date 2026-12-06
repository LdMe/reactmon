/**
 * Modelo para guardar los datos de los gimnasios
 * Las medallas se guardan en el usuario (user.badges) al ganar el gimnasio.
 * cada gimnasio tiene un lider (un array de plantillas de pokemons), un campeón (el último jugador que ganó el gimnasio) y un nivel máximo para los pokemons que se pueden usar en el gimnasio
 */

import mongoose, { Schema } from "mongoose";

const gymSchema = new Schema({
    name: String,
    // Región de la Liga (content/regions.js); los gimnasios normales son de la región de su zona
    region: { type: String, default: undefined },
    // Aspecto del líder (clave de content/appearances.js); sin él, el de su nombre por defecto (ver style.js)
    sprite: { type: String, default: null },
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
    /** Líder (nombre) y lo que dice al empezar, si pierde (after) y si gana (win). Lo que falte, de su tipo (trainerLines.js) */
    leader: { type: String, default: '' },
    dialogue: {
        before: { type: String, default: '' },
        after: { type: String, default: '' },
        win: { type: String, default: '' },
    },
    /**
     * Premios al ganarlo por primera vez (además de la medalla y el dinero de siempre):
     * levelBonus: cuánto sube el nivel máximo sobre el del gimnasio (null = el de Ajustes; 0 = no sube);
     * items: objetos [{ item, quantity }]; pokemon: un pokemon de regalo { species, level }; pack: un sobre.
     */
    rewards: {
        levelBonus: { type: Number, default: null },
        items: { type: [{ _id: false, item: String, quantity: Number }], default: [] },
        pokemon: { species: { type: String, default: '' }, level: { type: Number, default: 0 } },
        pack: { type: String, default: '' },
    },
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
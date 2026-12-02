import mongoose, { Schema } from "mongoose";
import { getSettings } from "../settings.js";

const userSchema = new Schema({
    username: {
        type: String,
        unique: true,
    },
    password:
    {
        type: String,
    },
    pokemons:
        [
            {
                type: Schema.Types.ObjectId,
                ref: "Pokemon"
            }
        ],
    savedPokemons:
        [
            {
                type: Schema.Types.ObjectId,
                ref: "Pokemon"
            }
        ],
    enemies: [

        {
            type: Schema.Types.ObjectId,
            ref: "Pokemon"
        },
    ],
    role: {
        type: String,
        default: "user"
    },
    isConnected: {
        type: Boolean,
        default: false
    },
    lastLogin: {
        type: Date,
        default: Date.now
    },
    activeTime: {
        type: Number,
        default: 0
    },
    loginCount: {
        type: Number,
        default: 0
    },
    maxLevel: {
        type: Number,
        default: () => getSettings().startingMaxLevel
    },
    seenPokemons: {
        type: Array,
        default: []
    },
    capturedPokemons: {
        type: Array,
        default: []
    },
    zone: {
        type: String,
        default: () => getSettings().startZone
    },
    money: {
        type: Number,
        default: () => getSettings().startingMoney,
    },
    /** Mochila: clave del objeto (ver src/items.js) -> cantidad */
    items: {
        type: Map,
        of: Number,
        default: () => ({ ...getSettings().startingItems }),
    },
    /** Medallas: un gimnasio ganado por primera vez */
    badges: [{
        gym: { type: Schema.Types.ObjectId, ref: "Gym" },
        name: String,
        zone: String,
        date: { type: Date, default: Date.now },
    }],
    ironMan: {
        type: Boolean,
        default: false
    },
    hardcore: {
        type: Boolean,
        default: false
    }
}, { strict: false });

userSchema.pre("save", function () {
    if(this.zone === null){
        this.zone = getSettings().startZone;
    }
})
const User = mongoose.model('User', userSchema);

export default User;
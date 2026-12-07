/*
Modelo para guardar los datos de los pokemones
datos minimos:
baseHp
name
sprites
types
moves
level
hp
maxHp
id
uniqueId

*/

import { BOND_START, bondInfo } from '../config/bond.js';
import mongoose,{Schema} from "mongoose";
import { ABILITIES, abilityOf } from "../battle/traits.js";
import { qualityOf, gradeOf } from "../config/quality.js";
import dotenv from "dotenv";

dotenv.config();

// Misma fórmula que battle/experience.js (aquí sin importarlo para evitar dependencias circulares)
const xpToNext = (level) => level * level + 10 * level;

const pokemonSchema = new Schema({
    baseHp: Number,
    name: String,
    sprites: Object,
    types: Array,
    activeMoves: [{
        type: Schema.Types.ObjectId,
        ref: "Move",
    }],
    moves: Array,
    level: Number,
    hp: Number,
    maxHp: Number,
    id: Number,
    evolutions: Array,
    stats: Array,
    shiny: Boolean,
    // Peso de PokeAPI en hectogramos (Patada baja, Hierba lazo...). Los antiguos lo toman de la plantilla
    weight: Number,
    // Habilidad (nombre de PokeAPI); los antiguos usan la primera no oculta de su especie (ver battle/traits.js)
    ability: { type: String, default: null },
    // Sexo: 'male', 'female' o null (sin sexo). Sin el campo = de antes de la cría (ver ensureGenders en breeding.js)
    gender: { type: String, enum: ['male', 'female', null] },
    // A la venta en el mercado (ver market.js): no se puede mover del PC, soltar, vender, intercambiar ni usar
    listed: { type: Boolean, default: false },
    // Tras perder un gimnasio que defendía: no puede volver a defender uno hasta esta fecha (ver domain.js)
    gymRestUntil: { type: Date, default: null },
    // Favorito: no se puede soltar ni intercambiar hasta quitarle la marca
    favorite: { type: Boolean, default: false },
    // Objeto equipado (clave de items.js) o null
    heldItem: { type: String, default: null },
    // Vínculo con su entrenador, de 0 a 255 (ver config/bond.js)
    friendship: { type: Number, default: BOND_START },
    species: Object,
    owner: {
        type: Schema.Types.ObjectId,
        ref: "User",
    },
    // Estado alterado (se mantiene entre combates hasta curarlo)
    status: {
        type: String,
        enum: [null, "burn", "poison", "paralysis", "sleep", "freeze"],
        default: null,
    },
    sleepTurns: { type: Number, default: 0 },
    // PP que quedan por movimiento (nombre -> PP); si falta, está lleno. Se recuperan en el Centro Pokémon o con objetos
    movePp: { type: Map, of: Number, default: {} },
    // Experiencia acumulada hacia el siguiente nivel (ver battle/experience.js)
    xp: { type: Number, default: 0 },
    // Movimientos que quiere aprender pero ya tiene cuatro: el jugador elige cuál olvidar
    pendingMoves: { type: [String], default: [] },
    // Solo para enemigos: de dónde sale. Solo los salvajes se pueden capturar,
    // y la regla de subida de nivel depende del origen.
    origin: {
        type: String,
        enum: ["wild", "trainer"],
    },
}, {
    // `id` es el número de especie, no el alias de _id que crea Mongoose
    id: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
});

/** Experiencia necesaria para el siguiente nivel (la usa el cliente para la barra). */
/** Calidad (media de los multiplicadores de las stats) y su nota C/B/A/S (ver config/quality.js). */
pokemonSchema.virtual('quality').get(function () {
    return Math.round(qualityOf(this) * 1000) / 1000;
});
pokemonSchema.virtual('grade').get(function () {
    return gradeOf(qualityOf(this));
});

pokemonSchema.virtual('xpNext').get(function () {
    return this.level ? xpToNext(this.level) : null;
});

/** Vínculo para la ficha: { value, hearts (0-5), label } (ver config/bond.js). */
pokemonSchema.virtual('bond').get(function () {
    return this.owner ? bondInfo(this.friendship) : null;
});

/** Habilidad con su nombre y descripción en castellano (ver battle/traits.js); `active`: si tiene efecto. */
pokemonSchema.virtual('abilityInfo').get(function () {
    const name = abilityOf(this);
    if (!name) return null;
    const known = ABILITIES[name];
    return { name, label: known?.[0] || name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '), description: known?.[1] || 'Sin efecto en este juego por ahora.', active: Boolean(known) };
});

/** Datos (nombre y traducciones) de los movimientos pendientes, para mostrarlos en castellano. */
pokemonSchema.virtual('pendingMoveData', {
    ref: 'Move',
    localField: 'pendingMoves',
    foreignField: 'name',
    options: { select: 'name names' },
});

pokemonSchema.pre("find",  function () {
     this.populate("activeMoves").populate("pendingMoveData");
    /* for(const move of this.activeMoves){
        await move.populate("type");
    } */
}).pre("findOne",  function () {
     this.populate("activeMoves").populate("pendingMoveData");
    
})

const Pokemon = mongoose.model('Pokemon', pokemonSchema);

export default Pokemon;

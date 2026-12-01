import mongoose, { Schema } from 'mongoose';

export const BATTLE_TTL_MS = 60 * 60 * 1000;

/**
 * Combate contra la máquina (salvaje, entrenador o gimnasio).
 * El Pokémon activo del jugador es siempre user.pokemons[0].
 */
const battleSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['wild', 'trainer', 'gym'], required: true },
    status: {
        type: String,
        enum: ['active', 'won', 'lost', 'fled', 'captured', 'abandoned'],
        default: 'active',
        index: true,
    },
    gym: { type: Schema.Types.ObjectId, ref: 'Gym' },
    trainerIndex: { type: Number, default: 0 },
    trainerName: String,
    enemyTeam: [{ type: Schema.Types.ObjectId, ref: 'Pokemon' }],
    enemyActive: { type: Number, default: 0 },
    /** `${pokemonId}:${movimiento}` -> PP restantes */
    pp: { type: Map, of: Number, default: {} },
    turn: { type: Number, default: 0 },
    log: { type: [Schema.Types.Mixed], default: [] },
    /** Pasada esta fecha el combate se da por abandonado. */
    expiresAt: { type: Date, default: () => new Date(Date.now() + BATTLE_TTL_MS) },
}, { timestamps: true });

// Mongo borra los combates un día después de caducar (antes los limpia el servicio al detectarlos).
battleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export default mongoose.model('Battle', battleSchema);

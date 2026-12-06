import mongoose, { Schema } from 'mongoose';

/**
 * Dominio de un gimnasio (o de la Liga de una región): quién lo defiende y con qué pokemon (ver domain.js).
 * Uno por gimnasio. Sin `owner` (o sin pokemon y con la reserva pasada), el gimnasio está libre.
 */
const gymDomainSchema = new Schema({
    gym: { type: Schema.Types.ObjectId, ref: 'Gym', required: true, unique: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    username: { type: String, default: null },
    /** Pokemon que lo defienden (siguen siendo del dueño, pero fuera de su equipo y su PC) */
    pokemons: { type: [Schema.Types.ObjectId], default: [] },
    /** Los que el dueño acepta apostar en los retos apostados */
    stakes: { type: [Schema.Types.ObjectId], default: [] },
    /** Cómo luchan (ver PERSONALITIES en battle/engine.js) */
    personality: { type: String, default: 'estratega' },
    since: { type: Date, default: null },
    /** Quien acaba de ganarlo tiene hasta esta fecha para elegir defensores (nadie más puede ocuparlo) */
    reservedUntil: { type: Date, default: null },
    defenses: { type: Number, default: 0 },
    /** Reto en curso: { battle, user, until }. Mientras dura no cambia nada del gimnasio */
    challenge: { type: Schema.Types.Mixed, default: null },
}, { timestamps: true });

gymDomainSchema.index({ owner: 1 });

export default mongoose.model('GymDomain', gymDomainSchema);

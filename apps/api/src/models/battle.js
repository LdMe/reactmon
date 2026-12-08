import mongoose, { Schema } from 'mongoose';

export const BATTLE_TTL_MS = 60 * 60 * 1000;

/**
 * Combate contra la máquina (salvaje, entrenador o gimnasio) o PvP.
 * Contra la máquina, el Pokémon activo del jugador es siempre user.pokemons[0].
 * En PvP cada jugador lucha con copias de su equipo guardadas en `players` (ver battle/pvp.js);
 * `user` es quien lanzó el reto.
 */
const battleSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['wild', 'trainer', 'gym', 'league', 'tower', 'pvp', 'rival', 'villain', 'domain', 'story'], required: true },
    status: {
        type: String,
        enum: ['active', 'won', 'lost', 'fled', 'captured', 'abandoned'],
        default: 'active',
        index: true,
    },
    gym: { type: Schema.Types.ObjectId, ref: 'Gym' },
    trainerIndex: { type: Number, default: 0 },
    /** Niveles extra de los rivales de gimnasio o Liga (acto II o III, o revancha) */
    levelBoost: { type: Number, default: 0 },
    /** Gimnasio o Liga que ya había ganado (revancha) */
    rematch: { type: Boolean, default: false },
    /** Torre de combate: entrenadores vencidos seguidos */
    towerStreak: { type: Number, default: 0 },
    trainerName: String,
    /** Cómo elige movimientos el entrenador que se ve ahora: { personality, skill } (ver battle/personalities.js) */
    ai: { type: Schema.Types.Mixed, default: null },
    // Frases del entrenador que se ve ahora: { intro, win, lose } (ver trainerLines.js)
    lines: { type: Schema.Types.Mixed, default: undefined },
    /** Combate contra el rival: id del encuentro (ver content/rivals.js) */
    rivalEncounter: String,
    /** Combate contra el Equipo Ocaso: capítulo y paso (ver content/villains.js) */
    villainChapter: String,
    villainStep: Number,
    /** Combate del final del diario del explorador: id del paso (ver content/explorer.js) */
    storyStep: String,
    /**
     * Reto a quien defiende un gimnasio (ver domain.js): { defender, defenderName, stake: { mine, theirs } | null }.
     * Los rivales son copias de sus pokemon (los suyos se quedan en el gimnasio).
     */
    domain: { type: Schema.Types.Mixed, default: null },
    /** Encuentro con un legendario (ver content/legendaries.js, o el del final en content/explorer.js): combate salvaje especial */
    legendary: String,
    /** Salvaje que ha picado al pescar (ver fishing.js) */
    fished: { type: Boolean, default: false },
    /** Ya se le ha hecho la foto (una por combate, ver photos.js) */
    photo: { type: Boolean, default: false },
    enemyTeam: [{ type: Schema.Types.ObjectId, ref: 'Pokemon' }],
    enemyActive: { type: Number, default: 0 },
    /**
     * Cambio pendiente sin gastar turno (acción 'switch'): 'free-switch' tras caer un pokemon del rival
     * (opcional: cualquier otra acción lo descarta) o 'replace' tras caer el tuyo (hay que elegir cuál sale).
     */
    pending: { type: String, default: null },
    /** Pokemon del jugador que han salido contra el rival actual: se reparten su experiencia. */
    participants: { type: [Schema.Types.ObjectId], default: [] },
    // Orden del equipo al empezar: los cambios del combate son solo para el combate (se vuelve a él al acabar)
    teamOrder: { type: [Schema.Types.ObjectId], default: [] },
    /** `${pokemonId}:${movimiento}` -> PP restantes */
    pp: { type: Map, of: Number, default: {} },
    /** pokemonId -> estado temporal (confusión, Drenadoras, cargando...; ver engine.js) */
    volatiles: { type: Schema.Types.Mixed, default: {} },
    /** Clima y pantallas (Reflejo, Velo sagrado...) de cada lado (ver engine.js) */
    field: { type: Schema.Types.Mixed, default: null },
    /** pokemonId -> objeto que lleva en este combate (Ladrón, Desarme, Truco...; no se guarda en el pokemon) */
    items: { type: Schema.Types.Mixed, default: {} },
    /** Relevo: { stages, volatile } que hereda el siguiente del jugador (pending 'replace') */
    baton: { type: Schema.Types.Mixed, default: null },
    /** Día de pago: monedas que se llevan al ganar */
    payDay: { type: Number, default: 0 },
    /** pokemonId -> etapas de estadísticas (se pierden al cambiar de pokemon) */
    stages: { type: Schema.Types.Mixed, default: {} },
    /** PvP: [{ user, username, team: [...], active, pending }] */
    players: { type: [Schema.Types.Mixed], default: undefined },
    winner: String,
    /** PvP: 'level50' (todos a nivel 50) o 'real' (niveles reales) */
    pvpMode: { type: String, enum: ['level50', 'real'] },
    turn: { type: Number, default: 0 },
    log: { type: [Schema.Types.Mixed], default: [] },
    /** Pasada esta fecha el combate se da por abandonado. */
    expiresAt: { type: Date, default: () => new Date(Date.now() + BATTLE_TTL_MS) },
}, { timestamps: true });

// Mongo borra los combates un día después de caducar (antes los limpia el servicio al detectarlos).
battleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export default mongoose.model('Battle', battleSchema);

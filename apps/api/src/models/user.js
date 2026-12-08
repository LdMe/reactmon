import mongoose, { Schema } from "mongoose";
import { getSettings } from "../settings.js";
import { trackMoney } from "../economy.js";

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
    /** Compañero: uno del equipo que va contigo por el mapa (ver companion.js) */
    companion: { type: Schema.Types.ObjectId, ref: "Pokemon", default: null },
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
    /** Dónde ha visto cada especie en estado salvaje: { [nº de especie]: { [zona]: ['day' | 'night'] } } (ver pokedex.js) */
    seenAt: { type: Schema.Types.Mixed, default: {} },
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
    /** Región en la que está, en la que empezó y cuyas Ligas ha ganado (ver regions.js) */
    region: { type: String, default: null },
    startRegion: { type: String, default: null },
    champions: { type: [String], default: [] },
    /** Viajes: regiones visitadas, estaciones alcanzadas, pases y ganchos (ver travel.js) */
    travel: { type: Schema.Types.Mixed, default: null },
    /** Medallas: un gimnasio ganado por primera vez (region: la de su zona; las de antes, Auria) */
    badges: [{
        gym: { type: Schema.Types.ObjectId, ref: "Gym" },
        name: String,
        zone: String,
        region: String,
        date: { type: Date, default: Date.now },
    }],
    /** Liga ganada: veces y salón de la fama [{ date, team: [nombres] }] */
    championships: { type: Number, default: 0 },
    /** Rival: { key, starter, beaten: [ids de encuentros] } (ver rival.js) */
    rival: { type: Schema.Types.Mixed, default: null },
    /** Equipo Ocaso: { progress: { capítulo: combates ganados } } (ver villains.js) */
    villain: { type: Schema.Types.Mixed, default: null },
    /** Explorar: hallazgos de hoy { date: AAAA-MM-DD, finds } y rastro activo { zone, left } (ver explore.js) */
    explore: { type: Schema.Types.Mixed, default: null },
    trail: { type: Schema.Types.Mixed, default: null },
    /** Diario: rumores que te han contado al explorar y cartas recibidas (ver journal.js) */
    rumors: { type: [Schema.Types.Mixed], default: [] },
    mail: { type: [Schema.Types.Mixed], default: [] },
    /** Encargos { id: { step, since, done } } y secretos de las zonas ya hechos (ver errands.js y secrets.js) */
    errands: { type: Schema.Types.Mixed, default: {} },
    /** Las historias de los encargos que le han tocado en esta partida (ver errands.js) */
    errandPlan: { type: Schema.Types.Mixed, default: null },
    secrets: { type: [String], default: [] },
    /** Diario del explorador: páginas encontradas [{ id, date, seen }] y paso del final (ver explorer.js) */
    explorer: { type: Schema.Types.Mixed, default: () => ({ pages: [], stage: 0 }) },
    /** Álbum de fotos [{ id, species, score, notes... }] y premios ya recogidos del concurso de fotos y de las metas de la comunidad (semanas) */
    album: { type: [Schema.Types.Mixed], default: [] },
    contestClaims: { type: [String], default: [] },
    communityClaims: { type: [String], default: [] },
    /** Pesca en curso: { zone, rod, biteAt, until, hooked } (ver fishing.js) */
    fishing: { type: Schema.Types.Mixed, default: null },
    /** Cebo activo: { zone, type, left } (ver items.js y useLure en explore.js) */
    lure: { type: Schema.Types.Mixed, default: null },
    hallOfFame: { type: [Schema.Types.Mixed], default: [] },
    /** Guardería: { slots: [{ pokemon, since }], eggAt } y huevos [{ species, id, progress, needed, since, stats, parents }] (ver daycare.js) */
    daycare: { type: Schema.Types.Mixed, default: null },
    eggs: { type: [Schema.Types.Mixed], default: [] },
    /** Modo prueba (solo admins, ver testing.js): { time: 'day' | 'night' | null, nextWild: { species, shiny } | null } */
    debug: { type: Schema.Types.Mixed, default: null },
    /** Premios de la Pokédex cobrados (número de especies) */
    pokedexRewards: { type: [Number], default: [] },
    /** Estética (ver style.js): aspecto y título puestos, aspectos comprados y títulos comprados */
    appearance: { type: String, default: null },
    title: { type: String, default: null },
    wardrobe: { type: [String], default: [] },
    titles: { type: [String], default: [] },
    /** Cajas del PC compradas (ver storage.js) */
    pcBoxes: { type: Number, default: 0 },
    /**
     * Dominio de gimnasios (ver domain.js): cobros del día { day, defenses, pairs }, esperas tras perder un reto
     * { [gimnasio]: fecha }, noticias, cuándo las vio y estadísticas { defenses, conquests, longest }
     */
    domain: { type: Schema.Types.Mixed },
    /** Gimnasio que defiende desde hace más tiempo { name, league } o null: para el título de guardián (ver domain.js) */
    guardian: { type: Schema.Types.Mixed, default: null },
    /** Mejor racha en la Torre de combate */
    towerRecord: { type: Number, default: 0 },
    /** Sobres sin abrir: { clave: cantidad } (ver packs.js) */
    packs: { type: Schema.Types.Mixed, default: {} },
    /** Último día con sobre por ganar en el estadio (AAAA-MM-DD) */
    pvpPackDate: { type: String, default: null },
    /** Compras de los productos estrella en curso: { [id de la oferta]: cuántos } (ver featuredOffers en items.js) */
    shopPurchases: { type: Schema.Types.Mixed, default: {} },
    /** Misiones del día (ver missions.js) */
    missions: { type: Schema.Types.Mixed, default: null },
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
// Libro de cuentas de la economía (panel de administración)
trackMoney(userSchema);
const User = mongoose.model('User', userSchema);

export default User;
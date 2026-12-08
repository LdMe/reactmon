/**
 * Zona del mapa. Se crean y editan desde el panel de administración.
 *
 * - habitat: hábitat de PokeAPI del que salen los salvajes si no hay lista propia.
 * - pokemon_species: lista propia de especies (nombres). Vacía = las del hábitat.
 * - requiredLevel: nivel máximo de entrenador necesario para entrar.
 *   Sin valor, el nivel del gimnasio de la zona (la regla de siempre).
 * - requiredBadges: medallas necesarias para entrar.
 * - requiredChampion: hay que haber ganado la Liga (para pasar de una generación a la siguiente).
 * - wildLevel: rango fijo de nivel de los salvajes. Sin valor, depende del equipo del jugador.
 * - trainerLevel: rango de nivel de los entrenadores de la zona. Se siguen adaptando al equipo del
 *   jugador (ver trainerLevels en battle/service.js), pero sin salir de él. Sin valor, sin límites.
 * - order: orden en el mapa de zonas.
 * - generations: generaciones que pueden aparecer. Sin valor (zonas antiguas): solo la 1ª.
 * - rarity: rareza de una especie en esta zona (nombre -> common|uncommon|rare|very-rare|legendary).
 *   Sin valor, la de su ratio de captura (ver config/pokemon.js).
 * - timeRarity: rareza solo de día o solo de noche ({ day: { nombre: rareza | 'none' }, night: {...} }).
 *   'none' = no sale a esa hora. Manda sobre `rarity`. Con rareza elegida no se aplica el ajuste por tipo.
 * - trainers: entrenadores propios de la zona para los combates contra entrenadores.
 */
import mongoose, { Schema } from "mongoose";
import { zoneGenerations } from "../../config/zones.js";
import { regionOfZone, regionBadges, isChampionOf, REGIONS, actLevel } from "../../regions.js";

const zoneSchema = new Schema({
    name: { type: String, required: true, trim: true },
    habitat: String,
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    // Imagen de noche (de 21:00 a 7:00); sin ella, el juego oscurece la de día
    nightImage: { type: String, default: "" },
    order: { type: Number, default: 0 },
    requiredLevel: { type: Number, default: null },
    requiredBadges: { type: Number, default: 0 },
    requiredChampion: { type: Boolean, default: false },
    wildLevel: {
        min: { type: Number, default: null },
        max: { type: Number, default: null },
    },
    trainerLevel: {
        min: { type: Number, default: null },
        max: { type: Number, default: null },
    },
    pokemon_species: [],
    generations: { type: [Number], default: undefined },
    // Región (content/regions.js). Sin valor (zonas de antes de las regiones): la de su generación
    region: { type: String, default: undefined },
    rarity: { type: Map, of: String, default: undefined },
    timeRarity: { type: Schema.Types.Mixed, default: undefined },
    trainers: { type: [{ _id: false, name: String, title: String, species: [String] }], default: undefined },
    gym: { type: Schema.Types.ObjectId, ref: 'Gym' },
});

/** Generaciones que pueden aparecer en la zona (las zonas antiguas, solo la 1ª). */
export { zoneGenerations };

/**
 * Requisitos efectivos para entrar en la zona (con el gimnasio poblado o su nivel). Sin requiredLevel, el nivel
 * del combate de su gimnasio en el acto I (su maxLevel está escrito, ver la curva en regions.js).
 */
export const zoneRequirements = (zone) => ({
    level: zone.requiredLevel ?? (zone.gym?.maxLevel ? actLevel(zone.gym.maxLevel) : 0),
    badges: zone.requiredBadges || 0,
    champion: Boolean(zone.requiredChampion),
});

/**
 * Por qué un usuario no puede entrar en una zona, o null si puede. Las medallas y la Liga son las de la
 * región de la zona.
 */
export const zoneLockReason = (zone, user) => {
    const { level, badges } = zoneRequirements(zone);
    const region = regionOfZone(zone);
    const regionName = REGIONS[region]?.name || region;
    if ((user.maxLevel || 0) < level) return `Necesitas nivel máximo ${level} para entrar en ${zone.name}`;
    if (regionBadges(user, region) < badges) return `Necesitas ${badges} medalla${badges === 1 ? "" : "s"} de ${regionName} para entrar en ${zone.name}`;
    if (zone.requiredChampion && !isChampionOf(user, region)) return `Tienes que ganar la Liga de ${regionName} para entrar en ${zone.name}`;
    return null;
};

/** Orden del mapa de zonas (las antiguas no tienen `order`: cuentan como 0). */
export const byZoneOrder = (a, b) => (a.order || 0) - (b.order || 0) || String(a._id).localeCompare(String(b._id));

const Zone = mongoose.model('Zone', zoneSchema);

export default Zone;

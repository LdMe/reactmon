/**
 * Zona del mapa. Se crean y editan desde el panel de administración.
 *
 * - habitat: hábitat de PokeAPI del que salen los salvajes si no hay lista propia.
 * - pokemon_species: lista propia de especies (nombres). Vacía = las del hábitat.
 * - requiredLevel: nivel máximo de entrenador necesario para entrar.
 *   Sin valor, el nivel del gimnasio de la zona (la regla de siempre).
 * - requiredBadges: medallas necesarias para entrar.
 * - wildLevel: rango fijo de nivel de los salvajes. Sin valor, depende del equipo del jugador.
 * - order: orden en el mapa de zonas.
 */
import mongoose, { Schema } from "mongoose";

const zoneSchema = new Schema({
    name: { type: String, required: true, trim: true },
    habitat: String,
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    order: { type: Number, default: 0 },
    requiredLevel: { type: Number, default: null },
    requiredBadges: { type: Number, default: 0 },
    wildLevel: {
        min: { type: Number, default: null },
        max: { type: Number, default: null },
    },
    pokemon_species: [],
    gym: { type: Schema.Types.ObjectId, ref: 'Gym' },
});

/** Requisitos efectivos para entrar en la zona (con el gimnasio poblado o su nivel). */
export const zoneRequirements = (zone) => ({
    level: zone.requiredLevel ?? zone.gym?.maxLevel ?? 0,
    badges: zone.requiredBadges || 0,
});

/** Por qué un usuario no puede entrar en una zona, o null si puede. */
export const zoneLockReason = (zone, user) => {
    const { level, badges } = zoneRequirements(zone);
    if ((user.maxLevel || 0) < level) return `Necesitas nivel máximo ${level} para entrar en ${zone.name}`;
    if ((user.badges?.length || 0) < badges) return `Necesitas ${badges} medalla${badges === 1 ? "" : "s"} para entrar en ${zone.name}`;
    return null;
};

/** Orden del mapa de zonas (las antiguas no tienen `order`: cuentan como 0). */
export const byZoneOrder = (a, b) => (a.order || 0) - (b.order || 0) || String(a._id).localeCompare(String(b._id));

const Zone = mongoose.model('Zone', zoneSchema);

export default Zone;

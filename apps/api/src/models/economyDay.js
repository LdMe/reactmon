import mongoose, { Schema } from "mongoose";

/**
 * Libro de cuentas: lo que ganó y gastó cada jugador cada día (en la zona horaria del juego), por origen.
 * `earned` / `spent`: origen (ver SOURCES en src/economy.js) -> cantidad (siempre positiva).
 */
const economyDaySchema = new Schema({
    day: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    earned: { type: Map, of: Number, default: {} },
    spent: { type: Map, of: Number, default: {} },
}, { minimize: false });

economyDaySchema.index({ day: 1, user: 1 }, { unique: true });
economyDaySchema.index({ user: 1, day: 1 });

const EconomyDay = mongoose.model("EconomyDay", economyDaySchema);
export default EconomyDay;

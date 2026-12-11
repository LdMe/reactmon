/**
 * Repara las partidas que ganaron su primera Liga fuera de Auria y quedaron, además, como campeonas de Auria
 * sin serlo: Auria salía con los niveles del acto I y el nivel máximo pasaba de 45 a 75 en vez de a 50.
 * Quita ese título y baja el nivel máximo al de las Ligas ganadas de verdad. Los pokemon no se tocan: si
 * alguno ya pasa del máximo, conserva su nivel (no sube más hasta que suba el máximo).
 *
 *   npm run fix-champions              solo dice qué cambiaría
 *   npm run fix-champions -- --apply   lo aplica
 */
import mongoose from 'mongoose';
import connection from '../src/config/db.js';
import User from '../src/models/user.js';
import Gym from '../src/models/gym.js';
import Zone from '../src/models/templates/zone.js';
import { ACT_BANDS, DEFAULT_REGION, regionBadges, regionOfZone } from '../src/regions.js';

const apply = process.argv.includes('--apply');
await connection;

// Gimnasios de Auria: sin todas sus medallas no se ha podido ganar su Liga
const leagues = new Set((await Gym.find({ league: true }).distinct('_id')).map(String));
const zones = await Zone.find({ gym: { $ne: null } }).lean();
const needed = new Set(zones.filter((z) => regionOfZone(z) === DEFAULT_REGION && !leagues.has(String(z.gym))).map((z) => String(z.gym))).size;

const users = await User.find({ startRegion: { $nin: [null, DEFAULT_REGION] }, champions: DEFAULT_REGION },
    { username: 1, champions: 1, championships: 1, maxLevel: 1, badges: 1 }).lean();
let fixed = 0;
for (const user of users) {
    // Título falso: más regiones que Ligas ganadas, o campeón de Auria sin sus medallas
    const fake = user.champions.length > (user.championships || 0) || regionBadges(user, DEFAULT_REGION) < needed;
    const champions = user.champions.filter((r) => r !== DEFAULT_REGION);
    if (!fake || champions.length === 0) continue;
    const top = ACT_BANDS[Math.min(champions.length, ACT_BANDS.length) - 1][1];
    const maxLevel = Math.min(user.maxLevel, top);
    console.log(`${user.username}: campeón de [${user.champions}] -> [${champions}], nivel máximo ${user.maxLevel} -> ${maxLevel}`);
    if (apply) await User.updateOne({ _id: user._id, champions: user.champions }, { $set: { champions, maxLevel } });
    fixed += 1;
}
console.log(`${fixed} partida(s) ${apply ? 'reparadas' : 'por reparar'}${!apply && fixed ? ' (para aplicarlo: npm run fix-champions -- --apply)' : ''}`);
await mongoose.disconnect();

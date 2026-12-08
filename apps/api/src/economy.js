/**
 * Economía: cada movimiento de dinero se apunta en el libro diario (EconomyDay) con su origen.
 *
 * - `addMoney(user, cantidad, origen)`: suma (o resta, si es negativa) al documento del usuario y deja
 *   anotado el origen; se guarda en el libro cuando se guarda el usuario (ver `trackMoney`).
 * - Si el dinero cambia sin pasar por aquí, la diferencia se apunta como "otros" (red de seguridad).
 * - `recordMoney(userId, cantidad, origen)`: apunta directamente (para cambios con updateOne, como el mercado).
 * - `economySummary({ days })`: datos del panel de administración.
 */
import EconomyDay from './models/economyDay.js';
import { TIME_ZONE } from './config/pokemon.js';

/** Orígenes conocidos y su nombre visible. */
export const SOURCES = {
    battle: 'Combates (salvajes y entrenadores)',
    gym: 'Gimnasios y Liga',
    rival: 'Rival',
    villain: 'Equipo Ocaso',
    story: 'Encargos y secretos de las zonas',
    contest: 'Concurso de fotos',
    community: 'Metas de la comunidad',
    tower: 'Torre de combate',
    domain: 'Dominio de gimnasios',
    payDay: 'Día de pago',
    missions: 'Misiones',
    explore: 'Exploración',
    sell: 'Venta de objetos y pokémon',
    packs: 'Sobres',
    pokedex: 'Premios de la Pokédex',
    market: 'Mercado',
    shop: 'Tienda',
    daycare: 'Guardería',
    style: 'Estilo (títulos y aspecto)',
    storage: 'Ampliar el PC',
    travel: 'Billetes de tren y ferry',
    start: 'Dinero inicial',
    reset: 'Reinicio de partida',
    admin: 'Administración',
    other: 'Otros',
};

export const dayKey = (now = new Date()) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const safeKey = (source) => (SOURCES[source] ? source : 'other');

/** Apunta en el libro de hoy. Nunca lanza: la economía no debe romper el juego. */
export const recordMoney = async (userId, amount, source = 'other', now = new Date()) => {
    const value = Math.round(Number(amount) || 0);
    if (!value || !userId) return;
    const field = `${value > 0 ? 'earned' : 'spent'}.${safeKey(source)}`;
    try {
        await EconomyDay.updateOne({ day: dayKey(now), user: userId }, { $inc: { [field]: Math.abs(value) } }, { upsert: true });
    } catch (e) {
        console.error('economía:', e.message);
    }
};

const pendingOf = (user) => {
    user.$locals ||= {};
    user.$locals.moneyLog ||= [];
    return user.$locals.moneyLog;
};

/** Cambia el dinero del usuario (negativo: gasto) y anota el origen. Devuelve la cantidad aplicada. */
export const addMoney = (user, amount, source) => {
    const value = Math.round(Number(amount) || 0);
    if (!value) return 0;
    user.money = (user.money || 0) + value;
    pendingOf(user).push({ amount: value, source });
    return value;
};

/** Fija el dinero (reinicio, administración) y anota la diferencia con ese origen. */
export const setMoney = (user, amount, source) => addMoney(user, Math.round(amount) - (user.money || 0), source);

/**
 * Engancha el libro al esquema de usuario: al cargarlo recuerda el dinero; al guardarlo apunta los
 * movimientos anotados y, si queda diferencia sin explicar, la apunta como "otros".
 */
export const trackMoney = (schema) => {
    schema.post('init', function () {
        this.$locals.moneyAtLoad = this.money || 0;
    });
    schema.pre('save', function () {
        const before = this.isNew ? 0 : this.$locals.moneyAtLoad;
        if (before === undefined) return;
        const log = pendingOf(this);
        const explained = log.reduce((sum, e) => sum + e.amount, 0);
        const rest = (this.money || 0) - before - explained;
        // Un usuario nuevo empieza con dinero: eso es el dinero inicial
        if (rest) log.push({ amount: rest, source: this.isNew ? 'start' : 'other' });
        this.$locals.moneyToRecord = log.splice(0);
    });
    schema.post('save', async function () {
        const entries = this.$locals.moneyToRecord || [];
        this.$locals.moneyToRecord = [];
        this.$locals.moneyAtLoad = this.money || 0;
        for (const e of entries) await recordMoney(this._id, e.amount, e.source);
    });
};

const sumMap = (map) => Object.values(map || {}).reduce((a, b) => a + b, 0);
const addInto = (target, map) => {
    for (const [k, v] of Object.entries(map || {})) target[k] = (target[k] || 0) + v;
};

/**
 * Resumen para el panel: totales del periodo, serie diaria, por origen, dinero en circulación,
 * los más ricos y ganado/gastado por jugador. `days`: cuántos días hacia atrás (incluido hoy).
 */
export const economySummary = async ({ days = 30, now = new Date() } = {}) => {
    const { default: User } = await import('./models/user.js');
    const n = Math.min(365, Math.max(1, Math.floor(Number(days) || 30)));
    const keys = [];
    for (let i = n - 1; i >= 0; i--) keys.push(dayKey(new Date(now.getTime() - i * 86400000)));
    const rows = await EconomyDay.find({ day: { $gte: keys[0] } }).lean();

    const byDay = Object.fromEntries(keys.map((k) => [k, { day: k, earned: 0, spent: 0, players: 0 }]));
    const earned = {}, spent = {};
    const players = {};
    for (const r of rows) {
        const e = sumMap(r.earned), s = sumMap(r.spent);
        const d = byDay[r.day];
        if (d) { d.earned += e; d.spent += s; d.players += 1; }
        addInto(earned, r.earned);
        addInto(spent, r.spent);
        const p = (players[String(r.user)] ||= { earned: 0, spent: 0, days: 0, sources: {} });
        p.earned += e; p.spent += s; p.days += 1;
        addInto(p.sources, r.earned);
    }

    const [supply] = await User.aggregate([{ $group: { _id: null, total: { $sum: '$money' }, users: { $sum: 1 }, avg: { $avg: '$money' } } }]);
    const users = await User.find({}, { username: 1, money: 1 }).lean();
    const names = Object.fromEntries(users.map((u) => [String(u._id), u]));
    const sorted = [...users].sort((a, b) => (b.money || 0) - (a.money || 0));
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)].money || 0 : 0;

    const sources = Object.keys({ ...earned, ...spent }).map((key) => ({
        key, label: SOURCES[key] || key, earned: earned[key] || 0, spent: spent[key] || 0,
    })).sort((a, b) => (b.earned + b.spent) - (a.earned + a.spent));

    const totalEarned = sumMap(earned), totalSpent = sumMap(spent);
    return {
        days: n,
        totals: { earned: totalEarned, spent: totalSpent, net: totalEarned - totalSpent, activePlayers: Object.keys(players).length },
        supply: { total: supply?.total || 0, users: supply?.users || 0, average: Math.round(supply?.avg || 0), median },
        series: keys.map((k) => byDay[k]),
        sources,
        richest: sorted.slice(0, 10).map((u) => ({ id: String(u._id), username: u.username, money: u.money || 0 })),
        players: Object.entries(players).map(([id, p]) => {
            const top = Object.entries(p.sources).sort((a, b) => b[1] - a[1])[0];
            return {
                id, username: names[id]?.username || '(borrado)', money: names[id]?.money || 0,
                earned: p.earned, spent: p.spent, net: p.earned - p.spent, activeDays: p.days,
                topSource: top ? (SOURCES[top[0]] || top[0]) : null,
            };
        }).sort((a, b) => b.earned - a.earned),
    };
};

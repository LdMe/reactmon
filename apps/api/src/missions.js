/**
 * Misiones diarias.
 * - Hay `active` misiones a la vez (3). Al cobrar una sale otra, hasta `dailyMax` misiones en el día.
 * - Se pueden descartar `rerolls` al día: la descartada se cambia por otra (no cuenta para el máximo).
 * - Cuantas más se han completado en el día, algo más difíciles y mejor pagadas.
 * - Avanzan solas con lo que pasa en el juego (`trackMissions`) y se cobran a mano: dan un sobre (ver packs.js),
 *   mejor cuanto más avanzado el día, o el del tipo de la misión. Sin sobres configurados, dinero.
 * - Los tipos de misión y sus números se configuran en el panel (Ajustes > missions).
 *
 * user.missions = { v: 2, date: 'AAAA-MM-DD', list: [misión activa], offered, completed, rerollsUsed, seq }
 * misión = { id, kind, type?, zone?, goal, progress, reward: { money, items } }
 */
import HttpError from './utils/httpError.js';
import { addItems, allItems, MAX_ITEM_STACK, countOf } from './items.js';
import { getSettings } from './settings.js';
import { givePack, packForMission, getPackCache, packSummary } from './packs.js';
import { addMoney } from './economy.js';

export const TIME_ZONE = process.env.GAME_TZ || 'Europe/Madrid';
export const todayKey = (now = new Date()) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'bug', 'poison', 'flying', 'ground', 'rock', 'psychic', 'fighting', 'ghost', 'ice', 'dragon'];
export const TYPE_LABELS = {
    normal: 'normal', fire: 'fuego', water: 'agua', grass: 'planta', electric: 'eléctrico', bug: 'bicho', poison: 'veneno',
    flying: 'volador', ground: 'tierra', rock: 'roca', psychic: 'psíquico', fighting: 'lucha', ghost: 'fantasma',
    ice: 'hielo', dragon: 'dragón', dark: 'siniestro', steel: 'acero', fairy: 'hada',
};
const plural = (n, one, many) => (n === 1 ? one : many);

/**
 * Tipos de misión. `defaults`: lo que se puede cambiar en el panel (activa, peso = cuánto sale,
 * objetivo mínimo y máximo, dinero por unidad del objetivo y % de que además dé un objeto).
 * `progress(misión, suceso)`: cuánto avanza con un suceso (ver trackMissions).
 */
export const MISSION_KINDS = {
    'win-battles': {
        label: 'Ganar combates', description: 'Contra salvajes, entrenadores, gimnasios o la Torre.',
        defaults: { enabled: true, weight: 10, min: 3, max: 6, money: 60, itemChance: 30 },
        title: (m) => `Gana ${m.goal} ${plural(m.goal, 'combate', 'combates')}`,
        progress: (m, h) => (h.what === 'win' ? 1 : 0),
    },
    'win-trainers': {
        label: 'Vencer entrenadores', description: 'Entrenadores de zona, gimnasio, Liga o Torre.',
        defaults: { enabled: true, weight: 8, min: 2, max: 4, money: 120, itemChance: 40 },
        title: (m) => `Vence a ${m.goal} ${plural(m.goal, 'entrenador', 'entrenadores')}`,
        progress: (m, h) => (h.what === 'win' && h.kind !== 'wild' ? 1 : 0),
    },
    'defeat-pokemon': {
        label: 'Debilitar pokemon', description: 'Cualquier pokemon rival.',
        defaults: { enabled: true, weight: 10, min: 8, max: 15, money: 30, itemChance: 30 },
        title: (m) => `Debilita a ${m.goal} pokemon`,
        progress: (m, h) => (h.what === 'defeat' ? 1 : 0),
    },
    'defeat-type': {
        label: 'Debilitar de un tipo', description: 'Pokemon rivales de un tipo elegido al azar.',
        defaults: { enabled: true, weight: 8, min: 3, max: 6, money: 70, itemChance: 30 },
        typed: true,
        title: (m) => `Derrota ${m.goal} pokemon de tipo ${TYPE_LABELS[m.type]}`,
        progress: (m, h) => (h.what === 'defeat' && (h.types || []).includes(m.type) ? 1 : 0),
    },
    capture: {
        label: 'Capturar', description: 'Cualquier pokemon salvaje.',
        defaults: { enabled: true, weight: 8, min: 1, max: 3, money: 150, itemChance: 40 },
        title: (m) => (m.goal === 1 ? 'Captura un pokemon' : `Captura ${m.goal} pokemon`),
        progress: (m, h) => (h.what === 'capture' ? 1 : 0),
    },
    'capture-type': {
        label: 'Capturar de un tipo', description: 'Pokemon salvajes de un tipo elegido al azar.',
        defaults: { enabled: true, weight: 5, min: 1, max: 2, money: 220, itemChance: 50 },
        typed: true,
        title: (m) => `Captura ${m.goal === 1 ? 'un pokemon' : `${m.goal} pokemon`} de tipo ${TYPE_LABELS[m.type]}`,
        progress: (m, h) => (h.what === 'capture' && (h.types || []).includes(m.type) ? 1 : 0),
    },
    'capture-zone': {
        label: 'Capturar en una zona', description: 'En la zona en la que está el jugador al salir la misión.',
        defaults: { enabled: true, weight: 5, min: 1, max: 3, money: 160, itemChance: 40 },
        zoned: true,
        title: (m) => `Captura ${m.goal === 1 ? 'un pokemon' : `${m.goal} pokemon`} en ${m.zone}`,
        progress: (m, h) => (h.what === 'capture' && h.zone === m.zone ? 1 : 0),
    },
    'level-up': {
        label: 'Subir niveles', description: 'Niveles que suben tus pokemon (combates, guardería, caramelos).',
        defaults: { enabled: true, weight: 6, min: 2, max: 5, money: 80, itemChance: 30 },
        title: (m) => `Sube ${m.goal} ${plural(m.goal, 'nivel', 'niveles')} a tus pokemon`,
        progress: (m, h) => (h.what === 'level-up' ? h.count || 1 : 0),
    },
    evolve: {
        label: 'Hacer evolucionar', description: 'Por nivel, con objetos o por intercambio.',
        defaults: { enabled: true, weight: 3, min: 1, max: 1, money: 400, itemChance: 60 },
        title: () => 'Haz evolucionar a un pokemon',
        progress: (m, h) => (h.what === 'evolve' ? h.count || 1 : 0),
    },
    hatch: {
        label: 'Eclosionar huevos', description: 'Huevos de la guardería.',
        defaults: { enabled: true, weight: 2, min: 1, max: 1, money: 300, itemChance: 50 },
        title: () => 'Haz que eclosione un huevo',
        progress: (m, h) => (h.what === 'hatch' ? h.count || 1 : 0),
    },
    'use-items': {
        label: 'Usar objetos', description: 'Pociones, curas, revivir, piedras... (no cuentan las balls).',
        defaults: { enabled: true, weight: 4, min: 2, max: 4, money: 60, itemChance: 50 },
        title: (m) => `Usa ${m.goal} ${plural(m.goal, 'objeto', 'objetos')}`,
        progress: (m, h) => (h.what === 'item' ? 1 : 0),
    },
    'tower-streak': {
        label: 'Racha en la Torre', description: 'Llegar a esa racha de victorias seguidas en la Torre.',
        defaults: { enabled: true, weight: 3, min: 3, max: 6, money: 120, itemChance: 50 },
        absolute: true,
        title: (m) => `Llega a una racha de ${m.goal} en la Torre`,
        progress: (m, h) => (h.what === 'tower' ? h.streak : 0),
    },
    'win-gym': {
        label: 'Ganar un gimnasio', description: 'Ganar un gimnasio entero (también las revanchas o la Liga).',
        defaults: { enabled: false, weight: 2, min: 1, max: 1, money: 800, itemChance: 80 },
        title: () => 'Gana un gimnasio',
        progress: (m, h) => (h.what === 'gym' ? 1 : 0),
    },
    'win-pvp': {
        label: 'Ganar en el estadio', description: 'Combates contra otros jugadores.',
        defaults: { enabled: false, weight: 2, min: 1, max: 2, money: 300, itemChance: 60 },
        title: (m) => (m.goal === 1 ? 'Gana un combate en el estadio' : `Gana ${m.goal} combates en el estadio`),
        progress: (m, h) => (h.what === 'pvp' ? 1 : 0),
    },
};

export const DEFAULT_MISSION_SETTINGS = Object.freeze({
    dailyMax: 30,
    active: 3,
    rerolls: 3,
    kinds: Object.fromEntries(Object.entries(MISSION_KINDS).map(([key, k]) => [key, { ...k.defaults }])),
});
const ITEM_REWARDS = ['great-ball', 'super-potion', 'full-heal', 'ultra-ball', 'revive', 'elixir'];

/** Ajustes de misiones (los guardados sobre los de por defecto). */
export const missionSettings = () => {
    const saved = getSettings().missions || {};
    const kinds = {};
    for (const key of Object.keys(MISSION_KINDS)) kinds[key] = { ...MISSION_KINDS[key].defaults, ...(saved.kinds?.[key] || {}) };
    return { ...DEFAULT_MISSION_SETTINGS, ...saved, kinds };
};

const num = (value, name, min, max) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `${name}: tiene que ser un número entre ${min} y ${max}`);
    return n;
};
const int = (value, name, min, max) => {
    const n = num(value, name, min, max);
    if (!Number.isInteger(n)) throw new HttpError(400, `${name}: tiene que ser un número entero`);
    return n;
};

/** Valida los ajustes de misiones del panel y los devuelve normalizados. */
export const normalizeMissionSettings = (body = {}) => {
    const current = missionSettings();
    const out = {
        dailyMax: int(body.dailyMax ?? current.dailyMax, 'Misiones al día', 1, 200),
        active: int(body.active ?? current.active, 'Misiones a la vez', 1, 6),
        rerolls: int(body.rerolls ?? current.rerolls, 'Descartes al día', 0, 50),
        kinds: {},
    };
    for (const [key, kind] of Object.entries(MISSION_KINDS)) {
        const k = { ...current.kinds[key], ...(body.kinds?.[key] || {}) };
        const name = kind.label;
        out.kinds[key] = {
            enabled: Boolean(k.enabled),
            weight: num(k.weight, `${name}: cuánto sale`, 0, 100),
            min: int(k.min, `${name}: mínimo`, 1, 999),
            max: int(k.max, `${name}: máximo`, 1, 999),
            money: int(k.money, `${name}: dinero`, 0, 100000),
            itemChance: num(k.itemChance, `${name}: probabilidad de objeto`, 0, 100),
        };
        if (out.kinds[key].min > out.kinds[key].max) throw new HttpError(400, `${name}: el mínimo es mayor que el máximo`);
    }
    if (!Object.values(out.kinds).some((k) => k.enabled && k.weight > 0)) throw new HttpError(400, 'Tiene que haber al menos un tipo de misión activo');
    return out;
};

export const missionTitle = (mission) => MISSION_KINDS[mission.kind]?.title(mission) || mission.kind;

/** Catálogo para el panel: tipos con su texto y sus números. */
export const missionCatalog = () => {
    const settings = missionSettings();
    return {
        ...settings,
        kindList: Object.entries(MISSION_KINDS).map(([key, k]) => ({
            key, label: k.label, description: k.description, typed: Boolean(k.typed), zoned: Boolean(k.zoned), absolute: Boolean(k.absolute),
            ...settings.kinds[key],
            example: k.title({ goal: settings.kinds[key].max, type: 'water', zone: 'Llanuras Doradas' }),
        })),
    };
};

/**
 * Una misión nueva. `level`: cuántas se han completado hoy (las siguientes piden y pagan algo más).
 * `avoid`: tipos que ya están activos (se evitan si hay otros).
 */
export const generateMission = (user, { level = 0, avoid = [], random = Math.random, seq = 0 } = {}) => {
    const { kinds } = missionSettings();
    const enabled = Object.entries(kinds).filter(([key, k]) => k.enabled && k.weight > 0 && MISSION_KINDS[key]
        && (!MISSION_KINDS[key].zoned || user.zone));
    const fresh = enabled.filter(([key]) => !avoid.includes(key));
    const pool = fresh.length ? fresh : enabled;
    if (!pool.length) return null;
    const total = pool.reduce((sum, [, k]) => sum + k.weight, 0);
    let roll = random() * total;
    let [kind, def] = pool[pool.length - 1];
    for (const entry of pool) {
        roll -= entry[1].weight;
        if (roll < 0) { [kind, def] = entry; break; }
    }
    const meta = MISSION_KINDS[kind];
    // Dificultad: +6 % de objetivo por misión completada hoy (hasta ×2); el dinero sube igual
    const hardness = Math.min(2, 1 + 0.06 * level);
    const base = def.min + Math.floor(random() * (def.max - def.min + 1));
    const goal = Math.max(1, Math.round(base * (meta.absolute ? 1 : hardness)));
    const type = meta.typed ? TYPES[Math.floor(random() * TYPES.length)] : undefined;
    // Recompensa: un sobre (según las completadas hoy, o el del tipo de la misión). Sin sobres configurados, dinero.
    const pack = packForMission({ type }, level, getPackCache());
    let reward;
    if (pack) {
        reward = { pack };
    } else {
        const scale = Math.max(1, (user.maxLevel || 10) / 10);
        reward = { money: Math.round(def.money * goal * scale * (meta.absolute ? hardness : 1) / 10) * 10 };
        if (random() * 100 < def.itemChance) reward.items = { [ITEM_REWARDS[Math.floor(random() * ITEM_REWARDS.length)]]: 1 + Math.floor(random() * 2) };
    }
    return {
        id: `${todayKey()}-${seq}`,
        kind,
        ...(type ? { type } : {}),
        ...(meta.zoned ? { zone: user.zone } : {}),
        goal,
        progress: 0,
        reward,
    };
};

/** Saca misiones nuevas hasta tener `active` (sin pasar del máximo diario). */
const refill = (user, random) => {
    const settings = missionSettings();
    const state = user.missions;
    while (state.list.length < settings.active && state.offered < settings.dailyMax) {
        const mission = generateMission(user, { level: state.completed, avoid: state.list.map((m) => m.kind), random, seq: state.seq });
        if (!mission) break;
        state.list.push(mission);
        state.offered += 1;
        state.seq += 1;
    }
};

/** Misiones de hoy del usuario (las crea si es un día nuevo). Devuelve true si ha cambiado algo. */
export const ensureMissions = (user, random) => {
    if (user.missions?.date === todayKey() && user.missions?.v === 2) return false;
    user.missions = { v: 2, date: todayKey(), list: [], offered: 0, completed: 0, rerollsUsed: 0, seq: 0 };
    refill(user, random);
    user.markModified?.('missions');
    return true;
};

export const missionView = (mission) => ({
    ...mission,
    title: missionTitle(mission),
    done: mission.progress >= mission.goal,
    rewardItems: Object.entries(mission.reward.items || {}).map(([key, qty]) => ({ key, name: allItems()[key]?.name || key, qty })),
    rewardPack: mission.reward.pack ? packSummary(mission.reward.pack) : null,
});

/** Lo que ve el jugador: las activas y cómo va el día. */
export const missionsState = (user) => {
    const settings = missionSettings();
    const state = user.missions;
    return {
        date: state.date,
        missions: state.list.map(missionView),
        completed: state.completed,
        dailyMax: settings.dailyMax,
        remaining: Math.max(0, settings.dailyMax - state.offered),
        rerollsLeft: Math.max(0, settings.rerolls - state.rerollsUsed),
        money: user.money,
    };
};

/**
 * Apunta lo que ha pasado. `happenings`: [{ what, types?, kind?, zone?, count?, streak? }]
 *   what: 'defeat' | 'capture' | 'win' | 'level-up' | 'evolve' | 'hatch' | 'item' | 'tower' | 'gym' | 'pvp'
 * Devuelve los títulos de las misiones que se acaban de completar (para avisar en el combate).
 */
export const trackMissions = (user, happenings = []) => {
    if (!happenings.length) return [];
    ensureMissions(user);
    const completed = [];
    for (const mission of user.missions.list) {
        if (mission.progress >= mission.goal) continue;
        const meta = MISSION_KINDS[mission.kind];
        if (!meta) continue;
        const before = mission.progress;
        for (const h of happenings) {
            const amount = meta.progress(mission, h);
            if (!amount) continue;
            mission.progress = meta.absolute ? Math.max(mission.progress, amount) : mission.progress + amount;
        }
        mission.progress = Math.min(mission.goal, mission.progress);
        if (before < mission.goal && mission.progress >= mission.goal) completed.push(missionTitle(mission));
    }
    user.markModified?.('missions');
    return completed;
};

/** Sucesos para las misiones a partir de los eventos de un combate o de un objeto. */
export const happeningsFromEvents = (events = []) => {
    const count = (type) => events.filter((e) => e.type === type).length;
    const list = [];
    if (count('level-up')) list.push({ what: 'level-up', count: count('level-up') });
    if (count('evolve')) list.push({ what: 'evolve', count: count('evolve') });
    if (count('hatch')) list.push({ what: 'hatch', count: count('hatch') });
    if (count('badge')) list.push({ what: 'gym' });
    return list;
};

/** Cobra una misión completada: desaparece y sale otra (si quedan en el día). */
export const claimMission = async (user, id, random) => {
    ensureMissions(user);
    const index = user.missions.list.findIndex((m) => m.id === id);
    if (index === -1) throw new HttpError(404, 'Esa misión ya no está (las misiones cambian cada día)');
    const mission = user.missions.list[index];
    if (mission.progress < mission.goal) throw new HttpError(409, 'Todavía no has completado la misión');
    if (mission.reward.pack) givePack(user, mission.reward.pack);
    addMoney(user, (mission.reward.money || 0), 'missions');
    for (const [key, qty] of Object.entries(mission.reward.items || {})) {
        // Si no cabe, se queda en el máximo
        addItems(user, key, Math.min(qty, MAX_ITEM_STACK - countOf(user, key)) || 0);
    }
    user.missions.list.splice(index, 1);
    user.missions.completed += 1;
    refill(user, random);
    user.markModified('missions');
    await user.save();
    return mission;
};

/** Descarta una misión sin completar y sale otra en su lugar (gasta un descarte del día). */
export const rerollMission = async (user, id, random) => {
    ensureMissions(user);
    const settings = missionSettings();
    const index = user.missions.list.findIndex((m) => m.id === id);
    if (index === -1) throw new HttpError(404, 'Esa misión ya no está');
    const mission = user.missions.list[index];
    if (mission.progress >= mission.goal) throw new HttpError(409, 'Ya está completada: cóbrala');
    if (user.missions.rerollsUsed >= settings.rerolls) throw new HttpError(409, 'No te quedan descartes hoy');
    const replacement = generateMission(user, {
        level: user.missions.completed, avoid: user.missions.list.map((m) => m.kind), random, seq: user.missions.seq,
    });
    if (!replacement) throw new HttpError(409, 'No hay otras misiones disponibles');
    user.missions.list[index] = replacement;
    user.missions.seq += 1;
    user.missions.rerollsUsed += 1;
    user.markModified('missions');
    await user.save();
    return replacement;
};

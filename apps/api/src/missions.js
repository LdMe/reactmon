/**
 * Misiones diarias: tres por jugador y día (hora de España), con dinero y a veces objetos.
 * Avanzan solas con lo que pasa en los combates (ver `trackMissions`) y se reclaman a mano.
 *
 * user.missions = { date: 'AAAA-MM-DD', list: [{ id, kind, type?, goal, progress, reward: { money, items }, claimed }] }
 */
import HttpError from './utils/httpError.js';
import { addItems, allItems, MAX_ITEM_STACK, countOf } from './items.js';

const TIME_ZONE = process.env.GAME_TZ || 'Europe/Madrid';
export const todayKey = (now = new Date()) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'bug', 'poison', 'flying', 'ground', 'rock', 'psychic', 'fighting', 'ghost', 'ice', 'dragon'];
export const TYPE_LABELS = {
    normal: 'normal', fire: 'fuego', water: 'agua', grass: 'planta', electric: 'eléctrico', bug: 'bicho', poison: 'veneno',
    flying: 'volador', ground: 'tierra', rock: 'roca', psychic: 'psíquico', fighting: 'lucha', ghost: 'fantasma',
    ice: 'hielo', dragon: 'dragón', dark: 'siniestro', steel: 'acero', fairy: 'hada',
};

/** Tipos de misión: objetivo (min..max), dinero por unidad y texto. */
const KINDS = {
    'win-battles': { min: 3, max: 6, money: 60, title: (m) => `Gana ${m.goal} combates` },
    'defeat-type': { min: 3, max: 6, money: 70, typed: true, title: (m) => `Derrota ${m.goal} pokemon de tipo ${TYPE_LABELS[m.type]}` },
    capture: { min: 1, max: 3, money: 150, title: (m) => (m.goal === 1 ? 'Captura un pokemon' : `Captura ${m.goal} pokemon`) },
    'capture-type': { min: 1, max: 2, money: 220, typed: true, title: (m) => `Captura ${m.goal === 1 ? 'un pokemon' : `${m.goal} pokemon`} de tipo ${TYPE_LABELS[m.type]}` },
    'win-trainers': { min: 2, max: 4, money: 120, title: (m) => `Vence a ${m.goal} entrenadores` },
    'defeat-pokemon': { min: 8, max: 15, money: 30, title: (m) => `Debilita a ${m.goal} pokemon` },
};
const ITEM_REWARDS = ['great-ball', 'super-potion', 'full-heal', 'ultra-ball', 'revive'];

export const missionTitle = (mission) => KINDS[mission.kind]?.title(mission) || mission.kind;

/** Tres misiones distintas para hoy. `random` se puede inyectar en los tests. */
export const generateMissions = (user, random = Math.random) => {
    // Tres tipos distintos: se van sacando de la lista sin repetir
    const pool = Object.keys(KINDS);
    const chosen = [];
    while (chosen.length < 3 && pool.length) {
        chosen.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    }
    const scale = Math.max(1, (user.maxLevel || 10) / 10);
    return chosen.map((kind, i) => {
        const def = KINDS[kind];
        const goal = def.min + Math.floor(random() * (def.max - def.min + 1));
        const reward = { money: Math.round(def.money * goal * scale / 10) * 10 };
        if (random() < 0.4) reward.items = { [ITEM_REWARDS[Math.floor(random() * ITEM_REWARDS.length)]]: 1 + Math.floor(random() * 2) };
        return {
            id: `${todayKey()}-${i}`,
            kind,
            ...(def.typed ? { type: TYPES[Math.floor(random() * TYPES.length)] } : {}),
            goal,
            progress: 0,
            reward,
            claimed: false,
        };
    });
};

/** Misiones de hoy del usuario (las crea si es un día nuevo). Devuelve true si ha cambiado algo. */
export const ensureMissions = (user, random) => {
    if (user.missions?.date === todayKey()) return false;
    user.missions = { date: todayKey(), list: generateMissions(user, random) };
    user.markModified?.('missions');
    return true;
};

export const missionView = (mission) => ({
    ...mission,
    title: missionTitle(mission),
    done: mission.progress >= mission.goal,
    rewardItems: Object.entries(mission.reward.items || {}).map(([key, qty]) => ({ key, name: allItems()[key]?.name || key, qty })),
});

/**
 * Apunta lo que ha pasado en un combate. `happenings`: [{ what: 'defeat' | 'capture' | 'win', types, kind }].
 * Devuelve las misiones que se acaban de completar (para avisar en el combate).
 */
export const trackMissions = (user, happenings = []) => {
    if (!happenings.length) return [];
    ensureMissions(user);
    const completed = [];
    for (const mission of user.missions.list) {
        if (mission.progress >= mission.goal) continue;
        const before = mission.progress;
        for (const h of happenings) {
            const typed = !mission.type || (h.types || []).includes(mission.type);
            if (mission.kind === 'win-battles' && h.what === 'win') mission.progress += 1;
            if (mission.kind === 'win-trainers' && h.what === 'win' && h.kind !== 'wild') mission.progress += 1;
            if (mission.kind === 'defeat-pokemon' && h.what === 'defeat') mission.progress += 1;
            if (mission.kind === 'defeat-type' && h.what === 'defeat' && typed) mission.progress += 1;
            if (mission.kind === 'capture' && h.what === 'capture') mission.progress += 1;
            if (mission.kind === 'capture-type' && h.what === 'capture' && typed) mission.progress += 1;
        }
        mission.progress = Math.min(mission.goal, mission.progress);
        if (before < mission.goal && mission.progress >= mission.goal) completed.push(missionTitle(mission));
    }
    user.markModified?.('missions');
    return completed;
};

/** Reclama la recompensa de una misión completada. */
export const claimMission = async (user, id) => {
    ensureMissions(user);
    const mission = user.missions.list.find((m) => m.id === id);
    if (!mission) throw new HttpError(404, 'Esa misión no existe (las misiones cambian cada día)');
    if (mission.claimed) throw new HttpError(409, 'Ya has reclamado esta recompensa');
    if (mission.progress < mission.goal) throw new HttpError(409, 'Todavía no has completado la misión');
    user.money = (user.money || 0) + (mission.reward.money || 0);
    for (const [key, qty] of Object.entries(mission.reward.items || {})) {
        // Si no cabe, se queda en el máximo
        addItems(user, key, Math.min(qty, MAX_ITEM_STACK - countOf(user, key)) || 0);
    }
    mission.claimed = true;
    user.markModified('missions');
    await user.save();
    return mission;
};

/**
 * Personalidad de cada entrenador de la máquina: cómo elige sus movimientos (ver PERSONALITIES en engine.js).
 *
 * - Entrenadores normales: según su tipo (Karateka, agresivo; Médium, astuto; Joven, a menudo novato...),
 *   con algo de azar. Son los más fáciles: su habilidad es la de su personalidad.
 * - Entrenadores de gimnasio: igual, pero nunca novatos y algo más hábiles.
 * - Líderes y Liga: expertos, los que mejor eligen.
 * - Rival: la suya (Arrogante, agresivo; Misterioso, astuto...), bastante hábil; el primer combate, flojo.
 * - Equipo Ocaso: los reclutas, agresivos o astutos; el jefe de cada capítulo, experto.
 * - Torre: sin novatos y cada vez más hábiles con la racha.
 *
 * Se guarda en el combate como `ai: { personality, skill }` y se cambia cuando sale otro entrenador.
 */
import { PERSONALITIES } from './engine.js';
import { typeKeyFor } from '../trainerLines.js';

/** Personalidades típicas de cada tipo de entrenador (ver content/trainerLines.js). */
const BY_TYPE = {
    entrenador: ['estratega', 'agresivo', 'cauto'],
    joven: ['novato', 'novato', 'agresivo'],
    chica: ['novato', 'novato', 'cauto'],
    cazabichos: ['novato', 'novato', 'astuto'],
    pescador: ['novato', 'cauto'],
    nadador: ['agresivo', 'cauto'],
    cientifico: ['astuto', 'estratega'],
    mecanico: ['agresivo', 'astuto'],
    montanero: ['cauto', 'agresivo'],
    campista: ['novato', 'cauto'],
    granjero: ['cauto', 'novato'],
    marinero: ['agresivo'],
    buceador: ['cauto', 'astuto'],
    karateka: ['agresivo'],
    domador: ['agresivo', 'estratega'],
    dragones: ['estratega', 'agresivo'],
    medium: ['astuto'],
    psiquico: ['astuto', 'estratega'],
    ornitologo: ['agresivo', 'novato'],
    guay: ['estratega'],
};
/** Sin tipo conocido (o una de cada cuatro veces): cualquiera, con más novatos y agresivos. */
const ANY = ['novato', 'novato', 'agresivo', 'agresivo', 'cauto', 'astuto', 'estratega'];
const RIVALS = { Arrogante: 'agresivo', Entusiasta: 'agresivo', Misterioso: 'astuto', Estratega: 'estratega' };

const pick = (list, random) => list[Math.floor(random() * list.length)];
const skillOf = (personality) => PERSONALITIES[personality]?.skill ?? 0.7;
const style = (personality, skill = skillOf(personality)) => ({ personality, skill: Math.round(skill * 100) / 100 });

/** Personalidad de un entrenador por su nombre ("Karateka Bruno"): la de su tipo casi siempre. */
export const personalityForName = (name, random = Math.random) => {
    const own = BY_TYPE[typeKeyFor(name)];
    return own && random() < 0.75 ? pick(own, random) : pick(ANY, random);
};

/** Entrenador normal (los más fáciles). */
export const trainerStyle = (name, random = Math.random) => style(personalityForName(name, random));

/** Gimnasio y Liga: el líder (o la Liga entera), experto; los demás, sin novatos y algo más hábiles. */
export const gymStyle = (name, { leader = false, league = false } = {}, random = Math.random) => {
    if (leader || league) return style('experto');
    let personality = personalityForName(name, random);
    if (personality === 'novato') personality = pick(['agresivo', 'cauto', 'astuto'], random);
    return style(personality, Math.min(0.85, skillOf(personality) + 0.08));
};

/** Rival: su personalidad, bastante hábil (el primer combate, recién elegido el inicial, flojo). */
export const rivalStyle = (rivalPersonality, { first = false } = {}) =>
    style(RIVALS[rivalPersonality] || 'estratega', first ? 0.5 : 0.85);

/** Equipo Ocaso: el jefe del capítulo, experto; los reclutas, agresivos o astutos. */
export const villainStyle = ({ boss = false } = {}, random = Math.random) =>
    (boss ? style('experto') : style(pick(['agresivo', 'agresivo', 'astuto'], random)));

/** Torre: cualquiera menos novato, más hábil con la racha. */
export const towerStyle = (streak = 0, random = Math.random) => {
    const personality = pick(['agresivo', 'cauto', 'astuto', 'estratega'], random);
    return style(personality, Math.min(0.92, 0.72 + streak * 0.01));
};

/** Nombre visible de la personalidad (para la interfaz). */
export const personalityLabel = (ai) => PERSONALITIES[ai?.personality]?.label || null;

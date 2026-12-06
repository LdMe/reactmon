/**
 * Objetos equipados y habilidades en combate. El motor (engine.js) llama a estas funciones en
 * momentos concretos (al calcular estadísticas y daño, al recibir un golpe, al final del turno...).
 * Un combatiente lleva `heldItem` (clave del objeto o null) y `ability` (nombre de PokeAPI o null).
 * Las habilidades que no están aquí no hacen nada (se ven como "sin efecto en este juego").
 */

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------

/** Potenciadores de tipo (×1,2 a los movimientos de ese tipo). */
export const TYPE_BOOSTERS = {
    'silk-scarf': 'normal', charcoal: 'fire', 'mystic-water': 'water', 'miracle-seed': 'grass', magnet: 'electric',
    'never-melt-ice': 'ice', 'black-belt': 'fighting', 'poison-barb': 'poison', 'soft-sand': 'ground',
    'sharp-beak': 'flying', 'twisted-spoon': 'psychic', 'silver-powder': 'bug', 'hard-stone': 'rock',
    'spell-tag': 'ghost', 'dragon-fang': 'dragon', 'black-glasses': 'dark',
};
const CHOICE_ITEMS = { 'choice-band': 'attack', 'choice-specs': 'spAttack', 'choice-scarf': 'speed' };
export const isChoiceItem = (item) => Boolean(CHOICE_ITEMS[item]);

/** Habilidades con efecto: nombre en castellano y qué hacen (para la ficha del pokemon). */
export const ABILITIES = {
    overgrow: ['Espesura', 'Con poca vida (un tercio o menos), sus movimientos de planta pegan un 50 % más.'],
    blaze: ['Mar Llamas', 'Con poca vida (un tercio o menos), sus movimientos de fuego pegan un 50 % más.'],
    torrent: ['Torrente', 'Con poca vida (un tercio o menos), sus movimientos de agua pegan un 50 % más.'],
    swarm: ['Enjambre', 'Con poca vida (un tercio o menos), sus movimientos de bicho pegan un 50 % más.'],
    intimidate: ['Intimidación', 'Al empezar a luchar, baja el ataque del rival.'],
    levitate: ['Levitación', 'Los movimientos de tierra no le afectan.'],
    static: ['Electricidad Estática', 'Puede paralizar a quien le golpea con un ataque físico (30 %).'],
    'poison-point': ['Punto Tóxico', 'Puede envenenar a quien le golpea con un ataque físico (30 %).'],
    'flame-body': ['Cuerpo Llama', 'Puede quemar a quien le golpea con un ataque físico (30 %).'],
    sturdy: ['Robustez', 'Con la vida llena, aguanta cualquier golpe con 1 PS. Los golpes de KO directo no le afectan.'],
    'thick-fat': ['Sebo', 'Recibe la mitad de daño de los movimientos de fuego y de hielo.'],
    'swift-swim': ['Nado Rápido', 'Dobla su velocidad cuando llueve.'],
    chlorophyll: ['Clorofila', 'Dobla su velocidad cuando hace sol.'],
    'water-absorb': ['Absorbe Agua', 'Los movimientos de agua le curan en vez de dañarle.'],
    'volt-absorb': ['Absorbe Elec', 'Los movimientos eléctricos le curan en vez de dañarle.'],
    'flash-fire': ['Absorbe Fuego', 'Los movimientos de fuego no le afectan.'],
    guts: ['Agallas', 'Con un estado alterado, su ataque sube un 50 % (y la quemadura no se lo baja).'],
    'huge-power': ['Potencia', 'Dobla su ataque.'],
    'pure-power': ['Energía Pura', 'Dobla su ataque.'],
    'inner-focus': ['Foco Interno', 'No retrocede.'],
    insomnia: ['Insomnio', 'No se puede dormir.'],
    'vital-spirit': ['Espíritu Vital', 'No se puede dormir.'],
    limber: ['Flexibilidad', 'No se puede paralizar.'],
    immunity: ['Inmunidad', 'No se puede envenenar.'],
    'water-veil': ['Velo Agua', 'No se puede quemar.'],
    'magma-armor': ['Escudo Magma', 'No se puede congelar.'],
    'own-tempo': ['Ritmo Propio', 'No se puede confundir.'],
    'clear-body': ['Cuerpo Puro', 'El rival no puede bajarle las estadísticas.'],
    'white-smoke': ['Humo Blanco', 'El rival no puede bajarle las estadísticas.'],
    'keen-eye': ['Vista Lince', 'El rival no puede bajarle la precisión.'],
    'hyper-cutter': ['Corte Fuerte', 'El rival no puede bajarle el ataque.'],
    'rock-head': ['Cabeza Roca', 'No recibe daño de retroceso.'],
    'speed-boost': ['Impulso', 'Su velocidad sube al final de cada turno.'],
    'compound-eyes': ['Ojo Compuesto', 'Sus movimientos son un 30 % más precisos.'],
    'serene-grace': ['Dicha', 'Dobla la probabilidad de los efectos secundarios de sus movimientos.'],
    drizzle: ['Llovizna', 'Al empezar a luchar, hace llover.'],
    drought: ['Sequía', 'Al empezar a luchar, hace sol.'],
    'sand-stream': ['Chorro Arena', 'Al empezar a luchar, levanta una tormenta de arena.'],
    oblivious: ['Despiste', 'No se puede enamorar.'],
    pressure: ['Presión', 'Los movimientos que usan contra él gastan un PP más.'],
    'run-away': ['Fuga', 'Siempre puede huir de los salvajes.'],
    'early-bird': ['Madrugar', 'Se despierta antes.'],
    synchronize: ['Sincronía', 'Si lo envenenan, paralizan o queman, le pasa lo mismo a quien lo hizo.'],
    'shed-skin': ['Mudar', 'A veces se cura del estado al final del turno.'],
    'shell-armor': ['Caparazón', 'No recibe golpes críticos.'],
    'battle-armor': ['Armadura Batalla', 'No recibe golpes críticos.'],
    'natural-cure': ['Cura Natural', 'Se cura del estado al retirarse.'],
    damp: ['Humedad', 'Nadie puede usar Autodestrucción ni Explosión.'],
    'cute-charm': ['Gran Encanto', 'Puede enamorar a quien lo toca.'],
    'sand-veil': ['Velo Arena', 'Más evasión con tormenta de arena, que no le daña.'],
    'lightning-rod': ['Pararrayos', 'Los movimientos eléctricos no le afectan y le suben el Ataque Especial.'],
    soundproof: ['Insonorizar', 'Los movimientos de sonido no le afectan.'],
    pickup: ['Recogida', 'A veces encuentra un objeto al ganar un combate.'],
    'shield-dust': ['Polvo Escudo', 'Los efectos secundarios de los ataques no le afectan.'],
    trace: ['Calco', 'Al entrar, copia la habilidad del rival.'],
    hustle: ['Entusiasmo', 'Más Ataque, pero menos precisión en los ataques físicos.'],
    'effect-spore': ['Efecto Espora', 'Puede envenenar, paralizar o dormir a quien lo toca.'],
    'sticky-hold': ['Viscosidad', 'No le pueden quitar el objeto.'],
    'liquid-ooze': ['Lodo Líquido', 'Quien le absorbe vida se hace daño.'],
    'suction-cups': ['Ventosas', 'No le pueden obligar a cambiarse.'],
    'magnet-pull': ['Imán', 'Los de tipo acero no pueden huir ni cambiarse.'],
    'rain-dish': ['Cura Lluvia', 'Recupera vida con lluvia.'],
    'arena-trap': ['Trampa Arena', 'El rival no puede huir ni cambiarse (salvo voladores).'],
    stench: ['Hedor', 'Sus ataques pueden hacer retroceder.'],
    'cloud-nine': ['Aclimatación', 'Anula los efectos del clima.'],
    'air-lock': ['Bucle Aire', 'Anula los efectos del clima.'],
    'shadow-tag': ['Sombra Trampa', 'El rival no puede huir ni cambiarse.'],
    'rough-skin': ['Piel Tosca', 'Daña a quien lo toca.'],
    truant: ['Ausente', 'Solo actúa un turno de cada dos.'],
    'color-change': ['Cambio Color', 'Cambia al tipo del ataque que recibe.'],
    'wonder-guard': ['Superguarda', 'Solo le dañan los ataques supereficaces.'],
    forecast: ['Predicción', 'Cambia de tipo con el clima.'],
    'marvel-scale': ['Escama Especial', 'Con un problema de estado, sube su Defensa.'],
    plus: ['Más', 'Sin efecto en combates individuales.'],
    minus: ['Menos', 'Sin efecto en combates individuales.'],
    illuminate: ['Iluminación', 'Sin efecto en combate.'],
};
export const abilityLabel = (name) => ABILITIES[name]?.[0] || null;

/**
 * Añade a los eventos del motor el nombre en castellano del objeto (`itemName`) y de la habilidad
 * (`abilityLabel`), para los mensajes del cliente. `itemNames`: clave -> nombre (catálogo de objetos).
 */
export const labelEvents = (events, itemNames) => {
    for (const e of events) {
        if (e.item && !e.itemName && itemNames[e.item]) e.itemName = itemNames[e.item];
        // Truco: los dos objetos que cambian de manos
        for (const key of ['got', 'gave']) if (e[key] && itemNames[e[key]]) e[key + 'Name'] = itemNames[e[key]];
        if (e.ability && !e.abilityLabel) e.abilityLabel = abilityLabel(e.ability) || e.ability;
        if (e.traced && !e.tracedLabel) e.tracedLabel = abilityLabel(e.traced) || e.traced;
    }
    return events;
};

const STATUS_BLOCK = {
    insomnia: 'sleep', 'vital-spirit': 'sleep', limber: 'paralysis', immunity: 'poison', 'water-veil': 'burn', 'magma-armor': 'freeze',
};
const PINCH = { overgrow: 'grass', blaze: 'fire', torrent: 'water', swarm: 'bug' };
const CONTACT_STATUS = { static: 'paralysis', 'poison-point': 'poison', 'flame-body': 'burn' };
const EFFECT_SPORE = ['poison', 'paralysis', 'sleep'];
/** Anulan el clima mientras están luchando (Aclimatación, Bucle Aire). */
export const WEATHERLESS = ['cloud-nine', 'air-lock'];
/** Tipo de Castform (Predicción) con cada clima. */
const FORECAST = { rain: 'water', sun: 'fire', hail: 'ice' };
const ENTRY_WEATHER = { drizzle: 'rain', drought: 'sun', 'sand-stream': 'sandstorm' };

/** Habilidad de un pokemon (la suya o, si no tiene, la primera no oculta de su especie). */
export const abilityOf = (pokemon) => {
    if (pokemon.ability) return pokemon.ability;
    const list = (pokemon.abilities || []).filter((a) => !a.is_hidden);
    return list[0]?.ability?.name || null;
};

// ---------------------------------------------------------------------------
// Estadísticas, velocidad y precisión
// ---------------------------------------------------------------------------

/** Multiplicador de una estadística por objeto y habilidad. `field`: para las habilidades de clima. */
export const statModifier = (c, stat, field = null) => {
    let m = 1;
    if (CHOICE_ITEMS[c.heldItem] === stat) m *= 1.5;
    if (stat === 'attack' && (c.ability === 'huge-power' || c.ability === 'pure-power')) m *= 2;
    if (stat === 'attack' && c.ability === 'guts' && c.status) m *= 1.5;
    if (stat === 'attack' && c.ability === 'hustle') m *= 1.5;
    if (stat === 'defense' && c.ability === 'marvel-scale' && c.status) m *= 1.5;
    if (stat === 'speed') {
        const weather = field?.weather?.type;
        if (c.ability === 'swift-swim' && weather === 'rain') m *= 2;
        if (c.ability === 'chlorophyll' && weather === 'sun') m *= 2;
    }
    return m;
};

/** Precisión por habilidades: Ojo Compuesto, Entusiasmo (físicos, peor) y Velo Arena del defensor (con tormenta de arena). */
export const accuracyModifier = (attacker, move = null, defender = null, field = null) => {
    let m = attacker.ability === 'compound-eyes' ? 1.3 : 1;
    if (attacker.ability === 'hustle' && move?.damageClass === 'physical') m *= 0.8;
    if (defender?.ability === 'sand-veil' && field?.weather?.type === 'sandstorm') m *= 0.8;
    return m;
};

/** ¿Ignora la quemadura para el daño físico? */
export const ignoresBurn = (attacker) => attacker.ability === 'guts';

// ---------------------------------------------------------------------------
// Daño
// ---------------------------------------------------------------------------

/** Multiplicador de daño del atacante (objetos y habilidades) y del defensor. */
export const damageModifier = (attacker, defender, move, effectivenessValue) => {
    let m = 1;
    if (TYPE_BOOSTERS[attacker.heldItem] === move.type) m *= 1.2;
    if (attacker.heldItem === 'life-orb') m *= 1.3;
    if (attacker.heldItem === 'expert-belt' && effectivenessValue > 1) m *= 1.2;
    if (PINCH[attacker.ability] === move.type && attacker.hp <= attacker.maxHp / 3) m *= 1.5;
    if (defender.ability === 'thick-fat' && (move.type === 'fire' || move.type === 'ice')) m *= 0.5;
    // Absorbe Fuego: tras absorber un ataque de fuego, los suyos pegan más
    if (attacker.volatile?.flashFire && move.type === 'fire') m *= 1.5;
    return m;
};

/**
 * ¿La habilidad del defensor anula el movimiento? 'absorb' (le cura), 'immune' o null.
 * Solo movimientos que van contra el rival.
 */
export const abilityBlocks = (defender, move) => {
    if (defender.ability === 'levitate' && move.type === 'ground' && move.damageClass !== 'status') return 'immune';
    if (defender.ability === 'flash-fire' && move.type === 'fire') return 'flash-fire';
    // Pararrayos (como en los juegos modernos): inmune a los eléctricos y sube su ataque especial
    if (defender.ability === 'lightning-rod' && move.type === 'electric' && move.damageClass !== 'status') return 'lightning-rod';
    if (defender.ability === 'water-absorb' && move.type === 'water') return 'absorb';
    if (defender.ability === 'volt-absorb' && move.type === 'electric') return 'absorb';
    return null;
};

/** ¿Aguanta con 1 PS un golpe que le debilitaría? (Banda focus o Robustez, con la vida llena) */
export const enduresHit = (defender, wasFull) => {
    if (!wasFull) return null;
    if (defender.heldItem === 'focus-sash') return 'item';
    if (defender.ability === 'sturdy') return 'ability';
    return null;
};

export const ohkoImmune = (defender) => defender.ability === 'sturdy';
/** Caparazón, Armadura Batalla: no recibe golpes críticos. */
export const critImmune = (defender) => defender.ability === 'shell-armor' || defender.ability === 'battle-armor';
/** Despiste: no se enamora. */
export const blocksAttract = (c) => c.ability === 'oblivious';
/** Polvo Escudo: no le llegan los efectos secundarios de los ataques. */
export const shieldDust = (c) => c.ability === 'shield-dust';
/** Viscosidad: no le pueden quitar el objeto. */
export const stickyHold = (c) => c.ability === 'sticky-hold';
/** Ventosas: Rugido y Remolino no le echan. */
export const suctionCups = (c) => c.ability === 'suction-cups';
/** Insonorizar: inmune a los movimientos de sonido. */
export const soundproof = (c) => c.ability === 'soundproof';
/** Humedad: nadie puede usar Explosión ni Autodestrucción. */
export const damp = (c) => c.ability === 'damp';
/** Lodo Líquido: quien le absorbe vida (Absorber, Drenadoras...) se hace daño en lugar de curarse. */
export const liquidOoze = (c) => c.ability === 'liquid-ooze';
/** Hedor: 10 % de hacer retroceder con sus ataques (como en los juegos modernos). */
export const stenchFlinch = (c) => (c.ability === 'stench' ? 10 : 0);
/** Madrugar: el sueño se le pasa el doble de rápido. */
export const sleepStep = (c) => (c.ability === 'early-bird' ? 2 : 1);
/** Presión: los movimientos contra él gastan un PP más. */
export const extraPpCost = (target) => (target?.ability === 'pressure' ? 1 : 0);
/** Sincronía: le devuelve al rival la quemadura, la parálisis o el veneno. */
export const synchronizes = (c, status) => c.ability === 'synchronize' && ['burn', 'paralysis', 'poison'].includes(status);
/** Superguarda: solo le afectan los ataques muy eficaces. */
export const wonderGuard = (c) => c.ability === 'wonder-guard';
/** Cambio Color: pasa a ser del tipo del ataque que le golpea. */
export const colorChange = (c) => c.ability === 'color-change';
/** Ausente: se mueve un turno sí y otro no. */
export const truant = (c) => c.ability === 'truant';
/** Mudar: 1/3 de curarse del estado al final de cada turno. */
export const shedSkin = (c) => c.ability === 'shed-skin';
/** Cura Lluvia: recupera 1/16 con lluvia. */
export const rainDishHeal = (c, field) => (c.ability === 'rain-dish' && field?.weather?.type === 'rain' && c.hp > 0 && c.hp < c.maxHp ? Math.max(1, Math.floor(c.maxHp / 16)) : 0);
/** Velo Arena: no le daña la tormenta de arena. */
export const weatherImmuneByAbility = (c, weather) => weather === 'sandstorm' && c.ability === 'sand-veil';
/** Predicción (Castform): su tipo según el clima. */
export const forecastType = (c, field) => (c.ability === 'forecast' ? FORECAST[field?.weather?.type] || 'normal' : null);
/** Piel Tosca: daño a quien le golpea con un ataque físico (1/8 de su vida, como en los juegos modernos). */
export const roughSkinDamage = (defender, attacker) => (defender.ability === 'rough-skin' ? Math.max(1, Math.floor(attacker.maxHp / 8)) : 0);
/** Cura Natural: se cura el estado al retirarse. */
export const naturalCure = (c) => c.ability === 'natural-cure';
/** Fuga: siempre puede huir de los salvajes. */
export const runAway = (c) => c.ability === 'run-away';
/** Recogida: a veces encuentra un objeto al ganar. */
export const hasPickup = (c) => c.ability === 'pickup';

/**
 * ¿La habilidad de `holder` impide huir o cambiarse a `target`? Sombra Trampa (salvo otro con Sombra Trampa),
 * Trampa Arena (salvo voladores y Levitación) e Imán (a los de acero).
 */
export const trapsByAbility = (holder, target) => {
    if (!holder || !target || holder.hp <= 0) return false;
    const types = target.types || [];
    if (holder.ability === 'shadow-tag') return target.ability !== 'shadow-tag';
    if (holder.ability === 'arena-trap') return !types.includes('flying') && target.ability !== 'levitate';
    if (holder.ability === 'magnet-pull') return types.includes('steel');
    return false;
};
export const noRecoil = (attacker) => attacker.ability === 'rock-head';
export const blocksFlinch = (c) => c.ability === 'inner-focus';
export const blocksConfusion = (c) => c.ability === 'own-tempo';
export const effectChanceMultiplier = (attacker) => (attacker.ability === 'serene-grace' ? 2 : 1);

/** ¿Su habilidad impide este estado? */
export const blocksStatus = (c, status) => STATUS_BLOCK[c.ability] === status;

/** ¿Su habilidad impide que el rival le baje esta estadística? */
export const blocksStatDrop = (c, stat) =>
    c.ability === 'clear-body' || c.ability === 'white-smoke'
    || (c.ability === 'keen-eye' && stat === 'accuracy')
    || (c.ability === 'hyper-cutter' && stat === 'attack');

/** Estado que provoca su habilidad al recibir un golpe físico (30 %), o null. */
export const contactStatus = (defender) => CONTACT_STATUS[defender.ability] || null;
/**
 * Lo que provoca su habilidad al recibir un golpe físico: { status } (Electricidad Estática, Punto Tóxico,
 * Cuerpo Llama: 30 %; Efecto Espora: 10 %, uno al azar) o { infatuate } (Gran Encanto: 30 %), o null.
 */
export const contactEffect = (defender, rng) => {
    if (CONTACT_STATUS[defender.ability]) return rng() < 0.3 ? { status: CONTACT_STATUS[defender.ability] } : null;
    if (defender.ability === 'effect-spore') return rng() < 0.1 ? { status: EFFECT_SPORE[Math.floor(rng() * 3)] } : null;
    if (defender.ability === 'cute-charm') return rng() < 0.3 ? { infatuate: true } : null;
    return null;
};

// ---------------------------------------------------------------------------
// Bayas y objetos que se gastan
// ---------------------------------------------------------------------------

/** Baya de curación: si le queda la mitad de la vida o menos, se la come. Devuelve los PS a curar o 0. */
export const berryHeal = (c) => {
    if (c.hp <= 0 || c.hp > c.maxHp / 2) return 0;
    if (c.heldItem === 'oran-berry') return 10;
    if (c.heldItem === 'sitrus-berry') return Math.floor(c.maxHp / 4);
    return 0;
};
/** Baya ziuela: cura el estado nada más sufrirlo. */
export const curesStatusAtOnce = (c) => c.heldItem === 'lum-berry';

// ---------------------------------------------------------------------------
// Entrada y final del turno
// ---------------------------------------------------------------------------

/** Lo que hace su habilidad al salir a luchar: { intimidate } o { weather } o null. */
export const entryEffect = (c) => {
    if (c.ability === 'intimidate') return { intimidate: true };
    if (c.ability === 'trace') return { trace: true };
    if (ENTRY_WEATHER[c.ability]) return { weather: ENTRY_WEATHER[c.ability] };
    return null;
};

export const leftoversHeal = (c) => (c.heldItem === 'leftovers' && c.hp > 0 && c.hp < c.maxHp ? Math.max(1, Math.floor(c.maxHp / 16)) : 0);
export const speedBoostAtEnd = (c) => c.ability === 'speed-boost';
export const lifeOrbRecoil = (c) => (c.heldItem === 'life-orb' ? Math.max(1, Math.floor(c.maxHp / 10)) : 0);
export const quickClaw = (c) => c.heldItem === 'quick-claw';

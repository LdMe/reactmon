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
    }
    return events;
};

const STATUS_BLOCK = {
    insomnia: 'sleep', 'vital-spirit': 'sleep', limber: 'paralysis', immunity: 'poison', 'water-veil': 'burn', 'magma-armor': 'freeze',
};
const PINCH = { overgrow: 'grass', blaze: 'fire', torrent: 'water', swarm: 'bug' };
const CONTACT_STATUS = { static: 'paralysis', 'poison-point': 'poison', 'flame-body': 'burn' };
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
    if (stat === 'speed') {
        const weather = field?.weather?.type;
        if (c.ability === 'swift-swim' && weather === 'rain') m *= 2;
        if (c.ability === 'chlorophyll' && weather === 'sun') m *= 2;
    }
    return m;
};

export const accuracyModifier = (attacker) => (attacker.ability === 'compound-eyes' ? 1.3 : 1);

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
    return m;
};

/**
 * ¿La habilidad del defensor anula el movimiento? 'absorb' (le cura), 'immune' o null.
 * Solo movimientos que van contra el rival.
 */
export const abilityBlocks = (defender, move) => {
    if (defender.ability === 'levitate' && move.type === 'ground' && move.damageClass !== 'status') return 'immune';
    if (defender.ability === 'flash-fire' && move.type === 'fire') return 'immune';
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
    if (ENTRY_WEATHER[c.ability]) return { weather: ENTRY_WEATHER[c.ability] };
    return null;
};

export const leftoversHeal = (c) => (c.heldItem === 'leftovers' && c.hp > 0 && c.hp < c.maxHp ? Math.max(1, Math.floor(c.maxHp / 16)) : 0);
export const speedBoostAtEnd = (c) => c.ability === 'speed-boost';
export const lifeOrbRecoil = (c) => (c.heldItem === 'life-orb' ? Math.max(1, Math.floor(c.maxHp / 10)) : 0);
export const quickClaw = (c) => c.heldItem === 'quick-claw';

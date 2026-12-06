import { getName } from './utils.js';
import { getTypeData,getReducedTypeData } from './typeController.js';
import { fetchData, findOrCreate } from './utils.js';
import Pokemon from '../../models/pokemon.js';
import MoveTemplate from '../../models/templates/move.js';
import { get } from 'mongoose';

const moveUrl = 'https://pokeapi.co/api/v2/move';
const filterMovesByLevel = (moves, level) => {
    const filteredMoves = moves.filter((move) => {
        if (move.level !== null) {
            return move.level <= level && move.method === 'level-up';
        }
        return move.version_group_details[0].level_learned_at <= level && move.version_group_details[0].move_learn_method.name === 'level-up';
    });
    return filteredMoves;
}
const sortMovesByPower = (moves,descendant=true) => {
    const newMoves = [...moves];
    newMoves.sort((a,b)=>{
        if(descendant){
            return b.power - a.power;
        }
        return a.power - b.power;
    });
    return newMoves;
}
    
const getNRandomUniqueMoves = async (moves, n) => {
    const movesToChoose = [...moves];
    const chosenMoves = [];
    /* try to get n moves with their data, prioritizing moves with  power */
    while (chosenMoves.length < n && movesToChoose.length > 0) {
        const randomIndex = Math.floor(Math.random() * movesToChoose.length);
        const move = movesToChoose[randomIndex];
        const moveData = await getMoveData(move);
        if(!moveData){
            movesToChoose.splice(randomIndex, 1);
            continue;
        }
        if (moveData.power === null) {
           moveData.power = 0;
        }
        chosenMoves.push(moveData);
        movesToChoose.splice(randomIndex, 1);

    }
    return chosenMoves;
}
const getNRandomUniqueMovesForLevel = async (moves, level, n) => {

    const movesToChoose = filterMovesByLevel(moves, level);
    const chosenMoves = await getNRandomUniqueMoves(movesToChoose, n);

    return chosenMoves;
}

const getGoodMovesForLevel = async (moves,level,numMoves=4) => {
    const movesToChoose = filterMovesByLevel(moves, level);
    const sortedMoves = sortMovesByPower(movesToChoose);
    let newMoves = [];
    while (sortedMoves.length > 0 && newMoves.length < numMoves) {
        const move = sortedMoves.pop();
        const moveData = await getMoveData(move);
        if(!moveData) continue;
        if (moveData.power >= level) {
            
            newMoves.push(getReducedMoveData(moveData));
        }
    }
    return newMoves;
}

/**
 * Movimientos de estado que merecen la pena en un entrenador (dormir, envenenar, subir estadísticas,
 * curarse, Púas...). Los entrenadores conservan uno si lo tienen o, a veces, aprenden uno de su lista.
 */
export const GOOD_STATUS_MOVES = new Set([
    'spore', 'sleep-powder', 'hypnosis', 'sing', 'lovely-kiss', 'grass-whistle', 'yawn',
    'toxic', 'thunder-wave', 'stun-spore', 'glare', 'will-o-wisp', 'confuse-ray', 'leech-seed', 'attract',
    'swords-dance', 'dragon-dance', 'calm-mind', 'bulk-up', 'agility', 'amnesia', 'iron-defense', 'cosmic-power', 'growth', 'curse', 'belly-drum',
    'recover', 'soft-boiled', 'milk-drink', 'slack-off', 'synthesis', 'moonlight', 'morning-sun', 'rest', 'wish',
    'spikes', 'reflect', 'light-screen', 'baton-pass', 'taunt', 'encore', 'substitute', 'destiny-bond', 'protect',
]);
const isGoodStatus = (move) => GOOD_STATUS_MOVES.has(move?.name);

const changeBadMoveForGoodMove = async (oldActiveMoves,moves,level, random = Math.random) => {
    const activeMoves = [...oldActiveMoves];
    // Un buen movimiento de estado que ya tenga no se cambia por otro de daño
    const keep = activeMoves.find(isGoodStatus);
    const result = await replaceWeakMoves(activeMoves, moves, level, keep);
    if (keep || random() >= 0.5) return result;
    // Si no tenía ninguno: la mitad de las veces aprende uno de los suyos (en lugar del más flojo)
    const known = new Set(result.map((m) => m.name));
    const candidates = filterMovesByLevel(moves, level).map((m) => ({ name: m.name ?? m.move?.name })).filter((m) => isGoodStatus(m) && !known.has(m.name));
    if (candidates.length === 0 || result.length < 3) return result;
    const chosen = await getMoveData(candidates[Math.floor(random() * candidates.length)]);
    if (!chosen) return result;
    const weakest = sortMovesByPower(result, false)[0];
    return result.map((m) => (m === weakest ? getReducedMoveData(chosen) : m));
};

/** Cambia los movimientos más flojos por los mejores que aprende a su nivel (menos `keep`). */
const replaceWeakMoves = async (activeMoves, moves, level, keep) => {

    const goodMoves = await getGoodMovesForLevel(moves, level,4);
    if (goodMoves.length === 0) {
        return activeMoves;
    }
    const newGoodMoves = goodMoves.filter((move) => activeMoves.findIndex((activeMove) => activeMove.name === move.name) === -1);
    if (newGoodMoves.length === 0) {
        return activeMoves;
    }
    for(const move of newGoodMoves){
        const sortedMoves = sortMovesByPower(activeMoves.filter((m) => m !== keep),false);
        if (sortedMoves.length === 0) break;
        const badMove = sortedMoves[0];
        const index = activeMoves.findIndex((activeMove)=>{return activeMove.name === badMove.name});
        if(index !== -1){
            activeMoves[index] = move;
            sortedMoves.shift();
        }
    }
    
    return activeMoves;
}

/** Completa `meta` (efectos secundarios) de un movimiento guardado sin él. Sin red no hace nada. */
const backfillMeta = async (moveDoc) => {
    const [error, data] = await fetchData(`${moveUrl}/${moveDoc.name}`);
    if (error || !data) return false;
    moveDoc.meta = data.meta || null;
    await moveDoc.save();
    return true;
};

const getMoveData = async(move,reduced=false) =>{
    try {
        if(!move){
            return null;
        }
        const existingMove = await MoveTemplate.findOne({name:move.name});
        if (existingMove && existingMove.meta === undefined) {
            // Movimientos guardados antes de que el esquema tuviera `meta`: se completa una vez
            await backfillMeta(existingMove);
        }
        if(existingMove){
            if(reduced){
                return getReducedMoveData(existingMove);
            }
            return existingMove;
        }
        const newMove = await findOrCreate(`move:${move.name}`, () => MoveTemplate.findOne({ name: move.name }), async () => {
            const [error,data] = await fetchData(`${moveUrl}/${move.name}`);
            if(error){
                throw error;
            }
            data.power = data.power || 0;
            const typeData = await getTypeData(data.type);
            const doc = new MoveTemplate(data);
            doc.type = typeData;
            await doc.save();
            return doc;
        });
        return reduced ? getReducedMoveData(newMove) : newMove;
    } catch (error) {
        console.error(error);
        return null;
    }
    
}

/**
 * El pokemon aprende un movimiento nuevo (al subir de nivel).
 * Con menos de cuatro, se añade. Con cuatro, queda pendiente en `pendingMoves`
 * y el jugador decide cuál olvidar (POST /api/user/pokemons/:id/learn).
 */
const addMove = async(pokemon,move)=>{
    const name = move.name;
    if(pokemon.activeMoves.find((activeMove)=>{return activeMove.name === name})){
        return pokemon;
    }
    const moveData = await getMoveData(move);
    if (!moveData) {
        return pokemon;
    }
    const newPokemon = await Pokemon.findById(pokemon._id);
    if (newPokemon.activeMoves.length < 4) {
        newPokemon.activeMoves.push(moveData._id);
    } else if (!newPokemon.pendingMoves.includes(name)) {
        newPokemon.pendingMoves.push(name);
    }
    await newPokemon.save();
    return Pokemon.findById(pokemon._id);
}

const getReducedMoveDataFromDb = async (name) => {
    try {
        const move = await MoveTemplate.findOne({name});
        return getReducedMoveData(move);
    } catch (error) {
        console.error(error);
        return null;
    }
}
const getMoveIdFromName = async (name) => {
    try {
        const move = await MoveTemplate.findOne({name});
        return move._id;
    } catch (error) {
        console.error(error);
        return null;
    }
}
const getReducedMoveData = (move) => {
    return {
        _id: move._id,
        name: move.name,
        power: move.power,
        accuracy: move.accuracy,
        pp: move.pp,
        type: getReducedTypeData(move.type),
        damage_class: move.damage_class,
        names: move.names,
    }
}

export {
    backfillMeta,
    filterMovesByLevel,
    getNRandomUniqueMoves,
    getNRandomUniqueMovesForLevel,
    getMoveData,
    addMove,
    getReducedMoveData,
    getReducedMoveDataFromDb,
    changeBadMoveForGoodMove,
    getMoveIdFromName
}

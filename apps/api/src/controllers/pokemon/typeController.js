import {getName} from "./utils.js";
import {fetchData, findOrCreate} from "./utils.js";
import TypeTemplate from "../../models/templates/type.js";
const typeUrl = 'https://pokeapi.co/api/v2/type';
const getTypesData = async (pokemon,reduced=false) => {
    const types = pokemon.types;
    const typesData = await Promise.all(types.map(async (type) => {
        const typeData = await getTypeData({name:type });
        if(reduced){
            return getReducedTypeData(typeData);
        }
        return typeData;
    }));
    return typesData;
}
const getTypesFromDB = async () => {
    const types = await TypeTemplate.find();
    return types;
}
const getReducedTypeData = type => {
    let typeData = type.type || type;
    return {
        _id: typeData._id,
        name: typeData.name,
        damage_relations: typeData.damage_relations,
        names: typeData.names,
    }
}
    
const getTypeData = async(type,reduced=false) =>{
    const existingType = await TypeTemplate.findOne({name:type.name});
    if(existingType){
        if(reduced){
            return getReducedTypeData(existingType);
        }
        return existingType;
    }
    const typeData = await findOrCreate(`type:${type.name}`, () => TypeTemplate.findOne({ name: type.name }), async () => {
        const [error,data] = await fetchData(`${typeUrl}/${type.name}`);
        if(error){
            throw error;
        }
        return TypeTemplate.create(data);
    });
    if(reduced){
        return getReducedTypeData(typeData);
    }
    return typeData;
}

export {
    getTypesData,
    getTypeData,
    getReducedTypeData,
    getTypesFromDB
}
export default {
    getTypesData,
    getTypeData,
    getReducedTypeData,
    getTypesFromDB

}
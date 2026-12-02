const getName = (names,language) => {
    try{
        const name = names.find((name)=>{return name.language.name === language});
        return name ? name.name : names[0].name;
    }
    catch(error){
        console.error(error);
        return names[0].name;
    }
}

const fetchData = async (url,options) => {

    if(url.includes("undefined")){
        throw new Error("url is undefined");
    }
    try{
        const response = await fetch(url,options);
        const data = await response.json();
        return [null,data]
    }
    catch(error){
        console.error(error);
        return [error,null];
    }
}

/**
 * Busca un documento y, si no está, lo crea una sola vez aunque lo pidan varias peticiones a la vez
 * (p. ej. los tres iniciales aprenden Placaje al mismo tiempo). Las que llegan mientras se crea esperan
 * a esa misma creación; si aun así choca con la clave única (otro proceso), se lee el que ya se guardó.
 * find(): el documento o null. create(): lo crea y lo devuelve.
 */
const creating = new Map();
const findOrCreate = async (key, find, create) => {
    const existing = await find();
    if (existing) return existing;
    if (creating.has(key)) return creating.get(key);
    const promise = (async () => {
        try {
            return await create();
        } catch (error) {
            if (error?.code === 11000) {
                const saved = await find();
                if (saved) return saved;
            }
            throw error;
        }
    })().finally(() => creating.delete(key));
    creating.set(key, promise);
    return promise;
};

export {
    getName,
    fetchData,
    findOrCreate
};


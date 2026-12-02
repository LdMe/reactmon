const API_URL = import.meta.env.VITE_BACKEND_HOST

const fetchData = async(route,method,inputData=null)=>{
    const url = new URL(API_URL + route);
    const fetchOptions = {
        // fetch solo normaliza algunos métodos (no "patch"): se manda siempre en mayúsculas
        method: method.toUpperCase(),
        headers:{
            "Content-Type": "application/json"
        },
        credentials: "include"
    }
    if(inputData){
        if(method === "get"){
            Object.keys(inputData).forEach(key=>{
                url.searchParams.append(key,inputData[key]);
            })
        }
        else if(method === "post" || method === "put" || method === "patch"){
            fetchOptions.body = JSON.stringify(inputData);
        }
    }
    try {
        const result = await fetch(url.toString(),fetchOptions);
        await checkStatus(result);
        const data  = await result.json();
        return data;
    } catch (error) {
        console.error("error",error);
        // status permite distinguir sesión caducada (401) del resto de errores
        return ({error:error.message, status: error.status})
    }
}
/** En errores usa el mensaje del servidor ({ error }) si lo hay; si no, el texto del estado HTTP. */
async function checkStatus(response) {
    if (response.status >= 200 && response.status < 300) {
        return response;
    } else {
        const body = await response.json().catch(() => null);
        const error = new Error(body?.error || response.statusText);
        error.response = response;
        error.status = response.status;
        throw error;
    }
}
export default fetchData;

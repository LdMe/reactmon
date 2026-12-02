import { useEffect, useState } from "react";
import { getItems } from "./api/game";

let cache = null;
let loading = null;

/** Catálogo de objetos { clave: objeto }, compartido por toda la app (se pide una vez). */
const useItemCatalog = () => {
    const [catalog, setCatalog] = useState(cache || {});
    useEffect(() => {
        if (cache) return;
        loading = loading || getItems().then((data) => {
            if (Array.isArray(data)) cache = Object.fromEntries(data.map((i) => [i.key, i]));
            return cache || {};
        });
        let cancelled = false;
        loading.then((c) => { if (!cancelled) setCatalog(c); });
        return () => { cancelled = true; };
    }, []);
    return catalog;
};

export default useItemCatalog;

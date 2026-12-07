import { useEffect, useState } from "react";

/** Si se cumple una media query (p. ej. "(min-width: 960px)"); se actualiza al cambiar el tamaño. */
const useMediaQuery = (query) => {
    const get = () => typeof window !== "undefined" && window.matchMedia?.(query).matches;
    const [matches, setMatches] = useState(get);
    useEffect(() => {
        const list = window.matchMedia?.(query);
        if (!list) return undefined;
        const onChange = () => setMatches(list.matches);
        onChange();
        list.addEventListener("change", onChange);
        return () => list.removeEventListener("change", onChange);
    }, [query]);
    return Boolean(matches);
};

export default useMediaQuery;

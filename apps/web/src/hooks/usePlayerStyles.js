import { useEffect, useState } from "react";
import fetchData from "../utils/api/fetch";

/** Aspecto y título de unos jugadores: { [nombre]: { appearance, title } }. Se pide cuando cambia la lista. */
const usePlayerStyles = (names) => {
    const [styles, setStyles] = useState({});
    const key = [...new Set((names || []).filter(Boolean))].sort().join(",");
    useEffect(() => {
        if (!key) return;
        let cancelled = false;
        fetchData("/api/style/players", "get", { u: key }).then((res) => {
            if (!cancelled && res && !res.error) setStyles(res);
        });
        return () => { cancelled = true; };
    }, [key]);
    return styles;
};

export default usePlayerStyles;

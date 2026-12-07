import { useRef, useState } from "react";

/**
 * Funciones que no cambian entre renders pero llaman siempre a la versión más reciente.
 * Para repartir por contexto funciones que leen el estado (refreshUserData, getMisPokemons...):
 * así las pantallas pueden ponerlas en las dependencias de un efecto sin que se repita en bucle.
 * `fns` debe tener siempre las mismas claves.
 */
const useStableCallbacks = (fns) => {
    const latest = useRef(fns);
    latest.current = fns;
    const [stable] = useState(() => Object.fromEntries(
        Object.keys(fns).map((key) => [key, (...args) => latest.current[key](...args)]),
    ));
    return stable;
};

export default useStableCallbacks;

import { createContext, useContext, useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Marco de la app:
 *   setImmersive(true)  esconde la barra de pestañas y la cabecera de sección (combates)
 *   infoTarget          dónde va la explicación de la pantalla (bajo la cabecera, se abre con ⓘ)
 *   setHasInfo          la pantalla tiene explicación (la cabecera enseña el botón ⓘ)
 */
const ShellContext = createContext({ setImmersive: () => { }, infoTarget: null, setHasInfo: () => { } });

/** Mientras esté montado el componente que lo llama, la pantalla va sin barra de pestañas (p. ej. un combate). */
export const useImmersive = () => {
    const { setImmersive } = useContext(ShellContext);
    useEffect(() => {
        setImmersive(true);
        return () => setImmersive(false);
    }, [setImmersive]);
};

/**
 * Explicación de la pantalla (reglas, cómo funciona): en lugar de un panel de texto al principio,
 * va plegada bajo la cabecera y se abre con el botón ⓘ (abierta la primera vez que se entra).
 * Fuera de una pantalla con cabecera no se enseña.
 */
export const ScreenInfo = ({ children }) => {
    const { infoTarget, setHasInfo } = useContext(ShellContext);
    useEffect(() => {
        setHasInfo(true);
        return () => setHasInfo(false);
    }, [setHasInfo]);
    return infoTarget ? createPortal(children, infoTarget) : null;
};

export default ShellContext;

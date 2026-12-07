import { createContext, useContext, useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Marco de la app:
 *   setImmersive(true)  esconde la barra de pestañas y la cabecera de sección (combates)
 *   infoTarget          dónde va la explicación de la pantalla (bajo la cabecera, se abre con ⓘ)
 *   setHasInfo          la pantalla tiene explicación (la cabecera enseña el botón ⓘ)
 *   setTitle            título propio de la pantalla en la cabecera (p. ej. el nombre del gimnasio)
 *   setBack             qué hace la flecha de volver de la cabecera (si no, vuelve al mapa)
 */
const ShellContext = createContext({ setImmersive: () => { }, infoTarget: null, setHasInfo: () => { }, setTitle: () => { }, setBack: () => { } });

/**
 * Mientras esté montado el componente que lo llama (y `on` sea true), la pantalla va sin barra de pestañas
 * ni cabecera (p. ej. un combate; al acabar, el resumen ya se ve dentro del marco).
 */
export const useImmersive = (on = true) => {
    const { setImmersive } = useContext(ShellContext);
    useEffect(() => {
        if (!on) return undefined;
        setImmersive(true);
        return () => setImmersive(false);
    }, [on, setImmersive]);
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

/**
 * Título de la cabecera según lo que enseña la pantalla («Liga de Auria», el nombre del gimnasio...),
 * en lugar de repetirlo con otro título debajo. Con `null` se queda el de siempre.
 */
export const useScreenTitle = (title) => {
    const { setTitle } = useContext(ShellContext);
    useEffect(() => {
        if (!title) return undefined;
        setTitle(title);
        return () => setTitle(null);
    }, [title, setTitle]);
};

/**
 * La flecha de volver de la cabecera hace `onBack` en vez de ir al mapa (p. ej. dentro de una sección
 * del panel de administración, vuelve a su portada). Con `null`, la de siempre. Pasar una función estable.
 */
export const useScreenBack = (onBack) => {
    const { setBack } = useContext(ShellContext);
    useEffect(() => {
        if (!onBack) return undefined;
        setBack(onBack);
        return () => setBack(null);
    }, [onBack, setBack]);
};

export default ShellContext;

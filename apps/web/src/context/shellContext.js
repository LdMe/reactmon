import { createContext, useContext, useEffect } from "react";

/** Marco de la app: `setImmersive(true)` esconde la barra de pestañas y la cabecera de sección (combates). */
const ShellContext = createContext({ setImmersive: () => { } });

/** Mientras esté montado el componente que lo llama, la pantalla va sin barra de pestañas (p. ej. un combate). */
export const useImmersive = () => {
    const { setImmersive } = useContext(ShellContext);
    useEffect(() => {
        setImmersive(true);
        return () => setImmersive(false);
    }, [setImmersive]);
};

export default ShellContext;

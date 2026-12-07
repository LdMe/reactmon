import { ArrowLeft } from "lucide-react";

/**
 * Cabecera de los paneles del combate (movimientos, objetos, capturar, equipo): qué se está eligiendo y,
 * si se puede cerrar, «Volver» arriba a la derecha. Igual en todos para que no haya que buscarlo.
 */
const BattlePanelHead = ({ title = null, hint = null, onBack = null }) => (
    <header className="battle-panel__head">
        <p>{title && <strong>{title} </strong>}{hint && <span className="muted">{hint}</span>}</p>
        {onBack && <button type="button" className="battle-panel__back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Volver</button>}
    </header>
);

export default BattlePanelHead;

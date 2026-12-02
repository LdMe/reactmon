import { useEffect, useState } from "react";
import { getMoveInfo } from "../../utils/api/game";
import { damageClassLabel } from "../../utils/utils";
import Type from "../types/Type";
import Modal from "../modal/Modal";
import "./MoveInfo.css";

const cache = new Map();

/** Ficha de un movimiento desde el servidor (se guarda en memoria). */
export const useMoveInfo = (name) => {
    const [info, setInfo] = useState(() => cache.get(name) || null);
    useEffect(() => {
        if (!name) return undefined;
        if (cache.has(name)) {
            setInfo(cache.get(name));
            return undefined;
        }
        let cancelled = false;
        setInfo(null);
        getMoveInfo(name).then((data) => {
            if (cancelled) return;
            // Si falla se avisa (antes se quedaba en "Cargando..." para siempre); no se guarda en caché
            if (!data || data.error) {
                setInfo({ failed: true });
                return;
            }
            cache.set(name, data);
            setInfo(data);
        });
        return () => { cancelled = true; };
    }, [name]);
    return info;
};

/**
 * Tarjeta con todo lo de un movimiento: tipo, clase, potencia, precisión, PP, descripción
 * y lo que hace en el juego. `compact`: sin la descripción (para comparar varios).
 */
export const MoveCard = ({ name, label, compact = false, ppLeft = null }) => {
    const info = useMoveInfo(name);
    if (info?.failed) {
        return (
            <article className="move-card">
                <h3>{label || name}</h3>
                <p className="muted small">No se ha podido cargar la ficha del movimiento.</p>
            </article>
        );
    }
    if (!info) {
        return (
            <article className="move-card loading" aria-busy="true">
                <h3>{label || name}</h3>
                <p className="muted small">Cargando...</p>
            </article>
        );
    }
    const status = info.damageClass === "status";
    return (
        <article className={"move-card" + (compact ? " compact" : "")} data-type={info.type}>
            <header className="move-card__head">
                <h3>{info.label}</h3>
                <Type type={info.type} />
                <span className={"chip class-" + info.damageClass}>{damageClassLabel(info.damageClass)}</span>
            </header>
            <dl className="move-card__stats">
                <div><dt>Potencia</dt><dd>{info.variablePower ? "Variable" : status || !info.power ? "—" : info.power}</dd></div>
                <div><dt>Precisión</dt><dd>{info.accuracy ? `${info.accuracy} %` : "Siempre"}</dd></div>
                <div><dt>PP</dt><dd>{ppLeft !== null ? `${ppLeft}/${info.pp}` : info.pp}</dd></div>
                {info.priority !== 0 && <div><dt>Prioridad</dt><dd>{info.priority > 0 ? `+${info.priority}` : info.priority}</dd></div>}
            </dl>
            {!compact && info.description && <p className="move-card__desc">{info.description}</p>}
            <ul className="move-card__effects">
                {info.effects.map((line) => <li key={line}>{line}</li>)}
            </ul>
            {!compact && !status &&
                <p className="muted small move-card__hint">
                    {info.damageClass === "special" ? "Usa el ataque especial contra la defensa especial del rival." : "Usa el ataque contra la defensa del rival."}
                    {" "}Si es del mismo tipo que el pokemon, hace un 50 % más.
                </p>}
        </article>
    );
};

/** La ficha en una ventana. */
export const MoveInfoModal = ({ name, label, ppLeft, onClose }) => (
    <Modal onClose={onClose}>
        <MoveCard name={name} label={label} ppLeft={ppLeft} />
    </Modal>
);

export default MoveInfoModal;

import { useEffect, useState } from "react";
import { BookOpen, ChevronRight, Coins, Gift, PackageX } from "lucide-react";
import Modal from "../modal/Modal";
import TrainerSprite from "../trainer/TrainerSprite";
import ItemIcon from "../../views/game/ItemIcon";
import "./Conversation.css";

/**
 * Una conversación: frases una detrás de otra ({ speaker, sprite, text }; sin speaker, se cuenta lo que
 * pasa), con quien habla en grande y su bocadillo. Se toca el bocadillo para seguir. Al acabar se ve
 * `children` (lo que ha pasado: premios, lo siguiente...) y los botones de `actions`.
 * Encargos, secretos de las zonas, regalos del pescador...
 */
const Conversation = ({ title, lines = [], onClose, actions = null, children = null }) => {
    const [index, setIndex] = useState(0);
    useEffect(() => setIndex(0), [lines]);
    const ended = index >= lines.length;
    const line = lines[Math.min(index, lines.length - 1)];
    const next = () => setIndex((i) => Math.min(i + 1, lines.length));

    return (
        <Modal onClose={onClose} className="conversation"
            title={<h2 className="conversation__title">{title}</h2>}
            footer={ended
                ? actions || <button className="btn-primary" onClick={onClose}>Seguir</button>
                : <>
                    <button className="btn-ghost" onClick={() => setIndex(lines.length)}>Saltar</button>
                    <button className="btn-primary" onClick={next}>Continuar <ChevronRight size={18} aria-hidden="true" /></button>
                </>}>
            {line && !ended && (
                <div className={"conversation__scene" + (line.speaker ? "" : " narration")}>
                    {line.speaker
                        ? <TrainerSprite key={line.sprite} sprite={line.sprite} size={96} className="conversation__sprite" alt={line.speaker} />
                        : <span className="conversation__narration-icon" aria-hidden="true"><BookOpen size={36} /></span>}
                    <button type="button" key={index} className="conversation__bubble" onClick={next} aria-live="polite">
                        {line.speaker && <strong>{line.speaker}</strong>}
                        <span>{line.text}</span>
                        <small>{index + 1}/{lines.length} · Toca para continuar</small>
                    </button>
                </div>
            )}
            {ended && <div className="conversation__end">{children}</div>}
        </Modal>
    );
};

/** Lo que te han dado (dinero y objetos), bien a la vista. Sin nada: lo dice. */
export const Received = ({ rewards, empty = "Esta vez no recibes nada." }) => {
    const items = rewards?.items || [];
    if (!rewards?.money && items.length === 0) return <p className="conversation__nothing muted">{empty}</p>;
    return (
        <div className="conversation__received">
            <p className="conversation__received-title"><Gift size={18} aria-hidden="true" /> Has recibido</p>
            <ul>
                {rewards.money > 0 && (
                    <li><span className="conversation__received-icon"><Coins size={22} aria-hidden="true" /></span> {rewards.money.toLocaleString("es-ES")} monedas</li>
                )}
                {items.map((it) => (
                    <li key={it.item}>
                        <span className="conversation__received-icon"><ItemIcon item={{ key: it.item, icon: it.item }} size={22} /></span>
                        {it.quantity > 1 ? `${it.quantity} × ` : ""}{it.name}
                        {it.lost > 0 && <small className="conversation__lost"><PackageX size={14} aria-hidden="true" /> {it.lost === it.quantity ? "No te cabía en la mochila" : `${it.lost} no te ${it.lost === 1 ? "cabía" : "cabían"} en la mochila`}</small>}
                    </li>
                ))}
            </ul>
        </div>
    );
};

export default Conversation;

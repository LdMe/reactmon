import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Scissors, X } from "lucide-react";
import PackArt from "./PackArt";
import PackCard from "./PackCard";
import "./Packs.css";

const TEAR_DONE = 0.8; // parte del ancho que hay que recorrer para rasgarlo

/**
 * Abrir un sobre: se rasga la tira de arriba arrastrando el dedo o el ratón de lado a lado (o con el
 * botón "Rasgar"), salen las cartas boca abajo y se destapan una a una tocándolas.
 * `open()` pide al servidor el contenido: { contents, packs } o { error }. Al cerrar, `onClose(packs)`.
 * `onAgain` (opcional): abrir otro igual.
 */
const PackOpener = ({ pack, open, onClose, onAgain, remaining = 0 }) => {
    const [stage, setStage] = useState("sealed"); // sealed | opening | torn | cards
    const [progress, setProgress] = useState(0);
    const [contents, setContents] = useState([]);
    const [revealed, setRevealed] = useState([]);
    const [error, setError] = useState(null);
    const result = useRef(null);
    const drag = useRef(null);
    const artRef = useRef(null);

    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && stage !== "opening" && onClose(result.current?.packs);
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [stage, onClose]);

    const tear = async () => {
        if (stage !== "sealed") return;
        setProgress(1);
        setStage("opening");
        const res = await open();
        if (!res || res.error) {
            setError(res?.error || "No se ha podido abrir el sobre");
            setStage("sealed");
            setProgress(0);
            return;
        }
        result.current = res;
        setContents(res.contents);
        setStage("torn");
        setTimeout(() => setStage("cards"), 750);
    };

    // Arrastre por la tira de arriba: cuenta lo recorrido en horizontal (en cualquier sentido)
    const onPointerDown = (e) => {
        if (stage !== "sealed") return;
        const rect = artRef.current.getBoundingClientRect();
        drag.current = { lastX: e.clientX, travelled: 0, width: rect.width };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura también vale */ }
    };
    const onPointerMove = (e) => {
        if (!drag.current || stage !== "sealed") return;
        drag.current.travelled += Math.abs(e.clientX - drag.current.lastX);
        drag.current.lastX = e.clientX;
        const p = Math.min(1, drag.current.travelled / drag.current.width);
        setProgress(p);
        if (p >= TEAR_DONE) {
            drag.current = null;
            tear();
        }
    };
    const onPointerUp = () => {
        drag.current = null;
        // Si se suelta a medias, la tira vuelve un poco (como el papel)
        if (stage === "sealed") setProgress((p) => (p < TEAR_DONE ? Math.max(0, p - 0.1) : p));
    };

    const reveal = (i) => setRevealed((r) => (r.includes(i) ? r : [...r, i]));
    const revealAll = () => contents.forEach((_, i) => setTimeout(() => reveal(i), i * 220));
    const allRevealed = contents.length > 0 && revealed.length === contents.length;

    return createPortal(
        <div className="pack-opener" role="dialog" aria-modal="true" aria-label={`Abrir ${pack.name}`}>
            <button type="button" className="pack-opener__close btn-ghost" onClick={() => onClose(result.current?.packs)}
                disabled={stage === "opening"} aria-label="Cerrar"><X size={22} aria-hidden="true" /></button>

            {stage !== "cards" ? (
                <div className="pack-opener__stage">
                    <div ref={artRef} className={"pack-opener__pack" + (stage === "torn" ? " torn" : "") + (stage === "opening" ? " opening" : "")}
                        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
                        <PackArt pack={pack} size="lg">
                            {/* Tira que se arranca: el corte avanza con el arrastre */}
                            <span className="pack-tear" aria-hidden="true">
                                <span className="pack-tear__cut" style={{ width: `${progress * 100}%` }} />
                            </span>
                            <span className="pack-flap" aria-hidden="true" style={{ "--pack": pack.color }} />
                        </PackArt>
                    </div>
                    {stage === "sealed" && (
                        <>
                            <p className="pack-opener__hint">Arrastra el dedo por la línea de arriba para rasgarlo</p>
                            <button type="button" className="btn-accent" onClick={tear}><Scissors size={16} aria-hidden="true" /> Rasgar</button>
                        </>
                    )}
                    {stage === "opening" && <p className="pack-opener__hint">Abriendo...</p>}
                    {error && <p className="toast error" role="alert">{error}</p>}
                </div>
            ) : (
                <div className="pack-opener__cards">
                    <h2>{pack.name}</h2>
                    <div className="pack-cards">
                        {contents.map((prize, i) => (
                            <PackCard key={i} index={i} prize={prize} revealed={revealed.includes(i)} onReveal={() => reveal(i)} />
                        ))}
                    </div>
                    <div className="pack-opener__actions">
                        {!allRevealed
                            ? <button type="button" className="btn-accent" onClick={revealAll}>Destapar todas</button>
                            : <>
                                <button type="button" className="btn-primary" onClick={() => onClose(result.current?.packs)}>Hecho</button>
                                {onAgain && remaining > 0 &&
                                    <button type="button" onClick={() => onAgain(result.current?.packs)}>Abrir otro ({remaining})</button>}
                            </>}
                    </div>
                </div>
            )}
        </div>,
        document.body,
    );
};

export default PackOpener;

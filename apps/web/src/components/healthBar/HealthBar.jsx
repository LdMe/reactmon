import { useEffect, useState } from 'react';
import './HealthBar.css';

const GREEN = "#22c55e";
const YELLOW = "#f59e0b";
const RED = "#ef4444";
const colorOf = (pct) => (pct > 50 ? GREEN : pct > 20 ? YELLOW : RED);

/**
 * Barra de vida animada: al cambiar los PS (o los PS máximos, al subir de nivel o evolucionar) va del
 * ancho anterior al nuevo, más deprisa cuanto menos cambia.
 */
const HealthBar = ({ maxHp, hp }) => {
    const pct = maxHp ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
    const [widths, setWidths] = useState({ from: pct, to: pct });
    const [isAnimated, setIsAnimated] = useState(true);
    useEffect(() => {
        setWidths((w) => (w.to === pct ? w : { from: w.to, to: pct }));
        setIsAnimated(false);
        const timeout = setTimeout(() => setIsAnimated(true), 100);
        return () => clearTimeout(timeout);
    }, [pct]);

    const { from, to } = widths;
    const duration = Math.min(Math.abs((from - to) / 10), 0.5);
    const style = {
        width: from + "%", "--to-width": to + "%", "--from-width": from + "%",
        "--from-color": colorOf(from), "--to-color": colorOf(to), "--duration": duration + "s",
    };
    const tone = from > 50 ? "ok" : from > 20 ? "warn" : "low";
    return (
        <div className="health-bar">
            <div className={"health-bar-fill " + tone + (isAnimated ? " animated" : "")} style={style} />
        </div>
    );
};

export default HealthBar;

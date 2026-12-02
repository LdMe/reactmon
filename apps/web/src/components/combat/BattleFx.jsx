import "./BattleFx.css";

/** Color, forma y movimiento de las partículas de cada tipo. */
const TYPE_FX = {
    normal: { c1: "#ffffff", c2: "#cbd5e1", shape: "star", motion: "burst" },
    typeless: { c1: "#ffffff", c2: "#cbd5e1", shape: "star", motion: "burst" },
    fighting: { c1: "#ef4444", c2: "#fecaca", shape: "star", motion: "burst" },
    fire: { c1: "#ff6a00", c2: "#ffd23f", shape: "blob", motion: "rise" },
    water: { c1: "#2f7ef6", c2: "#bfdbfe", shape: "drop", motion: "burst" },
    grass: { c1: "#16a34a", c2: "#86efac", shape: "leaf", motion: "spin" },
    electric: { c1: "#facc15", c2: "#fffbe6", shape: "bolt", motion: "flash" },
    ice: { c1: "#38bdf8", c2: "#e0f2fe", shape: "shard", motion: "burst" },
    psychic: { c1: "#ec4899", c2: "#fbcfe8", shape: "ring", motion: "rings" },
    ghost: { c1: "#6d28d9", c2: "#c4b5fd", shape: "ring", motion: "shrink" },
    dark: { c1: "#111827", c2: "#6b7280", shape: "ring", motion: "shrink" },
    poison: { c1: "#9333ea", c2: "#e9d5ff", shape: "blob", motion: "rise" },
    ground: { c1: "#a16207", c2: "#fde68a", shape: "blob", motion: "dust" },
    rock: { c1: "#78716c", c2: "#e7e5e4", shape: "shard", motion: "fall" },
    flying: { c1: "#e0f2fe", c2: "#ffffff", shape: "slash", motion: "slash" },
    bug: { c1: "#65a30d", c2: "#d9f99d", shape: "blob", motion: "burst" },
    dragon: { c1: "#4f46e5", c2: "#c7d2fe", shape: "blob", motion: "spin" },
    steel: { c1: "#94a3b8", c2: "#f8fafc", shape: "shard", motion: "burst" },
    fairy: { c1: "#f472b6", c2: "#fdf2f8", shape: "sparkle", motion: "burst" },
};

const STATUS_FX = {
    burn: { c1: "#ef4444", c2: "#fdba74", shape: "blob", motion: "rise" },
    poison: { c1: "#9333ea", c2: "#e9d5ff", shape: "blob", motion: "rise" },
    paralysis: { c1: "#facc15", c2: "#fffbe6", shape: "bolt", motion: "flash" },
    sleep: { c1: "#93c5fd", c2: "#e0e7ff", shape: "z", motion: "rise" },
    freeze: { c1: "#38bdf8", c2: "#e0f2fe", shape: "shard", motion: "burst" },
    confusion: { c1: "#facc15", c2: "#fef9c3", shape: "sparkle", motion: "orbit" },
    trap: { c1: "#a16207", c2: "#fde68a", shape: "ring", motion: "shrink" },
    "leech-seed": { c1: "#16a34a", c2: "#bbf7d0", shape: "leaf", motion: "fall" },
    yawn: { c1: "#93c5fd", c2: "#e0e7ff", shape: "z", motion: "rise" },
};

const PARTICLES = 10;

/** Partículas con su ángulo y distancia (para las animaciones en CSS). */
const Particles = ({ spec, count = PARTICLES, strong }) => (
    <span className={`fx-particles motion-${spec.motion}${strong ? " strong" : ""}`}
        style={{ "--c1": spec.c1, "--c2": spec.c2 }}>
        {Array.from({ length: count }, (_, i) => (
            <i key={i} className={`fx-p shape-${spec.shape}`}
                style={{ "--i": i, "--a": `${(360 / count) * i + (i % 2) * 17}deg`, "--d": `${55 + (i * 17) % 45}px`, "--x": `${((i * 37) % 80) - 40}px`, "--delay": `${(i % 5) * 45}ms` }} />
        ))}
    </span>
);

/**
 * Animación de un evento de combate sobre un pokemon (`fx` lo calcula battleEvents.js).
 * Se vuelve a montar con cada evento (key), así que cada animación empieza de cero.
 */
const BattleFx = ({ fx }) => {
    if (!fx) return null;
    switch (fx.kind) {
        case "hit": {
            const spec = TYPE_FX[fx.type] || TYPE_FX.normal;
            return (
                <span className={"battle-fx hit" + (fx.critical ? " critical" : "")} aria-hidden="true">
                    <Particles spec={spec} strong={fx.strong} count={fx.strong ? 14 : PARTICLES} />
                    <span className="fx-impact" style={{ "--c1": spec.c1 }} />
                    {fx.hits > 1 && <span className="fx-hits">×{fx.hits}</span>}
                </span>
            );
        }
        case "cast":
        case "charge": {
            const spec = TYPE_FX[fx.type] || TYPE_FX.normal;
            return <span className={"battle-fx " + fx.kind} aria-hidden="true" style={{ "--c1": spec.c1, "--c2": spec.c2 }}><span className="fx-glow" /></span>;
        }
        case "status": {
            const spec = STATUS_FX[fx.status];
            return spec ? <span className="battle-fx status" aria-hidden="true"><Particles spec={spec} count={8} /></span> : null;
        }
        case "heal":
            return <span className="battle-fx heal" aria-hidden="true"><Particles spec={{ c1: "#22c55e", c2: "#bbf7d0", shape: "plus", motion: "rise" }} count={8} /></span>;
        case "drain":
            return <span className="battle-fx drain" aria-hidden="true"><Particles spec={{ c1: "#16a34a", c2: "#bbf7d0", shape: "blob", motion: "shrink" }} count={8} /></span>;
        case "stat-up":
        case "stat-down":
            return (
                <span className={"battle-fx " + fx.kind} aria-hidden="true">
                    {Array.from({ length: 6 }, (_, i) => <i key={i} className="fx-arrow" style={{ "--i": i }} />)}
                </span>
            );
        case "protect":
            return <span className="battle-fx protect" aria-hidden="true"><span className="fx-shield" /></span>;
        case "miss":
            return <span className="battle-fx miss" aria-hidden="true"><span className="fx-miss">¡Falla!</span></span>;
        default:
            return null;
    }
};

export default BattleFx;

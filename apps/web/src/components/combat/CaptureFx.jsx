import { CAPTURE_TIMING } from "../../utils/battleEvents";

/**
 * Animación de captura sobre el pokemon rival.
 * throw: la ball vuela, absorbe al pokemon, cae y se balancea `shakes` veces.
 * caught: se queda quieta y salen estrellas. escape: se abre y el pokemon reaparece.
 */
const CaptureFx = ({ phase, ball = "poke-ball", shakes = 0 }) => (
    <div
        className={`capture-fx ${phase}`}
        style={{
            "--throw-ms": `${CAPTURE_TIMING.throw}ms`,
            "--drop-ms": `${CAPTURE_TIMING.drop}ms`,
            "--shake-ms": `${CAPTURE_TIMING.shake}ms`,
            "--shakes": shakes,
        }}
        aria-hidden="true"
    >
        <span className="capture-flash" />
        <img className={`capture-ball ${ball}`} src="/pokeball.svg" alt="" />
        {phase === "caught" &&
            <span className="capture-stars">
                <i /><i /><i /><i /><i />
            </span>
        }
    </div>
);

export default CaptureFx;

import "./Feedback.css";

/** Cargando: la pokeball girando, igual en todo el juego. inline: más pequeña (dentro de un panel). */
const Loading = ({ label = "Cargando", inline = false, showLabel = false }) => (
    <div className={"loading-block" + (inline ? " inline" : "")} role="status">
        <img className="pokeball-loading rotate" src="/pokeball.svg" alt={showLabel ? "" : label} />
        {showLabel && <span>{label}</span>}
    </div>
);

export default Loading;

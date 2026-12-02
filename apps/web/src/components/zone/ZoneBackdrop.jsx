import { zoneArt } from "../../utils/zoneArt";
import "./ZoneBackdrop.css";

/**
 * Fondo de una zona que ocupa a su contenedor (position: relative): la imagen de día, la de noche
 * o, de noche sin imagen propia, la de día oscurecida con un cielo estrellado encima.
 */
const ZoneBackdrop = ({ zone, night = false, className = "" }) => {
    const { src, filter } = zoneArt(zone, night);
    return (
        <span className={"zone-backdrop " + className} aria-hidden="true">
            {src && <span className={"zone-backdrop__image" + (filter ? " night-filter" : "")} style={{ backgroundImage: `url("${src}")` }} />}
            {night && <span className={"night-sky" + (filter ? " strong" : "")} />}
        </span>
    );
};

export default ZoneBackdrop;

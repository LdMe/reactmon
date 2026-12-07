import { Sun, Moon, MapPin } from "lucide-react";

const TIME = { day: { icon: Sun, label: "de día" }, night: { icon: Moon, label: "de noche" } };

/** Dónde y cuándo vieron el pokemon de un rumor: «Bosque Susurrante · de noche». */
const RumorPlace = ({ rumor }) => {
    const time = TIME[rumor.time];
    const Icon = time?.icon;
    return (
        <span className="rumor__place">
            <MapPin size={13} aria-hidden="true" /> {rumor.zone}
            {time && <> · <Icon size={13} aria-hidden="true" /> {time.label}</>}
        </span>
    );
};

export default RumorPlace;

import { Coins, MapPin, Award, Moon } from "lucide-react";
import { useNight } from "../../utils/zoneArt";
import { formatCompact } from "../../utils/utils";
import TrainerSprite from "../trainer/TrainerSprite";
import "./AppHeader.scss";

/** Barra superior: logo (vuelve al mapa) y, con sesión, zona, dinero, medallas y tu aspecto (abre el Armario). */
const AppHeader = ({ user, isLogged, onHome, onWardrobe }) => {
    const night = useNight();
    return (
    <header className="app-header">
        <div className="app-header__inner">
            <button className="app-header__logo btn-ghost" onClick={onHome} aria-label="Ir al mapa">
                <img src="/reactmon.png" alt="Reactmon" />
            </button>
            {isLogged && user &&
                <div className="app-header__stats">
                    {user.zone &&
                        <span className="app-header__chip" title="Zona actual">
                            <MapPin size={16} aria-hidden="true" /> <span className="app-header__zone">{user.zone}</span>
                        </span>
                    }
                    {night &&
                        <span className="app-header__chip night" title="Es de noche (de 21:00 a 7:00): salen más pokemon fantasma y siniestro, y menos bicho">
                            <Moon size={16} aria-hidden="true" /><span className="sr-only">Es de noche</span>
                        </span>
                    }
                    <span className="app-header__chip" title={`Dinero: ${(user.money ?? 0).toLocaleString("es-ES")}`}>
                        <Coins size={16} aria-hidden="true" /> {formatCompact(user.money)}
                    </span>
                    <span className="app-header__chip" title="Medallas">
                        <Award size={16} aria-hidden="true" /> {user.badges?.length ?? 0}
                    </span>
                    <button type="button" className="btn-ghost app-header__avatar" onClick={onWardrobe}
                        title={user.appearance ? "Tu aspecto (Armario)" : "Elige tu aspecto"} aria-label="Armario">
                        <TrainerSprite sprite={user.appearance} size={36} />
                    </button>
                </div>
            }
        </div>
    </header>
    );
};

export default AppHeader;

import { Coins, MapPin, Award } from "lucide-react";
import "./AppHeader.scss";

/** Barra superior: logo (vuelve al mapa) y, con sesión, zona, dinero y medallas. */
const AppHeader = ({ user, isLogged, onHome }) => (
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
                    <span className="app-header__chip" title="Dinero">
                        <Coins size={16} aria-hidden="true" /> {user.money ?? 0}
                    </span>
                    <span className="app-header__chip" title="Medallas">
                        <Award size={16} aria-hidden="true" /> {user.badges?.length ?? 0}
                    </span>
                </div>
            }
        </div>
    </header>
);

export default AppHeader;

import { useState, useEffect, useContext } from 'react';
import { getZones, setZone } from '../../utils/fetchPokemons';
import loggedInContext from '../../context/loggedInContext';
import ZoneCard from './ZoneCard';
import './Zone.scss';
const Zones = ({ onFinish }) => {
    const [zones, setZones] = useState([]);
    const [notice, setNotice] = useState(null);
    const {refreshUserData} = useContext(loggedInContext);
    useEffect(() => {
        getZones().then(data => {
            if (Array.isArray(data)) setZones(data);
            else setNotice(data.error);
        })
    }, [])
    const handleSelect = async(zone) => {
        if (zone.lockedReason) {
            setNotice(zone.lockedReason);
            return;
        }
        const data = await setZone(zone);
        if (data.error) {
            setNotice(data.error);
            return;
        }
        refreshUserData();
        onFinish("map");
    }
    
    return (
        <section className="page zones">
            <header className="panel zones__head">
                <h1>Zonas</h1>
                <p className="muted">Cada zona tiene sus propios pokemon salvajes y su gimnasio. Algunas piden un nivel máximo o medallas para entrar.</p>
            </header>
            {notice && <p className="toast error" role="alert">{notice}</p>}
            <section className="zone-list">
                {zones.map((zone) => (
                    <ZoneCard key={zone.name} zone={zone} onClick={handleSelect} />
                ))}
            </section>
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    )
}

export default Zones
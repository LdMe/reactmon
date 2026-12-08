import { useState, useEffect, useContext } from 'react';
import { getZones, setZone } from '../../utils/fetchPokemons';
import loggedInContext from '../../context/loggedInContext';
import ZoneCard from './ZoneCard';
import { getRegions } from '../../utils/api/regions';
import { Ship, TrainFront } from 'lucide-react';
import './Zone.scss';
import { Toast } from "../feedback/Feedback";
import { ScreenInfo, useScreenTitle } from "../../context/shellContext";
const Zones = ({ onFinish }) => {
    const [zones, setZones] = useState([]);
    const [notice, setNotice] = useState(null);
    const [regions, setRegions] = useState(null);
    const {refreshUserData} = useContext(loggedInContext);
    const loadZones = () => getZones().then(data => {
        if (Array.isArray(data)) setZones(data);
        else setNotice(data.error);
    });
    useEffect(() => {
        loadZones();
        getRegions().then((data) => !data?.error && setRegions(data));
    }, [])
    const current = regions?.regions.find((r) => r.key === regions.current);
    useScreenTitle(current ? `Zonas de ${current.name}` : null);
    // Estaciones y puertos de la región: desde ahí se viaja a las demás (ver ZoneHappenings)
    const stations = regions?.stations || [];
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
            <ScreenInfo><p>Cada zona tiene sus propios pokemon salvajes y su gimnasio. Algunas piden un nivel máximo o medallas de la región para entrar.</p></ScreenInfo>
            <Toast message={notice ? { type: "error", text: notice } : null} onClose={() => setNotice(null)} />
            <section className="zone-list">
                {zones.map((zone) => (
                    <ZoneCard key={zone.name} zone={zone} onClick={handleSelect} />
                ))}
            </section>
            {stations.length > 0 &&
                <section className="panel regions-travel">
                    <h2>Viajar a otras regiones</h2>
                    <p className="muted small">Se viaja desde la estación o el puerto, y solo a regiones en las que ya has estado. La primera vez que vas a una región, alguien te lleva: tras ganar una Liga, te propondrán viajes.</p>
                    <ul className="regions-travel__stations">
                        {stations.map((s) => (
                            <li key={`${s.zone}-${s.to}`}>
                                {s.mode === "ferry" ? <Ship size={18} aria-hidden="true" /> : <TrainFront size={18} aria-hidden="true" />}
                                <span><strong>{s.zone}</strong> · {s.place}: {s.mode === "ferry" ? "ferry" : "tren"} a {s.toName}</span>
                            </li>
                        ))}
                    </ul>
                </section>}
        </section>
    )
}

export default Zones
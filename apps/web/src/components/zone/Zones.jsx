import { useState, useEffect, useContext } from 'react';
import { getZones, setZone } from '../../utils/fetchPokemons';
import loggedInContext from '../../context/loggedInContext';
import ZoneCard from './ZoneCard';
import { getRegions, travelToRegion } from '../../utils/api/regions';
import './Zone.scss';
import { Toast } from "../feedback/Feedback";
import { useConfirm } from "../feedback/useFeedback";
import { ScreenInfo, useScreenTitle } from "../../context/shellContext";
const Zones = ({ onFinish }) => {
    const confirm = useConfirm();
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
    // Otras regiones a las que se puede viajar (tras ganar una Liga)
    const others = (regions?.regions || []).filter((r) => r.key !== regions?.current && r.ready);
    const travel = async (region) => {
        if (!region.available) return setNotice(`Para viajar a ${region.name}, primero gana la Liga de ${current?.name || "tu región"}.`);
        if (!(await confirm({ title: `¿Viajar a ${region.name}?`, message: "Llegarás a su primera zona.", confirmLabel: "Viajar" }))) return;
        const data = await travelToRegion(region.key);
        if (data?.error) return setNotice(data.error);
        setRegions((r) => ({ ...r, ...data, regions: r.regions.map((x) => ({ ...x, ...(data.regions.find((y) => y.key === x.key) || {}) })) }));
        setNotice(null);
        await loadZones();
        refreshUserData();
    };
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
            {others.length > 0 &&
                <section className="panel regions-travel">
                    <h2>Otras regiones</h2>
                    <p className="muted small">{others.some((r) => r.available) ? "Ya puedes viajar a otras regiones, cada una con sus pokemon, gimnasios y Liga." : `Cuando ganes la Liga de ${current?.name || "tu región"}, podrás viajar a otras regiones.`}</p>
                    <div className="regions-travel__list">
                        {others.map((r) => (
                            <button key={r.key} type="button" className={"region-card" + (r.available ? "" : " locked")} onClick={() => travel(r)}>
                                <strong>{r.name}{r.champion && " ★"}</strong>
                                <small className="muted">{r.description}</small>
                            </button>
                        ))}
                    </div>
                </section>}
        </section>
    )
}

export default Zones
import { useState, useEffect, useContext } from 'react';
import { getZones, setZone } from '../../utils/fetchPokemons';
import pokemonContext from '../../context/pokemonContext';
import loggedInContext from '../../context/loggedInContext';
import ZoneCard from './ZoneCard';
import './Zone.scss';
const Zones = ({ onFinish }) => {
    const [zones, setZones] = useState([]);
    const {getMaxLevel} = useContext(pokemonContext);
    const {refreshUserData} = useContext(loggedInContext);
    useEffect(() => {
        getZones().then(data => {

            setZones(data);
        })
    }, [])
    const handleSelect = async(zone) => {
        if(zone.gym && getMaxLevel() < zone.gym.maxLevel){  
            alert(`Nivel maximo de ${zone.gym.name} es ${zone.gym.maxLevel}, el tuyo es ${getMaxLevel()}`);
            return;
        }
        const data = await setZone(zone);
        if (data.error) {
            alert(data.error);
            return;
        }
        refreshUserData();
        onFinish("map");
    }
    
    return (
        <section className="page zones">
            <header className="panel zones__head">
                <h1>Zonas</h1>
                <p className="muted">Cada zona tiene sus propios pokemon salvajes y su gimnasio. Para entrar en una zona necesitas haber llegado a su nivel.</p>
            </header>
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
import Gyms from "../components/gym/Gyms";
import "../components/gym/Gym.css";
import GymCombat from "../components/gym/GymCombat";
import { useEffect, useState } from "react";
import { getCurrentBattle } from "../utils/api/battle";
const GymsView = ({onFinish}) => {
    const [selectedGym, setSelectedGym] = useState(null);

    // Si hay un combate de gimnasio a medias, se retoma directamente
    useEffect(() => {
        getCurrentBattle().then((data) => {
            if (data?.battle?.kind === "gym") {
                setSelectedGym(data.battle.gym);
            }
        });
    }, []);

    const onSelect = (gym) => {
        if (confirm("¿Quieres entrar al gimnasio?")) {
            setSelectedGym(gym);
        }
    }
    if (selectedGym) {
        return <GymCombat gym={selectedGym} onFinish={onFinish} />
    }
    return (
        <section className="page gyms-page">
            <Gyms onSelect={onSelect} />
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    )
}

export default GymsView
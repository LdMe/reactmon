import TrainerCombat from "../../views/TrainerCombat";
import {  useEffect, useState,useContext } from "react";
import { completeGym } from "../../utils/fetchPokemons";
import pokemonContext from "../../context/pokemonContext";
const GymCombat = ({gym,onFinish}) => {
    const [trainerIndex, setTrainerIndex] = useState(0);
    const { setMaxLevel } = useContext(pokemonContext);

    useEffect(() => {
        if (trainerIndex === gym.trainers.length) {
            onFinish("map");
            return;
        }
    }, [trainerIndex]);
    const handleChangeTurn = async () => {

        if(trainerIndex === gym.trainers.length - 1) {
            alert(`Has superado el gimnasio ${gym.name}!`);
            const data = await completeGym(gym._id);
            if (data.maxLevel) {
                setMaxLevel(data.maxLevel);
            }
            onFinish("map");
            return;
        }
        setTrainerIndex(trainerIndex + 1);
    }
    return (
        <TrainerCombat
            pokemons={gym.trainers[trainerIndex].pokemons}
            onFinish={handleChangeTurn}
        />)

}

export default GymCombat
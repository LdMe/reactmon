import Gyms from "../components/gym/Gyms";
import "../components/gym/Gym.css";
import GymCombat from "../components/gym/GymCombat";
import BattleView from "./combat/BattleView";
import { useEffect, useState } from "react";
import { getCurrentBattle } from "../utils/api/battle";
import { useConfirm } from "../components/feedback/useFeedback";
const GymsView = ({onFinish}) => {
    const confirm = useConfirm();
    const [selectedGym, setSelectedGym] = useState(null);
    // Reto a quien defiende el gimnasio: { gymId, stake }
    const [challenge, setChallenge] = useState(null);

    // Si hay un combate de gimnasio (o un reto) a medias, se retoma directamente
    useEffect(() => {
        getCurrentBattle().then((data) => {
            if (data?.battle?.kind === "gym") {
                setSelectedGym(data.battle.gym);
            } else if (data?.battle?.kind === "domain" && !data.battle.domain?.league) {
                setChallenge({ gymId: data.battle.domain.gymId, stake: null });
            }
        });
    }, []);

    const onSelect = async (gym) => {
        if (await confirm({ title: "¿Entrar al gimnasio?", message: `Vas a retar al ${gym?.name || "gimnasio"}.`, confirmLabel: "Entrar" })) {
            setSelectedGym(gym);
        }
    }
    if (challenge) {
        // Al acabar sin perder se vuelve al gimnasio (para dejar a tus defensores si lo has ganado)
        return <BattleView kind="domain" gymId={challenge.gymId} stake={challenge.stake}
            onFinish={(next) => (next === "map" ? setChallenge(null) : onFinish(next))} />;
    }
    if (selectedGym) {
        return <GymCombat gym={selectedGym} onFinish={onFinish} />
    }
    return (
        <section className="page gyms-page">
            <Gyms onSelect={onSelect} onChallenge={(gymId, stake) => setChallenge({ gymId, stake })} />
        </section>
    )
}

export default GymsView

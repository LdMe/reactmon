import BattleView from "../../views/combat/BattleView";

/** Todos los entrenadores del gimnasio, uno detrás de otro, en un único combate del servidor. */
const GymCombat = ({ gym, onFinish }) => <BattleView kind="gym" gymId={gym._id} onFinish={onFinish} />;

export default GymCombat;

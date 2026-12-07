import BattleView from "./combat/BattleView";

/** Final del diario del explorador: el combate (o la leyenda) que toca en la Isla Meridiana. Al acabar, vuelve al Diario. */
const FinaleCombat = ({ onFinish }) => <BattleView kind="finale" onFinish={(next) => onFinish(next === "map" ? "journal" : next)} />;

export default FinaleCombat;

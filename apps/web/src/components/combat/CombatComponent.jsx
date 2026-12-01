
import Pokemon from '../pokemon/PokemonComponent';
import './Combat.css';
/** markMaxLevel: marcar en rojo los niveles en el máximo del jugador (no tiene sentido en PvP, que es a nivel 50). */
const Combat = ({ playerPokemon, enemyPokemon, onAttack, onRun, canExit = true, isPlayerTurn = true, buttons = [], markMaxLevel = true }) => {
    /* const style = {
        backgroundImage: "url(/forest.jpg)"
    } */
    const handleAttack = () => {
        if (!isPlayerTurn) {
            return;
        }
        onAttack();
    }
    return (
        <section className="combat" >
            <Pokemon data={enemyPokemon} isEnemy={true} isCombat={true} showPokeball={true} markMaxLevel={markMaxLevel}/>
            <Pokemon data={playerPokemon} isFront={false} isCombat={true} markMaxLevel={markMaxLevel}/>
            <section className="button-footer">
                <section className={"action-buttons" + (!canExit && buttons.length === 0 ? " center" : "")}>
                    {canExit && <img onClick={() => isPlayerTurn && onRun?.()} className={"pokeball-button " + (isPlayerTurn ? "yellow" : "disabled")} src="/running.png" alt="run" />}
                    <img onClick={handleAttack} className={"pokeball-button " + (isPlayerTurn ? "" : "disabled")} src="/swords.svg" alt="attack" />
                    <>
                        {buttons.map((button) => {
                            return <img className={"pokeball-button"+(isPlayerTurn ? "" : " disabled")} key={button.name} onClick={() => isPlayerTurn && button.onClick(playerPokemon, enemyPokemon)} src={button.image} alt={button.name} />
                        })}
                    </>
                </section>
                {/* {isPlayerTurn ?
                    <section className={"action-buttons" + (!canExit && buttons.length === 0 ? " center" : "")}>
                        {canExit && <img onClick={() => onFinish("map")} className="pokeball-button yellow" src="/running.png" alt="run" />}
                        <img onClick={handleAttack} className="pokeball-button" src="/swords.svg" alt="attack" />
                        <>
                            {buttons.map((button) => {
                                return <img className="pokeball-button" key={button.name} onClick={() => button.onClick(playerPokemon, enemyPokemon)} src={button.image} alt={button.name} />
                            })}
                        </>
                    </section>
                    :
                    <section className={"action-buttons" + (!canExit && buttons.length === 0 ? " center" : "")}>
                        {canExit && <img className="pokeball-button disabled" src="/running.png" alt="run" />}
                        <img className="pokeball-button disabled" src="/swords.svg" alt="attack" />

                        <>
                            {buttons.map((button) => {
                                return <img className="pokeball-button disabled" key={button.name} onClick={() => button.onClick(playerPokemon, enemyPokemon)} src={button.image} alt={button.name} />
                            })}
                        </>
                    </section>
                } */}
            </section>
        </section>
    )
}

export default Combat;
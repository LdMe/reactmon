import Pokemon from "../PokemonComponent"
import "../Pokemon.scss"
const PokemonCarousel = ({pokemons,className="pokemon-container",pokemonClassName="",showHp=true,showJustLevel=false,showPokeball=false,selected=null,onSelect,children=()=>{},disabled=false,fullInfo=false,isCombat=false,onReorderMoves=null,collapsible=false,onRemoveItem=null }) =>{
    const handleIsPokemonDisabled = (pokemon) => {
        return disabled || ( pokemon.hp === 0)
    }
    return (
        <section className={className}>
        {pokemons.map((pokemon) => (
            <Pokemon
                key={pokemon._id || pokemon.id}
                data={pokemon}
                onClick={() => onSelect(pokemon)}
                isCombat={isCombat}
                defaultClassName={pokemonClassName + " " + (handleIsPokemonDisabled(pokemon) ? "disabled" : "")}
                isSelected={selected !== null && selected._id === pokemon._id}
                fullInfo={fullInfo}
                collapsible={collapsible}
                showHp={showHp}
                showJustLevel={showJustLevel}
                showPokeball={showPokeball}
                onReorderMoves={onReorderMoves ? (order) => onReorderMoves(pokemon, order) : null}
                onRemoveItem={onRemoveItem ? () => onRemoveItem(pokemon) : null}
            >
                {children(pokemon)}
            </Pokemon>
        ))}
    </section>
    )
}

export default PokemonCarousel

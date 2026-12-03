import { useContext, useEffect, useState } from "react";
import PokemonContext from "../context/pokemonContext";
import PokemonCarousel from "../components/pokemon/carousel/PokemonCarousel";

/**
 * Banquillo en un combate contra la máquina: los pokemon del equipo menos el que lucha.
 * Tocar uno lo elige; tocarlo otra vez lo saca (onCombatSwap), lo que gasta el turno.
 * (El equipo y el PC fuera de combate están en views/team/TeamView.jsx.)
 */
const MisPokemons = ({ onCombatSwap, disabled = false, hint = null }) => {
    const { misPokemons, getMaxLevel } = useContext(PokemonContext);
    const [selectedPokemon, setSelectedPokemon] = useState(null);

    useEffect(() => {
        setSelectedPokemon(null);
    }, [misPokemons]);

    const handlePokemonClick = (pokemon) => {
        if (disabled) return;
        if (selectedPokemon === null) {
            setSelectedPokemon(pokemon);
            return;
        }
        setSelectedPokemon(null);
        // Segundo toque en el mismo pokemon: sale a combatir
        if (selectedPokemon._id === pokemon._id && pokemon.hp > 0) onCombatSwap?.(pokemon);
    };

    const bench = misPokemons.filter((pokemon) => pokemon._id !== misPokemons[0]?._id);
    return (
        <div className="mis-pokemons">
            {misPokemons.length !== 1 &&
                <section className="pokemons--title">
                    <h2>Mis pokemons</h2>
                    <p>{misPokemons.length} / 6</p>
                    <p>Nivel máximo: {getMaxLevel()}</p>
                    {hint && <p className="bench-hint">{hint}</p>}
                </section>
            }
            <PokemonCarousel
                pokemons={bench}
                onSelect={handlePokemonClick}
                selected={selectedPokemon}
                disabled={disabled}
                isView={false}
                fullInfo={false}
                isCombat={true}
                className="pokemon-container combat"
            />
        </div>
    );
};

export default MisPokemons;

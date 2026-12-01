
import { useContext, useEffect, useState } from "react";

import PokemonContext from "../context/pokemonContext";
import { getPc, saveToPc, removeFromPc } from "../utils/fetchPokemons";
import PokemonCarousel from "../components/pokemon/carousel/PokemonCarousel";
import pokemonContext from "../context/pokemonContext";
import PendingMoves from "../components/pokemon/PendingMoves";
/**
 * onCombatSwap: en combates contra la máquina el cambio de pokemon es una acción del combate
 * (lo resuelve el servidor), no un cambio de orden del equipo.
 */
const MisPokemons = ({ onFinish, isView = true, onUpdate, onUpdateStart, onCombatSwap, disabled = false ,isCombat = false}) => {
    const { getMaxLevel } = useContext(pokemonContext);
    const { misPokemons, swapPokemons, removePokemon, getMisPokemons } = useContext(PokemonContext);
    const [selectedPokemon, setSelectedPokemon] = useState(null);
    const [pcPokemons, setPcPokemons] = useState([]);
    const [waitingOrDisabled, setWaitingOrDisabled] = useState(disabled);
    useEffect(() => {
        getMisPokemons();
        handleGetPc();

    }, []);
    useEffect(() => {
        setWaitingOrDisabled(disabled);
    }, [disabled]);

    useEffect(() => {
        setSelectedPokemon(null);
    }, [misPokemons, pcPokemons]);
    const handleGetPc = async () => {
        try {
            const pokemons = await getPc();

            setPcPokemons(pokemons);
        }
        catch (error) {
            console.error(error);
        }
    }
    const handlePokemonClick = async (pokemon) => {
        if (waitingOrDisabled) {
            return;
        }
        if (selectedPokemon === null) {
            setSelectedPokemon(pokemon);
            return;
        }

        setSelectedPokemon(null);
        if (onCombatSwap) {
            // Segundo clic en el mismo pokemon: sale a combatir
            if (selectedPokemon._id === pokemon._id && pokemon.hp > 0) {
                onCombatSwap(pokemon);
            }
            return;
        }
        setWaitingOrDisabled(true);
        if (!isView) {
            if (selectedPokemon._id === pokemon._id) {
                if (pokemon.hp === 0) {
                    setWaitingOrDisabled(false);
                    return;
                }
                onUpdateStart && onUpdateStart();
                await swapPokemons(pokemon._id, misPokemons[0]._id)
                onUpdate(misPokemons[0]);
            }
            else {

                await swapPokemons(selectedPokemon._id, pokemon._id);


            }
            setWaitingOrDisabled(false);
            return;
        }
        else if (selectedPokemon._id === pokemon._id) {
            const pcPokemonsIndex = pcPokemons.findIndex((pokemon) => pokemon._id === selectedPokemon._id);
            if (pcPokemonsIndex !== -1) {
                const { error, savedPokemons } = await removeFromPc(selectedPokemon);
                if (error) {
                    console.error(error);
                    setWaitingOrDisabled(false);
                    return;
                }
                setPcPokemons(savedPokemons);
                await getMisPokemons();
                setWaitingOrDisabled(false);
                return;
            }
        }

        const data = await swapPokemons(selectedPokemon._id, pokemon._id);
        if (data) {
            setPcPokemons(data.savedPokemons);
        }
        setWaitingOrDisabled(false);

    }
    const handleFreePokemon = async (e, pokemon) => {
        e.stopPropagation();
        if (confirm(`¿Estás seguro de que quieres soltar a ${pokemon.name}?`)) {
            await removePokemon(pokemon)
        }
    }
    const handleSaveToPc = async (e, pokemon) => {
        e.stopPropagation();
        setWaitingOrDisabled(true);
        const { error, savedPokemons } = await saveToPc(pokemon);
        if (error) {
            alert(error);
            console.error(error);
            setWaitingOrDisabled(false);
            return;
        }
        setPcPokemons(savedPokemons);
        await removePokemon(pokemon, false);
        setWaitingOrDisabled(false);
    }

    let filteredPokemons = misPokemons
    if (!isView) {
        filteredPokemons = filteredPokemons.filter((pokemon) => pokemon._id !== misPokemons[0]._id);
    }
    const getPokemonManagementButtons = (pokemon) => {

        if (isView) {
            return (
                <section className="pokemon-buttons">
                    <button onClick={(e) => handleSaveToPc(e, pokemon)}>Guardar en el PC</button>
                    <button onClick={(e) => handleFreePokemon(e, pokemon)}>Soltar</button>
                </section>
            )
        }
        return null;
    }
   
    return (
        <div className={"mis-pokemons" + (isView ? " view" : "")}>
            {isView && <PendingMoves />}
            {misPokemons.length !== 1 &&
                <section className="pokemons--title">
                    <h2>Mis pokemons</h2>
                    <p>{misPokemons.length} / 6</p>
                    <p>Nivel máximo:{getMaxLevel()}</p>
                </section>
            }
            <PokemonCarousel
                pokemons={filteredPokemons}
                onSelect={handlePokemonClick}
                selected={selectedPokemon}
                disabled={waitingOrDisabled}
                isView={isView}
                fullInfo={isView}
                isCombat={isCombat}
                className={"pokemon-container" + (isCombat ? " combat" : "")}
            >
                {getPokemonManagementButtons}
            </PokemonCarousel>
            
            {isView &&
                <section className="pc-pokemons">
                    <section className="pokemons--title">
                        <h2>PC</h2>
                        <p>{pcPokemons.length} / 30</p>
                    </section>
                    <section className="pc-pokemons">
                        <PokemonCarousel
                            pokemons={pcPokemons}
                            onSelect={handlePokemonClick}
                            selected={selectedPokemon}
                            disabled={waitingOrDisabled}
                            isView={isView}
                            showHp={false}
                            isCombat={isCombat}
                        />
                        
                    </section>
                    <section className="pokemon-buttons button-footer">
                        <button onClick={() => onFinish("map")}>Volver</button>
                    </section>
                </section>
            }
        </div>
    )
}

export default MisPokemons;

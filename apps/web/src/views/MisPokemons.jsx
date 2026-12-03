
import { useContext, useEffect, useState } from "react";

import PokemonContext from "../context/pokemonContext";
import { getPc, saveToPc, removeFromPc, reorderMoves } from "../utils/fetchPokemons";
import PokemonCarousel from "../components/pokemon/carousel/PokemonCarousel";
import pokemonContext from "../context/pokemonContext";
import PendingMoves from "../components/pokemon/PendingMoves";
import fetchData from "../utils/api/fetch";
/**
 * onCombatSwap: en combates contra la máquina el cambio de pokemon es una acción del combate
 * (lo resuelve el servidor), no un cambio de orden del equipo.
 */
const MisPokemons = ({ onFinish, isView = true, onUpdate, onUpdateStart, onCombatSwap, disabled = false ,isCombat = false, hint = null}) => {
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
    /** Guarda el nuevo orden de movimientos; devuelve si ha ido bien (si no, la tabla vuelve atrás). */
    const handleReorderMoves = async (pokemon, order) => {
        const res = await reorderMoves(pokemon._id, order);
        if (!res || res.error) {
            alert(res?.error || "No se ha podido cambiar el orden");
            return false;
        }
        await getMisPokemons();
        return true;
    };
    /** Quitar el objeto equipado (vuelve a la mochila). */
    const handleRemoveItem = async (pokemon) => {
        const res = await fetchData(`/api/user/pokemons/${pokemon._id}/held`, "delete");
        if (!res || res.error) {
            alert(res?.error || "No se ha podido quitar el objeto");
            return;
        }
        await getMisPokemons();
    };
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
   
    if (!isView) {
        // En combate: banquillo compacto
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
                    pokemons={filteredPokemons}
                    onSelect={handlePokemonClick}
                    selected={selectedPokemon}
                    disabled={waitingOrDisabled}
                    isView={isView}
                    fullInfo={false}
                    isCombat={isCombat}
                    className={"pokemon-container" + (isCombat ? " combat" : "")}
                />
            </div>
        )
    }

    return (
        <div className="mis-pokemons view page">
            <PendingMoves />
            <section className="panel team-panel">
                <header className="pokemons--title">
                    <h1>Mi equipo</h1>
                    <span className="chip">{misPokemons.length} / 6</span>
                    <span className="chip">Nivel máximo {getMaxLevel()}</span>
                </header>
                <p className="muted team-panel__hint">Toca un pokemon y después otro para cambiarlos de orden: el primero es el que sale a combatir.</p>
                <PokemonCarousel
                    pokemons={filteredPokemons}
                    onSelect={handlePokemonClick}
                    selected={selectedPokemon}
                    disabled={waitingOrDisabled}
                    isView={isView}
                    fullInfo={true}
                    collapsible={true}
                    isCombat={isCombat}
                    onReorderMoves={handleReorderMoves}
                    onRemoveItem={handleRemoveItem}
                    className="pokemon-container team"
                >
                    {getPokemonManagementButtons}
                </PokemonCarousel>
            </section>

            <section className="panel pc-pokemons">
                <header className="pokemons--title">
                    <h2>PC</h2>
                    <span className="chip">{pcPokemons.length} / 30</span>
                </header>
                {pcPokemons.length === 0
                    ? <p className="empty-state">El PC está vacío. Guarda aquí los pokemon que no lleves en el equipo.</p>
                    : <>
                        <p className="muted team-panel__hint">Toca dos veces un pokemon del PC para pasarlo al equipo, o uno del PC y otro del equipo para intercambiarlos.</p>
                        <PokemonCarousel
                            pokemons={pcPokemons}
                            onSelect={handlePokemonClick}
                            selected={selectedPokemon}
                            disabled={waitingOrDisabled}
                            isView={isView}
                            showHp={false}
                            showJustLevel={true}
                            isCombat={isCombat}
                        />
                    </>
                }
            </section>
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </div>
    )
}

export default MisPokemons;

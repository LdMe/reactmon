import { useState, useEffect, useContext } from 'react';

import { getTemplatePokemons } from '../../utils/fetchPokemons';
import pokemonContext from '../../context/pokemonContext';
import PokemonCarousel from '../pokemon/carousel/PokemonCarousel';
import TypeSelector from '../types/TypeSelector';
import Pokemon from '../pokemon/PokemonComponent';
import Modal from '../modal/Modal';
import PokedexRewards from '../../views/game/PokedexRewards';

import "./Pokedex.scss";
const Pokedex = ({ onFinish }) => {

    const [templatePokemons, setTemplatePokemons] = useState([]);
    const [selectedPokemon, setSelectedPokemon] = useState(null);
    const [filterTypes, setFilterTypes] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const { seenPokemons, capturedPokemons } = useContext(pokemonContext);
    useEffect(() => {
        getPokemons();
    }, []);

    const getPokemons = async () => {

        const pokemons = await getTemplatePokemons(seenPokemons);

        if (pokemons.length > 0) {
            setTemplatePokemons(pokemons);
            setLoaded(true);
        }
    };
    const handleChangeFilterTypes = (types) => {
        setSelectedPokemon(null);
        setFilterTypes(types);
    }
    
    const filteredPokemons = templatePokemons.filter((pokemon) => {
        if (filterTypes.length === 0) {
            return true;
        }

        const typeNames = pokemon.types.map((type) => type.name || type);
        return filterTypes.some((type) => typeNames.includes(type.name));
    })
    return (
        <div className="page pokedex">
            <section className="panel pokedex__head">
                <header className="pokedex__title">
                    <h1>Pokédex</h1>
                    <span className="chip" title="Pokemon vistos">Vistos {seenPokemons?.length ?? 0}</span>
                    <span className="chip" title="Pokemon capturados">Capturados {capturedPokemons?.length ?? 0}</span>
                </header>
                <TypeSelector onChange={handleChangeFilterTypes} selectedTypes={filterTypes} />
            </section>
            <PokedexRewards />
            <section className="panel">
                {!loaded
                    ? <div className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></div>
                    : filteredPokemons.length === 0
                        ? <p className="empty-state">Ningún pokemon visto de esos tipos.</p>
                        : <PokemonCarousel
                            pokemons={filteredPokemons}
                            showHp={false}
                            onSelect={setSelectedPokemon}
                            showPokeball={true}
                        />
                }
            </section>
            {selectedPokemon &&
                <Modal onClose={() => setSelectedPokemon(null)}>
                    <Pokemon
                        data={selectedPokemon}
                        onFinish={onFinish}
                        isView={true}
                        isCombat={false}
                        fullInfo={true}
                        showHp={false}
                        showPokeball={true}
                        defaultClassName="pokedex-detail"
                    />
                </Modal>
            }
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </div>
    )
}

export default Pokedex

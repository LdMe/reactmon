import { useState, useEffect, useContext } from "react";
import PokemonContext from "../../context/pokemonContext";
import { addPokemon as addPokemonToUser, getStarters} from "../../utils/fetchPokemons";
import "./ChoosePokemon.scss";
import PokemonCarousel from "../../components/pokemon/carousel/PokemonCarousel";

const ChoosePokemon = ({ onFinish }) => {
    const [pokemonList, setPokemonList] = useState([]);
    const [, setError] = useState(null);
    const [selectedPokemon, setSelectedPokemon] = useState(null);
    const { misPokemons, addPokemon } = useContext(PokemonContext);
    useEffect(() => {
        getPokemons();
    }, []);

    const getPokemons = async () => {
        const starters = await getStarters();
        const error = starters.error;
        if (error) {
            setError(error.message);
            return;
        }
        setPokemonList(starters);
    }
    const choosePokemon = async (pokemon) => {
        if (selectedPokemon !== null) {
            return;
        }
        setSelectedPokemon(pokemon);
        const data = await addPokemonToUser(pokemon);
        if (!data) {
            alert("No se ha podido añadir el pokemon");
            return;
        }

        const result = await addPokemon(pokemon);
        if (result) {
            alert("Has elegido a " + pokemon.name + " como tu pokemon inicial, cuidalo bien");
        }
        else {
            alert("No se ha podido añadir el pokemon");
            setSelectedPokemon(null);
        }
    }
    const handleSelectPokemon = async (pokemon) => {

        if (misPokemons.length < 6) {
            await choosePokemon(pokemon);
        }
        else {
            alert("Profesor Oak: ya tienes 6 pokemons, no te pases chaval")
        }
        onFinish("map");
    }


    return (
        <section className="page choose-pokemon">
            <div className="panel choose-pokemon__intro">
                <img className="choose-pokemon__oak" src="/oak.png" alt="Profesor Oak" />
                <div className="speech-bubble">
                    <h1>¡Bienvenido al mundo pokemon!</h1>
                    <p>Antes de salir a la hierba alta necesitas un compañero. Elige uno de estos tres: te acompañará en toda tu aventura.</p>
                </div>
            </div>
            <div className="panel">
                {pokemonList.length === 0
                    ? <div className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></div>
                    : <PokemonCarousel
                        pokemons={pokemonList}
                        onSelect={handleSelectPokemon}
                        selected={selectedPokemon}
                        disabled={false}
                        isView={false}
                        fullInfo={false}
                        isCombat={false}
                        showHp={false}
                        className="pokemon-container starters"
                        pokemonClassName="starter-card"
                    />
                }
            </div>
        </section>
    )
}

export default ChoosePokemon;
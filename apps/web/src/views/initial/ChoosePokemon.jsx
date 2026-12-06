import { useState, useEffect, useContext } from "react";
import PokemonContext from "../../context/pokemonContext";
import { addPokemon as addPokemonToUser } from "../../utils/fetchPokemons";
import { getRegions, getRegionStarters } from "../../utils/api/regions";
import "./ChoosePokemon.scss";
import PokemonCarousel from "../../components/pokemon/carousel/PokemonCarousel";

const ChoosePokemon = ({ onFinish }) => {
    const [pokemonList, setPokemonList] = useState([]);
    // Primero se elige región (cada una con sus iniciales); si solo hay una preparada, se salta
    const [regions, setRegions] = useState(null);
    const [region, setRegion] = useState(null);
    const [, setError] = useState(null);
    const [selectedPokemon, setSelectedPokemon] = useState(null);
    const { misPokemons, addPokemon } = useContext(PokemonContext);
    useEffect(() => {
        getRegions().then((data) => {
            const ready = (data?.regions || []).filter((r) => r.ready);
            setRegions(ready);
            if (ready.length <= 1) chooseRegion(ready[0] || { key: "auria", name: "Auria" });
        });
    }, []);

    const chooseRegion = async (r) => {
        setRegion(r);
        setPokemonList([]);
        const starters = await getRegionStarters(r.key);
        if (starters.error) {
            setError(starters.error);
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
                    {!region
                        ? <p>Hay varias regiones, cada una con sus pokemon, sus gimnasios y su Liga. ¿Dónde quieres empezar? Cuando ganes su Liga podrás viajar a las demás.</p>
                        : <p>Bienvenido a {region.name}. Antes de salir a la hierba alta necesitas un compañero. Elige uno de estos tres: te acompañará en toda tu aventura.</p>}
                </div>
            </div>
            {!region && regions?.length > 1 &&
                <div className="choose-region">
                    {regions.map((r) => (
                        <button key={r.key} type="button" className="panel choose-region__card" onClick={() => chooseRegion(r)}>
                            <strong>{r.name}</strong>
                            <span className="muted">{r.description}</span>
                        </button>
                    ))}
                </div>}
            {region && regions?.length > 1 &&
                <button type="button" className="btn-ghost choose-region__back" onClick={() => { setRegion(null); setPokemonList([]); }}>‹ Elegir otra región</button>}
            {region && <div className="panel">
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
            </div>}
        </section>
    )
}

export default ChoosePokemon;
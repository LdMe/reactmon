import { useState, useEffect, useContext } from "react";
import PokemonContext from "../../context/pokemonContext";
import { addPokemon as addPokemonToUser } from "../../utils/fetchPokemons";
import { getRegions, getRegionStarters } from "../../utils/api/regions";
import "./ChoosePokemon.scss";
import PokemonCarousel from "../../components/pokemon/carousel/PokemonCarousel";
import loggedInContext from "../../context/loggedInContext";
import { getWardrobe, wearStyle } from "../../utils/api/style";
import TrainerSprite from "../../components/trainer/TrainerSprite";

/** Protagonistas de cada región: salen los primeros al elegir aspecto. */
const REGION_HEROES = { auria: ["red", "green"], brumaria: ["ethan", "lyra"], coralia: ["brendan", "may"] };

const ChoosePokemon = ({ onFinish }) => {
    const [pokemonList, setPokemonList] = useState([]);
    // Primero se elige región (cada una con sus iniciales); si solo hay una preparada, se salta
    const [regions, setRegions] = useState(null);
    const [region, setRegion] = useState(null);
    const [, setError] = useState(null);
    const [selectedPokemon, setSelectedPokemon] = useState(null);
    const { misPokemons, addPokemon } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    // Paso del aspecto (entre la región y el inicial): protagonistas gratis y el elegido
    const [skins, setSkins] = useState([]);
    const [skin, setSkin] = useState(null);
    const [skinDone, setSkinDone] = useState(false);
    useEffect(() => {
        getWardrobe().then((data) => {
            if (data?.error) return setSkinDone(true); // sin armario, se sigue sin este paso
            setSkins((data.appearances || []).filter((a) => a.rarity === "starter"));
            setSkin(data.appearance || null);
        });
    }, []);
    const orderedSkins = [...skins].sort((a, b) => {
        const heroes = REGION_HEROES[region?.key] || [];
        const rank = (s) => (heroes.includes(s.key) ? heroes.indexOf(s.key) : 99);
        return rank(a) - rank(b);
    });
    const confirmSkin = async () => {
        if (!skin) return;
        const res = await wearStyle({ appearance: skin });
        if (res?.error) return alert(res.error);
        refreshUserData();
        setSkinDone(true);
    };
    useEffect(() => {
        // Se enseñan todas las regiones; las que aún no tienen zonas, sin poder elegirlas. Solo se salta
        // este paso si el juego tiene una única región
        getRegions().then((data) => {
            const all = Array.isArray(data?.regions) ? data.regions : [];
            setRegions(all);
            if (all.length <= 1) chooseRegion(all[0] || { key: "auria", name: "Auria" });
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
                        : !skinDone
                            ? <p>Bienvenido a {region.name}. Dime, ¿cómo eres? Elige tu aspecto de entrenador: más adelante podrás conseguir otros en el Armario.</p>
                            : <p>Antes de salir a la hierba alta necesitas un compañero. Elige uno de estos tres: te acompañará en toda tu aventura.</p>}
                </div>
            </div>
            {!region && regions?.length > 1 &&
                <div className="choose-region">
                    {regions.map((r) => (
                        <button key={r.key} type="button" className={"panel choose-region__card" + (r.ready ? "" : " locked")}
                            disabled={!r.ready} onClick={() => chooseRegion(r)}>
                            <strong>{r.name}</strong>
                            <span className="muted">{r.description}</span>
                            {!r.ready && <small className="chip">Próximamente</small>}
                        </button>
                    ))}
                </div>}
            {region && regions?.length > 1 &&
                <button type="button" className="btn-ghost choose-region__back" onClick={() => { setRegion(null); setPokemonList([]); setSkinDone(false); }}>‹ Elegir otra región</button>}
            {region && !skinDone &&
                <div className="panel choose-skin">
                    <ul className="choose-skin__grid">
                        {orderedSkins.map((s) => (
                            <li key={s.key}>
                                <button type="button" className={"choose-skin__card" + (skin === s.key ? " selected" : "")}
                                    onClick={() => setSkin(s.key)} aria-pressed={skin === s.key}>
                                    <TrainerSprite sprite={s.key} size={80} alt={s.name} />
                                    <span>{s.name}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    <button type="button" className="btn-primary choose-skin__ok" disabled={!skin} onClick={confirmSkin}>
                        {skin ? "Este soy yo" : "Elige uno"}
                    </button>
                </div>}
            {region && skinDone && <div className="panel">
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
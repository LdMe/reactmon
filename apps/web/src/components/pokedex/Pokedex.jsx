import { useState, useEffect, useContext } from 'react';

import { getTemplatePokemons } from '../../utils/fetchPokemons';
import pokemonContext from '../../context/pokemonContext';
import TypeSelector from '../types/TypeSelector';
import Pokemon from '../pokemon/PokemonComponent';
import Modal from '../modal/Modal';
import PokedexRewards from '../../views/game/PokedexRewards';
import { getGameConfig } from '../../utils/api/game';
import { cap } from '../../utils/battleEvents';

import "./Pokedex.scss";
import Sprite from '../pokemon/Sprite';
const pad = (n) => String(n).padStart(3, "0");

/**
 * Pokédex por generaciones: los vistos con su ficha y, en orden, un hueco numerado por cada especie
 * que falta. Con un filtro de tipo solo se ven los vistos de esos tipos.
 */
const Pokedex = ({ onFinish }) => {
    const [templatePokemons, setTemplatePokemons] = useState([]);
    const [selectedPokemon, setSelectedPokemon] = useState(null);
    const [filterTypes, setFilterTypes] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [config, setConfig] = useState(null);
    const [generation, setGeneration] = useState(1);
    const { seenPokemons, capturedPokemons } = useContext(pokemonContext);

    useEffect(() => {
        getGameConfig().then((data) => !data?.error && setConfig(data));
        const ids = seenPokemons?.length ? seenPokemons : [];
        (ids.length ? getTemplatePokemons(ids) : Promise.resolve([])).then((pokemons) => {
            if (Array.isArray(pokemons)) setTemplatePokemons(pokemons);
            setLoaded(true);
        });
    }, [seenPokemons]);

    const generations = config?.generations || [{ number: 1, label: "1ª (Kanto)", first: 1, last: 151 }];
    const current = generations.find((g) => g.number === generation) || generations[0];
    const seen = new Set((seenPokemons || []).map(Number));
    const captured = new Set((capturedPokemons || []).map(Number));
    const byId = new Map(templatePokemons.map((p) => [Number(p.id), p]));
    const countIn = (g, set) => [...set].filter((id) => id >= g.first && id <= g.last).length;

    const matchesTypes = (pokemon) => filterTypes.length === 0
        || filterTypes.some((type) => pokemon.types.map((t) => t.name || t).includes(type.name));
    const slots = [];
    for (let id = current.first; id <= current.last; id++) {
        const pokemon = byId.get(id);
        if (pokemon ? matchesTypes(pokemon) : filterTypes.length === 0) slots.push({ id, pokemon });
    }

    return (
        <div className="page pokedex">
            <section className="panel pokedex__head">
                <header className="pokedex__title">
                    <h1>Pokédex</h1>
                    <span className="chip" title="Pokemon vistos">Vistos {seen.size}{config ? ` / ${config.maxPokemon}` : ""}</span>
                    <span className="chip" title="Pokemon capturados">Capturados {captured.size}</span>
                </header>
                {generations.length > 1 &&
                    <nav className="segmented full gen-tabs" aria-label="Generación">
                        {generations.map((g) => (
                            <button key={g.number} type="button" className={g.number === current.number ? "active" : ""}
                                aria-pressed={g.number === current.number} onClick={() => { setGeneration(g.number); setSelectedPokemon(null); }}>
                                {g.label}
                                <small>{countIn(g, seen)}/{g.last - g.first + 1}</small>
                            </button>
                        ))}
                    </nav>
                }
                <TypeSelector onChange={(types) => { setSelectedPokemon(null); setFilterTypes(types); }} selectedTypes={filterTypes} />
            </section>
            <PokedexRewards />
            <section className="panel">
                {!loaded
                    ? <div className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></div>
                    : slots.length === 0
                        ? <p className="empty-state">Ningún pokemon visto de esos tipos en esta generación.</p>
                        : <ul className="pokedex-grid">
                            {slots.map(({ id, pokemon }) => (
                                <li key={id}>
                                    {pokemon
                                        ? <button type="button" className="pokedex-slot" onClick={() => setSelectedPokemon(pokemon)}>
                                            <span className="pokedex-slot__number">Nº {pad(id)}</span>
                                            {captured.has(id) && <img className="pokedex-slot__ball" src="/pokeball.svg" alt="Capturado" title="Capturado" />}
                                            <Sprite className="pokedex-slot__sprite" src={pokemon.sprites?.front_default || null} id={pokemon.id} loading="lazy" />
                                            <strong>{cap(pokemon.name)}</strong>
                                        </button>
                                        : <div className="pokedex-slot unknown" title="Todavía no lo has visto">
                                            <span className="pokedex-slot__number">Nº {pad(id)}</span>
                                            <span className="pokedex-slot__sprite" aria-hidden="true">?</span>
                                            <strong>???</strong>
                                        </div>}
                                </li>
                            ))}
                        </ul>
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

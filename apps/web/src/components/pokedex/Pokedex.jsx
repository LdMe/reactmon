import { useState, useEffect, useContext, useCallback } from 'react';
import { Gift, SlidersHorizontal, Search, X } from 'lucide-react';

import { getTemplatePokemons } from '../../utils/fetchPokemons';
import pokemonContext from '../../context/pokemonContext';
import loggedInContext from '../../context/loggedInContext';
import TypeSelector from '../types/TypeSelector';
import Type from '../types/Type';
import Pokemon from '../pokemon/PokemonComponent';
import Modal from '../modal/Modal';
import PokedexRewards from '../../views/game/PokedexRewards';
import { getGameConfig, getPokedexRewards } from '../../utils/api/game';
import { cap } from '../../utils/battleEvents';

import "./Pokedex.scss";
import Sprite from '../pokemon/Sprite';
import SeenLocations from './SeenLocations';
const pad = (n) => String(n).padStart(3, "0");

/** Qué especies se ven: todas (con huecos para las que faltan), solo las vistas o solo las capturadas. */
const SHOW = [
    { key: "all", label: "Todos" },
    { key: "seen", label: "Vistos" },
    { key: "captured", label: "Capturados" },
];

/**
 * Pokédex por generaciones: los vistos con su ficha y, en orden, un hueco numerado por cada especie
 * que falta. Arriba, fija, la barra de generación, búsqueda, filtros y premios: los filtros y los premios
 * se abren en una ventana, así la lista empieza arriba y no hay que volver a subir para cambiar algo.
 * Buscando (por nombre o número) se busca en todas las generaciones.
 */
const Pokedex = ({ onFinish }) => {
    const [templatePokemons, setTemplatePokemons] = useState([]);
    const [selectedPokemon, setSelectedPokemon] = useState(null);
    const [filterTypes, setFilterTypes] = useState([]);
    const [show, setShow] = useState("all");
    const [query, setQuery] = useState("");
    const [loaded, setLoaded] = useState(false);
    const [config, setConfig] = useState(null);
    // null: la de la región en la que juegas (hasta que elijas otra)
    const [generation, setGeneration] = useState(null);
    const [sheet, setSheet] = useState(null); // "filters" | "rewards" | null
    const [claimable, setClaimable] = useState(0);
    const { seenPokemons, capturedPokemons } = useContext(pokemonContext);
    const { user } = useContext(loggedInContext);

    const loadRewards = useCallback(() => getPokedexRewards().then((res) => {
        if (!res?.error) setClaimable(res.milestones.filter((m) => m.reached && !m.claimed).length);
    }), []);
    useEffect(() => {
        getGameConfig().then((data) => !data?.error && setConfig(data));
        loadRewards();
    }, [loadRewards]);
    useEffect(() => {
        const ids = seenPokemons?.length ? seenPokemons : [];
        (ids.length ? getTemplatePokemons(ids) : Promise.resolve([])).then((pokemons) => {
            if (Array.isArray(pokemons)) setTemplatePokemons(pokemons);
            setLoaded(true);
        });
    }, [seenPokemons]);

    const generations = config?.generations || [{ number: 1, label: "Auria", first: 1, last: 151 }];
    const home = generations.find((g) => user?.region && g.region === user.region);
    const current = generations.find((g) => g.number === generation) || home || generations[0];
    const seen = new Set((seenPokemons || []).map(Number));
    const captured = new Set((capturedPokemons || []).map(Number));
    const byId = new Map(templatePokemons.map((p) => [Number(p.id), p]));
    const countIn = (g, set) => [...set].filter((id) => id >= g.first && id <= g.last).length;

    const search = query.trim().toLowerCase().replace(/^n[ºo°.]?\s*(?=\d)/, "");
    const byNumber = /^\d+$/.test(search);
    // Buscando se mira en todas las generaciones
    const range = search
        ? { first: Math.min(...generations.map((g) => g.first)), last: Math.max(...generations.map((g) => g.last)) }
        : current;
    const matches = (id, pokemon) => {
        if (show === "seen" && !pokemon) return false;
        if (show === "captured" && !captured.has(id)) return false;
        if (filterTypes.length > 0 && (!pokemon || !filterTypes.some((type) => pokemon.types.map((t) => t.name || t).includes(type.name)))) return false;
        if (search) {
            if (byNumber) return String(id).startsWith(String(Number(search)));
            return Boolean(pokemon) && (pokemon.name.includes(search) || cap(pokemon.name).toLowerCase().includes(search));
        }
        return true;
    };
    const slots = [];
    for (let id = range.first; id <= range.last; id++) {
        const pokemon = byId.get(id);
        if (matches(id, pokemon)) slots.push({ id, pokemon });
    }
    const activeFilters = filterTypes.length + (show !== "all" ? 1 : 0);
    const clearFilters = () => { setFilterTypes([]); setShow("all"); };

    return (
        <div className="page pokedex">
            <section className="panel dex-bar">
                {generations.length > 1 && !search &&
                    <nav className="segmented full scroll gen-tabs" aria-label="Generación">
                        {generations.map((g) => (
                            <button key={g.number} type="button" className={g.number === current.number ? "active" : ""}
                                aria-pressed={g.number === current.number} onClick={() => { setGeneration(g.number); window.scrollTo({ top: 0 }); }}>
                                {g.label}
                                <small>{countIn(g, seen)}/{g.last - g.first + 1}</small>
                            </button>
                        ))}
                    </nav>
                }
                <div className="dex-bar__row">
                    <label className="dex-search">
                        <Search size={18} aria-hidden="true" />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
                            placeholder="Buscar nombre o número" aria-label="Buscar por nombre o número" enterKeyHint="search" />
                        {query && <button type="button" className="btn-ghost" onClick={() => setQuery("")} aria-label="Borrar búsqueda"><X size={16} aria-hidden="true" /></button>}
                    </label>
                    <button type="button" className={"dex-bar__btn" + (activeFilters ? " active" : "")} onClick={() => setSheet("filters")}
                        aria-label={activeFilters ? `Filtros (${activeFilters} activos)` : "Filtros"}>
                        <SlidersHorizontal size={20} aria-hidden="true" />
                        {activeFilters > 0 && <span className="tab-badge">{activeFilters}</span>}
                    </button>
                    <button type="button" className="dex-bar__btn" onClick={() => setSheet("rewards")}
                        aria-label={claimable ? `Premios (${claimable} por cobrar)` : "Premios"}>
                        <Gift size={20} aria-hidden="true" />
                        {claimable > 0 && <span className="tab-badge">{claimable}</span>}
                    </button>
                </div>
            </section>

            <div className="dex-summary">
                <span className="chip" title="Pokemon vistos">Vistos {seen.size}{config ? ` / ${config.maxPokemon}` : ""}</span>
                <span className="chip" title="Pokemon capturados">Capturados {captured.size}</span>
                {show !== "all" && <button type="button" className="chip dex-summary__filter" onClick={() => setShow("all")}>{SHOW.find((s) => s.key === show).label} <X size={12} aria-hidden="true" /></button>}
                {filterTypes.map((type) => (
                    <button key={type.name} type="button" className="dex-summary__type" onClick={() => setFilterTypes(filterTypes.filter((t) => t.name !== type.name))}
                        aria-label={`Quitar filtro ${type.name}`}>
                        <Type type={type} /> <X size={12} aria-hidden="true" />
                    </button>
                ))}
                {search && <span className="muted dex-summary__count">{slots.length} resultado{slots.length === 1 ? "" : "s"} en todas las generaciones</span>}
            </div>

            <section className="panel">
                {!loaded
                    ? <div className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></div>
                    : slots.length === 0
                        ? <p className="empty-state">
                            {search ? "No hay ningún pokemon visto que coincida." : "Ningún pokemon con esos filtros en esta generación."}
                            {activeFilters > 0 && <> <button type="button" className="link-button" onClick={clearFilters}>Quitar filtros</button></>}
                        </p>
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

            {sheet === "filters" &&
                <Modal onClose={() => setSheet(null)} title={<h2>Filtrar</h2>}
                    footer={<>
                        <button className="btn-ghost" onClick={clearFilters} disabled={!activeFilters}>Quitar filtros</button>
                        <button className="btn-primary" onClick={() => setSheet(null)}>Ver {slots.length}</button>
                    </>}>
                    <div className="dex-filters">
                        <nav className="segmented full" aria-label="Qué mostrar">
                            {SHOW.map((s) => (
                                <button key={s.key} type="button" className={show === s.key ? "active" : ""} aria-pressed={show === s.key} onClick={() => setShow(s.key)}>
                                    {s.label}
                                </button>
                            ))}
                        </nav>
                        <TypeSelector onChange={setFilterTypes} selectedTypes={filterTypes} />
                    </div>
                </Modal>
            }
            {sheet === "rewards" &&
                <Modal onClose={() => { setSheet(null); loadRewards(); }} className="dex-rewards-sheet">
                    <PokedexRewards />
                </Modal>
            }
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
                    <SeenLocations id={selectedPokemon.id} />
                </Modal>
            }
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </div>
    )
}

export default Pokedex

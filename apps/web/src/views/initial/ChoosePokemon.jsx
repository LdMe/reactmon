import { useState, useEffect, useContext } from "react";
import PokemonContext from "../../context/pokemonContext";
import { addPokemon as addPokemonToUser } from "../../utils/fetchPokemons";
import { getRegions, getRegionStarters } from "../../utils/api/regions";
import "./ChoosePokemon.scss";
import loggedInContext from "../../context/loggedInContext";
import { getWardrobe, wearStyle } from "../../utils/api/style";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import Modal from "../../components/modal/Modal";
import ArenaSprite from "../../components/combat/ArenaSprite";
import Type from "../../components/types/Type";
import { typeNames } from "../../utils/pokemonStats";
import { cap } from "../../utils/battleEvents";
import { useToast } from "../../components/feedback/useFeedback";
import { ArrowLeft, Check, Map as MapIcon, Lock } from "lucide-react";
import Loading from "../../components/feedback/Loading";

/** Protagonistas de cada región: salen los primeros al elegir aspecto. */
const REGION_HEROES = { auria: ["red", "green"], brumaria: ["ethan", "lyra"], coralia: ["brendan", "may"] };

/** Pasos de la primera partida, para enseñar arriba en cuál se está. */
const Steps = ({ steps, current }) => (
    <ol className="onboard-steps" aria-label="Pasos">
        {steps.map((label, i) => (
            <li key={label} className={i < current ? "done" : i === current ? "active" : ""} aria-current={i === current ? "step" : undefined}>
                <span className="onboard-steps__num">{i < current ? <Check size={14} aria-hidden="true" /> : i + 1}</span>
                <span className="onboard-steps__label">{label}</span>
            </li>
        ))}
    </ol>
);

const ChoosePokemon = ({ onFinish }) => {
    const notify = useToast();
    const [pokemonList, setPokemonList] = useState([]);
    // Primero se elige región (cada una con sus iniciales); si solo hay una preparada, se salta
    const [regions, setRegions] = useState(null);
    const [region, setRegion] = useState(null);
    const [, setError] = useState(null);
    const [selectedPokemon, setSelectedPokemon] = useState(null);
    // Inicial tocado, esperando a que se confirme (como en los juegos)
    const [confirming, setConfirming] = useState(null);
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
        if (res?.error) return notify("error", res.error);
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
            notify("error", "No se ha podido añadir el pokemon");
            return;
        }

        // Ya se ha confirmado en la ventana: sin más avisos
        const result = await addPokemon(pokemon);
        if (!result) {
            notify("error", "No se ha podido añadir el pokemon");
            setSelectedPokemon(null);
        }
        return Boolean(result);
    }
    // Tocar un inicial abre la ventana de confirmar; elegirlo de verdad es al confirmar
    const handleSelectPokemon = (pokemon) => {
        if (selectedPokemon) return;
        setConfirming(pokemon);
    }
    const confirmStarter = async (pokemon) => {
        setConfirming(null);
        if (misPokemons.length > 0) {
            onFinish("map");
            return;
        }
        // Nada más elegirlo, el rival te reta con el suyo (como en los juegos de siempre)
        const ok = await choosePokemon(pokemon);
        onFinish(ok ? "rival" : "map");
    }


    // Pasos: región (si hay varias), aspecto y compañero
    const multiRegion = regions?.length > 1;
    const steps = [...(multiRegion ? ["Región"] : []), "Aspecto", "Compañero"];
    const stepIndex = (multiRegion ? (region ? 1 : 0) : 0) + (region && skinDone ? 1 : 0);

    return (
        <section className="page choose-pokemon">
            {regions && <Steps steps={steps} current={stepIndex} />}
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
                        <button key={r.key} type="button" className={"game-tile choose-region__card region-" + r.key + (r.ready ? "" : " locked")}
                            disabled={!r.ready} onClick={() => chooseRegion(r)}>
                            <span className="game-tile__icon">{r.ready ? <MapIcon size={20} aria-hidden="true" /> : <Lock size={20} aria-hidden="true" />}</span>
                            <span className="choose-region__text">
                                <strong>{r.name}</strong>
                                <span className="muted">{r.description}</span>
                                {!r.ready && <small className="chip">Próximamente</small>}
                            </span>
                        </button>
                    ))}
                </div>}
            {region && multiRegion &&
                <button type="button" className="btn-ghost choose-region__back" onClick={() => { setRegion(null); setPokemonList([]); setSkinDone(false); }}>
                    <ArrowLeft size={16} aria-hidden="true" /> Cambiar de región <span className="muted">({region.name})</span>
                </button>}
            {region && !skinDone &&
                <div className="panel choose-skin">
                    <ul className="choose-skin__grid">
                        {orderedSkins.map((s) => (
                            <li key={s.key}>
                                <button type="button" className={"game-tile choose-skin__card" + (skin === s.key ? " selected" : "")}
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
            {region && skinDone && (pokemonList.length === 0
                ? <div className="panel"><Loading inline /></div>
                : <ul className="starter-grid">
                    {/* Cada inicial en su peana, con sus tipos y el canto del color de su tipo */}
                    {pokemonList.map((p) => {
                        const types = typeNames(p);
                        return (
                            <li key={p._id || p.id}>
                                <button type="button" className="game-tile starter-tile" data-type={types[0]}
                                    disabled={Boolean(selectedPokemon)} onClick={() => handleSelectPokemon(p)}>
                                    <ArenaSprite pokemon={p} boxClass="starter-tile__sprite" alt="" />
                                    <strong>{cap(p.name)}</strong>
                                    {p.genus && <small className="muted">{p.genus}</small>}
                                    <span className="starter-tile__types">{types.map((t) => <Type key={t} type={t} />)}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>)}
            {confirming &&
                <Modal onClose={() => setConfirming(null)} title={<h2>¿Eliges a {cap(confirming.name)}?</h2>}
                    footer={<>
                        <button className="btn-ghost" onClick={() => setConfirming(null)}>Cancelar</button>
                        <button className="btn-primary" onClick={() => confirmStarter(confirming)}>¡Lo quiero!</button>
                    </>}>
                    <div className="starter-confirm">
                        <ArenaSprite pokemon={confirming} boxClass="starter-confirm__sprite" alt={cap(confirming.name)} />
                        <div className="starter-confirm__info">
                            <strong>{cap(confirming.name)} <span className="chip">Nv. {confirming.level || 5}</span></strong>
                            {confirming.genus && <span className="muted">{confirming.genus}</span>}
                            <span className="starter-confirm__types">{typeNames(confirming).map((t) => <Type key={t} type={t} />)}</span>
                        </div>
                        {confirming.description && <p className="starter-confirm__text">{confirming.description}</p>}
                    </div>
                </Modal>}
        </section>
    )
}

export default ChoosePokemon;
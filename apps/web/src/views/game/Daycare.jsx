import { useCallback, useContext, useEffect, useState } from "react";
import { Coins, Egg, Home, RefreshCw } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { getPc } from "../../utils/fetchPokemons";
import { collectEgg, depositDaycare, getDaycare, withdrawDaycare } from "../../utils/api/game";
import { cap, describeEvent } from "../../utils/battleEvents";
import "./Game.css";
import Sprite from "../../components/pokemon/Sprite";

const duration = (minutes) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);

/** Guardería: dejar un pokemon que gana experiencia con el tiempo, y huevos. */
const Daycare = ({ onFinish }) => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [pc, setPc] = useState([]);
    const [message, setMessage] = useState(null);

    const load = useCallback(async () => {
        const [d, p] = await Promise.all([getDaycare(), getPc()]);
        if (!d.error) setData(d);
        if (Array.isArray(p)) setPc(p);
    }, []);
    useEffect(() => { load(); }, [load]);

    const run = async (promise, okText) => {
        const res = await promise;
        if (res.error) {
            setMessage({ type: "error", text: res.error });
            return null;
        }
        setMessage({ type: "ok", text: typeof okText === "function" ? okText(res) : okText });
        await Promise.all([load(), getMisPokemons(), refreshUserData()]);
        return res;
    };

    if (!data) return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;
    const candidates = [...misPokemons, ...pc.map((p) => ({ ...p, inPc: true }))];

    return (
        <section className="page game-page">
            <header className="panel game-head">
                <div>
                    <h1>Guardería</h1>
                    <p className="muted">Tu pokemon gana {data.xpPerMinute} puntos de experiencia por minuto mientras no juegas. Al recogerlo pagas según lo que haya subido. Cada {data.eggHours} horas puede aparecer un huevo.</p>
                </div>
                <Home size={34} className="game-head__icon" aria-hidden="true" />
            </header>
            {message && <p className={"toast " + message.type}>{message.text}</p>}

            <section className="panel daycare">
                {data.pokemon ? (
                    <div className="daycare__slot">
                        <img src={data.pokemon.sprite} alt="" />
                        <div>
                            <h2>{cap(data.pokemon.name)} <span className="chip">Nv. {data.pokemon.level}</span></h2>
                            <p className="muted">Lleva {duration(data.minutes)} · {data.xp} de experiencia{data.levels > 0 ? ` · subirá ${data.levels} nivel${data.levels === 1 ? "" : "es"}` : ""}</p>
                            <div className="chip-row">
                                <button className="btn-primary" onClick={() => run(withdrawDaycare(), (res) => [`Has recogido a ${cap(res.pokemon?.name)} por ${res.cost} monedas.`, ...res.events.map(describeEvent)].filter(Boolean).join(" "))}>
                                    <Coins size={16} aria-hidden="true" /> Recoger ({data.cost} monedas)
                                </button>
                                <button className="btn-ghost" onClick={load} aria-label="Actualizar"><RefreshCw size={16} aria-hidden="true" /></button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <>
                        <h2>Deja un pokemon</h2>
                        <div className="target-list">
                            {candidates.map((p) => (
                                <button key={p._id} className="target" onClick={() => run(depositDaycare(p._id), `${cap(p.name)} se queda en la guardería.`)}>
                                    <Sprite pokemon={p} />
                                    {cap(p.name)}
                                    <small>Nv. {p.level}{p.inPc ? " · PC" : ""}</small>
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </section>

            <section className="panel">
                <h2><Egg size={20} aria-hidden="true" /> Huevos <span className="chip">{data.eggs.length}/{data.maxEggs}</span></h2>
                {data.pokemon && (data.eggReady
                    ? <button className="btn-accent" onClick={() => run(collectEgg(), "¡La cuidadora te da un huevo!")}><Egg size={16} aria-hidden="true" /> Recoger huevo</button>
                    : data.eggs.length < data.maxEggs && <p className="muted">Próximo huevo en {duration(data.nextEggIn)}.</p>)}
                {data.eggs.length === 0
                    ? <p className="empty-state">No llevas ningún huevo.</p>
                    : (
                        <ul className="egg-list">
                            {data.eggs.map((egg, i) => (
                                <li key={i}>
                                    <span className="egg" aria-hidden="true" />
                                    <span>
                                        <strong>Huevo</strong>
                                        <small className="muted">{egg.left > 0 ? `Eclosionará tras ganar ${egg.left} combate${egg.left === 1 ? "" : "s"}` : "¡Está a punto!"}</small>
                                        <span className="mission__bar"><span style={{ width: `${(egg.progress / egg.needed) * 100}%` }} /></span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
            </section>

            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Daycare;

import { useCallback, useContext, useEffect, useState } from "react";
import { Coins, Egg, Heart, Home, RefreshCw, Plus } from "lucide-react";
import PokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import { getPc } from "../../utils/fetchPokemons";
import { collectEgg, depositDaycare, getDaycare, withdrawDaycare, getItems, getDaycareCompatibility } from "../../utils/api/game";
import { cap, describeEvent } from "../../utils/battleEvents";
import "./Game.css";
import Sprite from "../../components/pokemon/Sprite";
import ArenaSprite from "../../components/combat/ArenaSprite";
import GradeBadge from "../../components/pokemon/GradeBadge";
import GenderIcon from "../../components/pokemon/GenderIcon";
import ItemIcon from "./ItemIcon";

const duration = (minutes) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);
const BREEDING_ITEMS = ["destiny-knot", "everstone"];

/**
 * Guardería: dos huecos. Los pokemon ganan experiencia con el tiempo y, si forman pareja (macho y hembra
 * de la misma familia, o con un Ditto), cada pocas horas dejan un huevo que hereda sus stats.
 */
const Daycare = ({ onFinish }) => {
    const { misPokemons, getMisPokemons } = useContext(PokemonContext);
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [pc, setPc] = useState([]);
    const [catalog, setCatalog] = useState({});
    const [picking, setPicking] = useState(false);
    const [compat, setCompat] = useState(null); // con un pokemon dentro: { partner, candidates }
    const [message, setMessage] = useState(null);

    const load = useCallback(async () => {
        const [d, p] = await Promise.all([getDaycare(), getPc()]);
        if (!d.error) setData(d);
        if (Array.isArray(p)) setPc(p);
    }, []);
    useEffect(() => {
        load();
        getItems().then((list) => Array.isArray(list) && setCatalog(Object.fromEntries(list.map((i) => [i.key, i]))));
    }, [load]);

    const startPicking = async () => {
        setPicking(true);
        setCompat(null);
        if (data?.slots.length === 1) {
            const res = await getDaycareCompatibility();
            if (!res?.error) setCompat(res);
        }
    };
    /** Dejar uno: si con el que ya está no tendrían huevos, se avisa antes (se puede dejar igual). */
    const depositPokemon = (p) => {
        const c = compat?.candidates?.[p._id];
        if (c && !c.ok && !confirm(`${c.reason}. Si lo dejas, no tendrán huevos (aunque los dos ganarán experiencia). ¿Dejarlo igualmente?`)) return;
        run(depositDaycare(p._id), `${cap(p.name)} se queda en la guardería.`);
    };

    const run = async (promise, okText) => {
        const res = await promise;
        if (res.error) {
            setMessage({ type: "error", text: res.error });
            return null;
        }
        setMessage({ type: "ok", text: typeof okText === "function" ? okText(res) : okText });
        setPicking(false);
        await Promise.all([load(), getMisPokemons(), refreshUserData()]);
        return res;
    };

    if (!data) return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;
    // Los que están a la venta en el mercado no pueden ir a la guardería
    const candidates = [...misPokemons, ...pc.map((p) => ({ ...p, inPc: true }))].filter((p) => !p.listed);
    const full = data.slots.length >= data.maxSlots;
    const eggText = (res) => {
        const used = (res.usedItems || []).map((u) => `${catalog[u.item]?.name || u.item} de ${cap(u.pokemon)}`);
        return "¡La cuidadora te da un huevo!" + (used.length ? ` Se han gastado: ${used.join(", ")}.` : "");
    };

    return (
        <section className="page game-page">
            <header className="panel game-head">
                <div>
                    <h1>Guardería</h1>
                    <p className="muted">
                        Caben dos pokemon. Ganan {data.xpPerMinute} puntos de experiencia por minuto y al recogerlos pagas según lo que hayan subido.
                        Un macho y una hembra de la misma familia (o cualquiera con un Ditto) dejan un huevo cada {data.eggHours} horas: el hijo hereda sus stats, con algo de azar.
                    </p>
                </div>
                <Home size={34} className="game-head__icon" aria-hidden="true" />
            </header>
            {message && <p className={"toast " + message.type}>{message.text}</p>}

            <section className="panel daycare">
                <div className="daycare__slots">
                    {data.slots.map((slot) => slot.pokemon && (
                        <div key={slot.pokemon._id} className="daycare__slot">
                            <ArenaSprite pokemon={slot.pokemon} alt="" boxClass="daycare__sprite" />
                            <div>
                                <h2>
                                    {cap(slot.pokemon.name)} <GenderIcon gender={slot.pokemon.gender} />
                                    <GradeBadge grade={slot.pokemon.grade} />
                                    <span className="chip">Nv. {slot.pokemon.level}</span>
                                </h2>
                                <p className="muted small">
                                    Lleva {duration(slot.minutes)} · {slot.xp} de experiencia{slot.levels > 0 ? ` · subirá ${slot.levels} nivel${slot.levels === 1 ? "" : "es"}` : ""}
                                </p>
                                {BREEDING_ITEMS.includes(slot.pokemon.heldItem) &&
                                    <p className="small daycare__item">
                                        <ItemIcon item={{ key: slot.pokemon.heldItem, icon: slot.pokemon.heldItem }} size={20} /> Lleva {catalog[slot.pokemon.heldItem]?.name || slot.pokemon.heldItem}
                                    </p>}
                                <button className="btn-primary" onClick={() => run(withdrawDaycare(slot.pokemon._id), (res) => [`Has recogido a ${cap(res.pokemon?.name)} por ${res.cost} monedas.`, ...res.events.map(describeEvent)].filter(Boolean).join(" "))}>
                                    <Coins size={16} aria-hidden="true" /> Recoger ({slot.cost} monedas)
                                </button>
                            </div>
                        </div>
                    ))}
                    {!full && !picking &&
                        <button className="daycare__empty" onClick={startPicking}>
                            <Plus size={24} aria-hidden="true" /> Dejar un pokemon
                        </button>}
                </div>

                {data.pair &&
                    <p className={"daycare__pair " + (data.pair.ok ? "ok" : "no")}>
                        <Heart size={16} aria-hidden="true" fill={data.pair.ok ? "currentColor" : "none"} />
                        {data.pair.ok ? `Se llevan bien: sus huevos serán de ${cap(data.pair.species)} (la especie de la madre).` : `${data.pair.reason}: no tendrán huevos.`}
                    </p>}
                <button className="btn-ghost" onClick={load} aria-label="Actualizar"><RefreshCw size={16} aria-hidden="true" /> Actualizar</button>

                {picking &&
                    <>
                        <h3>¿Cuál dejas?</h3>
                        <p className="muted small">
                            {data.slots.length === 1
                                ? `Crían un macho y una hembra con algún grupo huevo en común, o cualquiera con un Ditto. Junto a cada uno ves si podría tener huevos con ${cap(data.slots[0].pokemon?.name)}.`
                                : "Para usar un Lazo destino o una Piedra eterna, dáselo antes desde la mochila."}
                        </p>
                        {data.slots.length === 1 && !compat && <p className="muted small">Mirando con cuáles se llevaría bien...</p>}
                        <div className="target-list">
                            {candidates.map((p) => {
                                const c = compat?.candidates?.[p._id];
                                return (
                                    <button key={p._id} className={"target" + (c && !c.ok ? " unfit" : "")} onClick={() => depositPokemon(p)}
                                        title={c ? (c.ok ? `Huevos de ${cap(c.mother)}` : c.reason) : undefined}>
                                        <Sprite pokemon={p} />
                                        <span>{cap(p.name)} <GenderIcon gender={p.gender} /></span>
                                        <small>Nv. {p.level}{p.inPc ? " · PC" : ""} <GradeBadge grade={p.grade} /></small>
                                        {c && <small className={"target__note" + (c.ok ? " ok" : "")}>{c.ok ? `♥ Huevos de ${cap(c.mother)}` : "Sin huevos"}</small>}
                                    </button>
                                );
                            })}
                        </div>
                        <button className="btn-ghost" onClick={() => setPicking(false)}>Cancelar</button>
                    </>}
            </section>

            <section className="panel">
                <h2><Egg size={20} aria-hidden="true" /> Huevos <span className="chip">{data.eggs.length}/{data.maxEggs}</span></h2>
                {data.pair?.ok && (data.eggReady
                    ? <button className="btn-accent" onClick={() => run(collectEgg(), eggText)}><Egg size={16} aria-hidden="true" /> Recoger huevo</button>
                    : data.eggs.length < data.maxEggs && data.nextEggIn != null && <p className="muted">Próximo huevo en {duration(data.nextEggIn)}.</p>)}
                {data.eggs.length === 0
                    ? <p className="empty-state">No llevas ningún huevo.</p>
                    : (
                        <ul className="egg-list">
                            {data.eggs.map((egg, i) => (
                                <li key={i}>
                                    <span className="egg" aria-hidden="true" />
                                    <span>
                                        <strong>Huevo</strong>
                                        {egg.parents?.length === 2 && <small className="muted">De {egg.parents.map(cap).join(" y ")}</small>}
                                        {egg.moves?.length > 0 && <small className="muted">Hereda {egg.moves.map(cap).join(", ")}</small>}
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

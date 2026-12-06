import { useContext, useEffect, useState } from "react";
import { FlaskConical, Sun, Moon, Clock, Sparkles, Swords, Egg, Award, Crown, ListRestart, Shirt, Coins } from "lucide-react";
import Modal from "../modal/Modal";
import loggedInContext from "../../context/loggedInContext";
import PokemonContext from "../../context/pokemonContext";
import adminApi from "../../utils/api/admin";
import TestingPokemon from "./TestingPokemon";
import "./TestingDock.css";

const api = adminApi.testing;
const TIMES = [
    { key: null, label: "Real", icon: Clock },
    { key: "day", label: "Día", icon: Sun },
    { key: "night", label: "Noche", icon: Moon },
];

/**
 * Modo prueba (solo admins): un botón flotante en cualquier pantalla con atajos sobre la propia cuenta
 * para probar sin esperar. Ver apps/api/src/testing.js.
 */
const TestingDock = () => {
    const { refreshUserData } = useContext(loggedInContext);
    const { getMisPokemons } = useContext(PokemonContext);
    const [open, setOpen] = useState(false);
    const [state, setState] = useState(null);
    const [species, setSpecies] = useState("");
    const [shiny, setShiny] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);
    const [tab, setTab] = useState("game");

    useEffect(() => {
        if (!open) return;
        api.get().then((data) => !data?.error && setState(data));
    }, [open]);

    /** Lanza un atajo, guarda el estado y avisa; `refresh` recarga el usuario (y el equipo). */
    const run = async (call, done, { team = false } = {}) => {
        setBusy(true);
        setMessage(null);
        const result = await call();
        setBusy(false);
        if (result?.error) {
            setMessage({ type: "error", text: result.error });
            return;
        }
        setState((prev) => ({ ...prev, ...result }));
        setMessage({ type: "success", text: typeof done === "function" ? done(result) : done });
        refreshUserData?.();
        if (team) getMisPokemons?.();
    };

    return (
        <>
            <button type="button" className="testing-fab" onClick={() => setOpen(true)} aria-label="Modo prueba" title="Modo prueba">
                <FlaskConical size={20} aria-hidden="true" />
                {state?.time && <span className="testing-fab__dot" aria-hidden="true" />}
            </button>
            {open &&
                <Modal title={<span className="testing-title"><FlaskConical size={20} aria-hidden="true" /> Modo prueba</span>} onClose={() => setOpen(false)} className="testing-modal">
                    <p className="muted small">Atajos para probar sin esperar. Solo afectan a tu cuenta.</p>
                    {message && <p className={"toast " + message.type} role="status">{message.text}</p>}
                    <div className="segmented full testing-tabs" role="tablist" aria-label="Secciones del modo prueba">
                        {[["game", "Juego"], ["pokemon", "Pokémon"]].map(([key, label]) => (
                            <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{label}</button>
                        ))}
                    </div>
                    {tab === "pokemon" && <TestingPokemon run={run} busy={busy} state={state} />}
                    {tab === "game" && <>

                    <section className="testing-section">
                        <h3>Hora del juego</h3>
                        <div className="segmented full" role="radiogroup" aria-label="Hora del juego">
                            {TIMES.map(({ key, label, icon: Icon }) => (
                                <button key={label} type="button" disabled={busy} className={(state?.time ?? null) === key ? "active" : ""}
                                    aria-pressed={(state?.time ?? null) === key}
                                    onClick={() => run(() => api.time(key), key ? `Ahora es de ${label.toLowerCase()} para ti` : "Hora real")}>
                                    <Icon size={16} aria-hidden="true" /> {label}
                                </button>
                            ))}
                        </div>
                        <p className="muted small">Cambia los salvajes, la Pokédex, las evoluciones por hora y el fondo. Real ahora: {state?.realTime === "night" ? "noche" : "día"}.</p>
                    </section>

                    <section className="testing-section">
                        <h3>Próximo salvaje</h3>
                        <form className="testing-row" onSubmit={(e) => { e.preventDefault(); run(() => api.nextWild(species, shiny), (r) => `El próximo salvaje será ${r.nextWild?.species}${r.nextWild?.shiny ? " shiny" : ""}`); }}>
                            <input value={species} onChange={(e) => setSpecies(e.target.value)} placeholder="Nombre o número (pidgey, 16)" aria-label="Especie" />
                            <label className="check-row"><input type="checkbox" checked={shiny} onChange={(e) => setShiny(e.target.checked)} /> Shiny</label>
                            <button type="submit" className="btn-primary" disabled={busy || !species.trim()}><Sparkles size={16} aria-hidden="true" /> Elegir</button>
                        </form>
                        {state?.nextWild &&
                            <p className="muted small">
                                Pendiente: {state.nextWild.species}{state.nextWild.shiny && " (shiny)"} ·{" "}
                                <button type="button" className="link-button" onClick={() => run(() => api.nextWild(null), "Próximo salvaje normal")}>quitar</button>
                            </p>}
                    </section>

                    <section className="testing-section">
                        <h3>Atajos</h3>
                        <div className="testing-grid">
                            <button type="button" disabled={busy} onClick={() => run(api.weaken, "El rival se queda a 1 PS: el próximo golpe gana")}>
                                <Swords size={18} aria-hidden="true" /> Debilitar al rival
                            </button>
                            <button type="button" disabled={busy || !state?.eggs} onClick={() => run(api.hatch, (r) => r.hatched?.length ? `Han nacido: ${r.hatched.join(", ")}` : "Los huevos están listos", { team: true })}>
                                <Egg size={18} aria-hidden="true" /> Eclosionar huevos{state?.eggs ? ` (${state.eggs})` : ""}
                            </button>
                            <button type="button" disabled={busy} onClick={() => run(() => api.region(false), "Tienes todas las medallas de la región")}>
                                <Award size={18} aria-hidden="true" /> Medallas de la región
                            </button>
                            <button type="button" disabled={busy} onClick={() => run(() => api.region(true), "Medallas y Liga de la región: ya puedes viajar")}>
                                <Crown size={18} aria-hidden="true" /> Medallas y Liga
                            </button>
                            <button type="button" disabled={busy} onClick={() => run(api.missions, "Misiones del día nuevas")}>
                                <ListRestart size={18} aria-hidden="true" /> Misiones nuevas
                            </button>
                            <button type="button" disabled={busy} onClick={() => run(api.styles, "Todos los aspectos y títulos")}>
                                <Shirt size={18} aria-hidden="true" /> Aspectos y títulos
                            </button>
                            <button type="button" disabled={busy} onClick={() => run(() => api.resources(100000, 10), "+100.000 monedas y 10 de cada objeto")}>
                                <Coins size={18} aria-hidden="true" /> Dinero y objetos
                            </button>
                        </div>
                    </section>
                    </>}
                </Modal>}
        </>
    );
};

export default TestingDock;

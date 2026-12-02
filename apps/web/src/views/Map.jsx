import { useContext, useEffect, useState } from "react";
import {
    Trees, Swords, Shield, HeartPulse, Users, Backpack, Store, BookOpen, Map as MapIcon,
    Trophy, Award, Settings, LogIn, Zap, Crown, Castle, ArrowLeftRight, Home, Moon, PackageOpen,
} from "lucide-react";
import MissionsPanel from "./game/MissionsPanel";
import RivalBanner from "./game/RivalBanner";
import VillainBanner from "./game/VillainBanner";
import LegendBanner from "./game/LegendBanner";
import RestartGame from "./game/RestartGame";
import EventsBanner from "./game/EventsBanner";
import Logout from "../components/Logout";
import loggedInContext from "../context/loggedInContext";
import pokemonContext from "../context/pokemonContext";
import PendingMoves from "../components/pokemon/PendingMoves";
import "./Map.scss";
import Sprite from "../components/pokemon/Sprite";
import { useNight } from "../utils/zoneArt";
import { cap } from "../utils/battleEvents";
import { swapPokemons as swapRequest } from "../utils/fetchPokemons";

const MAIN_ACTIONS = [
    { state: "explore", label: "Explorar", hint: "Pokemon salvajes y alguna sorpresa", icon: Trees, tone: "green" },
    { state: "trainer", label: "Buscar entrenador", hint: "Combate y gana experiencia", icon: Swords, tone: "red" },
    { state: "gym", label: "Gimnasio", hint: "Consigue la medalla", icon: Shield, tone: "blue" },
    { state: "heal", label: "Centro Pokémon", hint: "Cura a tu equipo", icon: HeartPulse, tone: "pink" },
];

const MORE_ACTIONS = [
    { state: "list", label: "Equipo", icon: Users },
    { state: "bag", label: "Mochila", icon: Backpack },
    { state: "shop", label: "Tienda", icon: Store },
    { state: "pokedex", label: "Pokédex", icon: BookOpen },
    { state: "zone", label: "Zonas", icon: MapIcon },
    { state: "stadium", label: "Estadio", icon: Zap },
    { state: "league", label: "Liga", icon: Crown },
    { state: "tower", label: "Torre", icon: Castle },
    { state: "trades", label: "Intercambios", icon: ArrowLeftRight },
    { state: "daycare", label: "Guardería", icon: Home },
    { state: "badges", label: "Medallas", icon: Award },
    { state: "leaderboard", label: "Clasificación", icon: Trophy },
];

/**
 * Equipo en miniatura con la vida de cada pokemon. Se reordena sin entrar en el equipo:
 * tocando uno y luego otro (o arrastrando con el ratón) se cambian de sitio. El primero sale a combatir.
 */
const TeamStrip = ({ team, onSwap }) => {
    const [selected, setSelected] = useState(null);
    const [dragging, setDragging] = useState(null);
    const [over, setOver] = useState(null);
    const [busy, setBusy] = useState(false);
    const canReorder = team.length > 1;

    useEffect(() => {
        if (!selected) return undefined;
        const onKey = (e) => e.key === "Escape" && setSelected(null);
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [selected]);

    const swap = async (a, b) => {
        if (!a || !b || a === b) return;
        setBusy(true);
        await onSwap(a, b);
        setBusy(false);
    };
    const tap = (id) => {
        if (busy || !canReorder) return;
        if (!selected) return setSelected(id);
        if (selected !== id) swap(selected, id);
        setSelected(null);
    };
    const selectedMon = team.find((p) => p._id === selected);

    return (
        <>
            <ul className={"team-strip" + (selected ? " picking" : "") + (busy ? " busy" : "")}>
                {team.map((pokemon, index) => {
                    const ratio = pokemon.maxHp ? pokemon.hp / pokemon.maxHp : 0;
                    const tone = ratio > 0.5 ? "ok" : ratio > 0.2 ? "warn" : "low";
                    const classes = [pokemon.hp === 0 && "fainted", selected === pokemon._id && "selected", over === pokemon._id && dragging !== pokemon._id && "drop"].filter(Boolean).join(" ");
                    return (
                        <li key={pokemon._id} className={classes}>
                            <button type="button" className="team-strip__slot" disabled={!canReorder}
                                draggable={canReorder && !busy}
                                onClick={() => tap(pokemon._id)}
                                onDragStart={(e) => { setDragging(pokemon._id); setSelected(null); e.dataTransfer.effectAllowed = "move"; }}
                                onDragOver={(e) => { if (dragging) { e.preventDefault(); setOver(pokemon._id); } }}
                                onDragLeave={() => setOver((o) => (o === pokemon._id ? null : o))}
                                onDrop={(e) => { e.preventDefault(); swap(dragging, pokemon._id); setDragging(null); setOver(null); }}
                                onDragEnd={() => { setDragging(null); setOver(null); }}
                                aria-pressed={selected === pokemon._id}
                                title={`${cap(pokemon.name)} · nivel ${pokemon.level} · ${pokemon.hp}/${pokemon.maxHp} PS`}
                                aria-label={`${cap(pokemon.name)}, nivel ${pokemon.level}, ${pokemon.hp} de ${pokemon.maxHp} PS${index === 0 ? ", sale a combatir" : ""}`}>
                                <Sprite pokemon={pokemon} alt="" loading="lazy" draggable={false} />
                                <span className="team-strip__level">{pokemon.level}</span>
                                {index === 0 && <span className="team-strip__lead" aria-hidden="true">1º</span>}
                                <span className={`team-strip__hp ${tone}`}><span style={{ width: `${ratio * 100}%` }} /></span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            {canReorder && (
                <p className="team-strip__hint muted small" role="status">
                    {selectedMon
                        ? <>Toca otro pokemon para cambiarlo de sitio con <strong>{cap(selectedMon.name)}</strong>.</>
                        : "Toca dos pokemon para cambiarlos de orden. El primero es el que sale a combatir."}
                </p>
            )}
        </>
    );
};

const Map = ({ onFinish }) => {
    const { isLogged, getUserRole, refreshUserData, user } = useContext(loggedInContext);
    const { misPokemons, setPokemons, getMisPokemons } = useContext(pokemonContext);
    const [swapError, setSwapError] = useState(null);
    const night = useNight();
    const unopened = Object.values(user?.packs || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);

    // Se cambia en pantalla al momento y se guarda; manda el orden que devuelve el servidor
    const handleSwap = async (a, b) => {
        const i = misPokemons.findIndex((p) => p._id === a);
        const j = misPokemons.findIndex((p) => p._id === b);
        if (i < 0 || j < 0) return;
        // Un pokemon debilitado no puede ir el primero (es el que sale a combatir)
        if ((i === 0 && misPokemons[j].hp === 0) || (j === 0 && misPokemons[i].hp === 0)) {
            setSwapError("Un pokemon debilitado no puede ir el primero: es el que sale a combatir.");
            return;
        }
        const next = [...misPokemons];
        [next[i], next[j]] = [next[j], next[i]];
        setPokemons(next);
        const res = await swapRequest(a, b);
        if (!res || res.error || !Array.isArray(res.pokemons)) {
            setSwapError(res?.error || "No se ha podido cambiar el orden");
            await getMisPokemons();
            return;
        }
        // El servidor devuelve los pokemon sin los movimientos cargados: solo se compara el orden
        const saved = res.pokemons.map((p) => String(p._id ?? p));
        if (saved.join() !== next.map((p) => p._id).join()) await getMisPokemons();
        setSwapError(null);
    };

    useEffect(() => {
        refreshUserData();
    }, []);

    if (!isLogged) {
        return (
            <section className="page map-page">
                <div className="panel welcome">
                    <img className="welcome__logo" src="/reactmon.png" alt="Reactmon" />
                    <p className="welcome__text">Captura, entrena y combate. Consigue todas las medallas y reta a otros entrenadores en el estadio.</p>
                    <button className="btn-primary welcome__cta" onClick={() => onFinish("login")}>
                        <LogIn size={20} aria-hidden="true" /> Entrar o crear cuenta
                    </button>
                </div>
            </section>
        );
    }

    const fainted = misPokemons.length > 0 && misPokemons.every((p) => p.hp === 0);
    return (
        <section className="page map-page">
            <PendingMoves />
            <EventsBanner />
            {!fainted && <VillainBanner zone={user?.zone} onFight={() => onFinish("villain")} />}
            {!fainted && <RivalBanner zone={user?.zone} onFight={() => onFinish("rival")} />}
            {!fainted && <LegendBanner zone={user?.zone} onApproach={() => onFinish("legendary")} />}

            {unopened > 0 && (
                <button type="button" className="packs-banner" onClick={() => onFinish("bag")}>
                    <PackageOpen size={20} aria-hidden="true" />
                    <span><strong>Tienes {unopened === 1 ? "un sobre" : `${unopened} sobres`} sin abrir</strong><small>Ábrelos en la mochila</small></span>
                </button>
            )}

            <article className="panel trainer-card">
                <div className="trainer-card__head">
                    <div>
                        <p className="muted trainer-card__label">Entrenador</p>
                        <h1 className="trainer-card__name">{user?.username}</h1>
                    </div>
                    <div className="trainer-card__facts">
                        <span className="chip" title="Pokémon distintos capturados">
                            <BookOpen size={14} aria-hidden="true" /> {user?.capturedPokemons?.length ?? 0}
                        </span>
                        <span className="chip" title="Nivel máximo de tus pokemon">Nv. máx. {user?.maxLevel ?? "-"}</span>
                    </div>
                </div>
                <TeamStrip team={misPokemons} onSwap={handleSwap} />
                {swapError && <p className="trainer-card__warning">{swapError}</p>}
                {night && <p className="trainer-card__night"><Moon size={15} aria-hidden="true" /> Es de noche: salen más pokemon fantasma y siniestro (y menos bicho) hasta las 7:00.</p>}
                {fainted && <p className="trainer-card__warning">Tu equipo está debilitado: pasa por el Centro Pokémon.</p>}
            </article>

            <nav className="action-grid" aria-label="Acciones principales">
                {MAIN_ACTIONS.map(({ state, label, hint, icon: Icon, tone }) => (
                    <button key={state} className={`action-tile tone-${tone}`} onClick={() => onFinish(state)} aria-label={label}>
                        <span className="action-tile__icon"><Icon size={26} aria-hidden="true" /></span>
                        <span className="action-tile__text">
                            <strong>{label}</strong>
                            <small>{hint}</small>
                        </span>
                    </button>
                ))}
            </nav>

            <MissionsPanel />

            <nav className="panel more-grid" aria-label="Más opciones">
                {MORE_ACTIONS.map(({ state, label, icon: Icon }) => (
                    <button key={state} className="more-tile btn-ghost" onClick={() => onFinish(state)} aria-label={label}>
                        <Icon size={22} aria-hidden="true" />
                        <span>{label}</span>
                    </button>
                ))}
                {getUserRole() === "admin" &&
                    <button className="more-tile btn-ghost" onClick={() => onFinish("admin")}>
                        <Settings size={22} aria-hidden="true" />
                        <span>Admin</span>
                    </button>
                }
            </nav>

            <div className="map-page__logout">
                <RestartGame onFinish={onFinish} />
                <Logout onFinish={onFinish} auto={false} />
            </div>
        </section>
    );
};

export default Map;

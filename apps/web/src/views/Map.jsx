import { useContext, useEffect } from "react";
import {
    Trees, Swords, Shield, HeartPulse, Users, Backpack, Store, BookOpen, Map as MapIcon,
    Trophy, Award, Settings, LogIn, Zap, Crown, Castle, ArrowLeftRight, Home,
} from "lucide-react";
import MissionsPanel from "./game/MissionsPanel";
import EventsBanner from "./game/EventsBanner";
import Logout from "../components/Logout";
import loggedInContext from "../context/loggedInContext";
import pokemonContext from "../context/pokemonContext";
import PendingMoves from "../components/pokemon/PendingMoves";
import "./Map.scss";

const MAIN_ACTIONS = [
    { state: "wild", label: "Buscar salvajes", hint: "Explora la hierba alta", icon: Trees, tone: "green" },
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

/** Equipo en miniatura con la vida de cada pokemon. */
const TeamStrip = ({ team }) => (
    <ul className="team-strip">
        {team.map((pokemon) => {
            const ratio = pokemon.maxHp ? pokemon.hp / pokemon.maxHp : 0;
            const tone = ratio > 0.5 ? "ok" : ratio > 0.2 ? "warn" : "low";
            const sprite = pokemon.sprites?.[pokemon.shiny ? "front_shiny" : "front_default"];
            return (
                <li key={pokemon._id} className={pokemon.hp === 0 ? "fainted" : ""} title={`${pokemon.name} · nivel ${pokemon.level} · ${pokemon.hp}/${pokemon.maxHp} PS`}>
                    <img src={sprite} alt={pokemon.name} loading="lazy" />
                    <span className="team-strip__level">{pokemon.level}</span>
                    <span className={`team-strip__hp ${tone}`}><span style={{ width: `${ratio * 100}%` }} /></span>
                </li>
            );
        })}
    </ul>
);

const Map = ({ onFinish }) => {
    const { isLogged, getUserRole, refreshUserData, user } = useContext(loggedInContext);
    const { misPokemons } = useContext(pokemonContext);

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
                <TeamStrip team={misPokemons} />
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
                <Logout onFinish={onFinish} auto={false} />
            </div>
        </section>
    );
};

export default Map;

import { useCallback, useContext, useEffect, useState } from "react";
import { Shirt, Tag,
    Trees, Swords, Shield, HeartPulse, Users, Backpack, Store, BookOpen, Map as MapIcon,
    Trophy, Award, Settings, LogIn, Zap, Crown, Castle, ArrowLeftRight, Home, Moon, PackageOpen,
    Gamepad2, PawPrint, Target, ChevronRight,
} from "lucide-react";
import MissionsPanel from "./game/MissionsPanel";
import RivalBanner from "./game/RivalBanner";
import VillainBanner from "./game/VillainBanner";
import LegendBanner from "./game/LegendBanner";
import RestartGame from "./game/RestartGame";
import EventsBanner from "./game/EventsBanner";
import ShopBanner from "./game/ShopBanner";
import MarketSalesBanner from "./game/MarketSalesBanner";
import TrainerSprite from "../components/trainer/TrainerSprite";
import { getUnseenSales, markSalesSeen } from "../utils/api/market";
import { getShop } from "../utils/api/game";
import { availableOffers, unseenOffers } from "../utils/shopSeen";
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

/** Pestaña "Pokémon": el equipo y lo que se hace con él. */
const POKEMON_ACTIONS = [
    { state: "list", label: "Equipo y PC", icon: Users },
    { state: "bag", label: "Mochila", icon: Backpack },
    { state: "shop", label: "Tienda", icon: Store },
    { state: "pokedex", label: "Pokédex", icon: BookOpen },
    { state: "daycare", label: "Guardería", icon: Home },
    { state: "trades", label: "Intercambios", icon: ArrowLeftRight },
    { state: "market", label: "Mercado", icon: Tag },
    { state: "wardrobe", label: "Armario", icon: Shirt },
];

/** Pestaña "Retos": competir y ver cómo vas. */
const CHALLENGE_ACTIONS = [
    { state: "league", label: "Liga", icon: Crown },
    { state: "tower", label: "Torre", icon: Castle },
    { state: "stadium", label: "Estadio", icon: Zap },
    { state: "badges", label: "Medallas", icon: Award },
    { state: "leaderboard", label: "Clasificación", icon: Trophy },
];

/** Pestañas de la pantalla principal (barra fija abajo, al alcance del pulgar). */
const TABS = [
    { key: "play", label: "Jugar", icon: Gamepad2 },
    { key: "pokemon", label: "Pokémon", icon: PawPrint },
    { key: "missions", label: "Misiones", icon: Target },
    { key: "challenges", label: "Retos", icon: Trophy },
];
const TAB_KEY = "reactmon.mapTab";
const savedTab = () => {
    const tab = sessionStorage.getItem(TAB_KEY);
    return TABS.some((t) => t.key === tab) ? tab : "play";
};

/** Rejilla de botones grandes (dos columnas en el móvil). */
const TileGrid = ({ actions, onFinish, label, badges = {} }) => (
    <nav className="tile-grid" aria-label={label}>
        {actions.map(({ state, label: text, icon: Icon }) => (
            <button key={state} className="tile" onClick={() => onFinish(state)}>
                <Icon size={24} aria-hidden="true" />
                <span>{text}</span>
                {badges[state] > 0 && <span className="tab-badge" aria-label={`${badges[state]} pendientes`}>{badges[state]}</span>}
            </button>
        ))}
    </nav>
);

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
    const [tab, setTabState] = useState(savedTab);
    const [claimable, setClaimable] = useState(0);
    const onClaimable = useCallback((n) => setClaimable(n), []);
    const setTab = (key) => {
        setTabState(key);
        sessionStorage.setItem(TAB_KEY, key);
        window.scrollTo({ top: 0 });
    };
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

    // Productos estrella de la tienda: se anuncian en "Jugar" y los no vistos se marcan en la Tienda
    const [offers, setOffers] = useState([]);
    useEffect(() => {
        if (!isLogged) return;
        getShop().then((catalog) => setOffers(availableOffers(catalog))).catch(() => { });
    }, [isLogged]);
    const freshOffers = unseenOffers(offers).length;

    // Ventas en el mercado que aún no he visto
    const [sales, setSales] = useState([]);
    useEffect(() => {
        if (!isLogged) return;
        getUnseenSales().then((list) => Array.isArray(list) && setSales(list)).catch(() => { });
    }, [isLogged]);
    const seeSales = (open) => {
        setSales([]);
        markSalesSeen();
        refreshUserData();
        if (open) onFinish("market");
    };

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
    const pendingMoves = misPokemons.filter((p) => p.pendingMoves?.length > 0).length;
    const tabBadges = { play: pendingMoves, pokemon: unopened + freshOffers, missions: claimable };
    // Las pestañas no se desmontan al cambiar (se ocultan): así no se pierde lo que estaban mostrando
    const panel = (key) => ({ id: `map-tab-${key}`, role: "tabpanel", "aria-labelledby": `map-tab-btn-${key}`, hidden: tab !== key, className: "map-tab" });
    return (
        <section className="page map-page">
            <div {...panel("play")}>
                <PendingMoves />
                <article className="panel trainer-card">
                    <div className="trainer-card__head">
                        {/* Tu aspecto: tocarlo abre el Armario */}
                        <button type="button" className="trainer-card__avatar" onClick={() => onFinish("wardrobe")}
                            title={user?.appearance ? "Tu aspecto (Armario)" : "Elige tu aspecto"} aria-label="Armario">
                            <TrainerSprite sprite={user?.appearance} size={72} />
                        </button>
                        <div className="trainer-card__who">
                            <p className="muted trainer-card__label">{user?.title ? `«${user.title}»` : "Entrenador"}</p>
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

                {!fainted && <VillainBanner zone={user?.zone} onFight={() => onFinish("villain")} />}
                {!fainted && <RivalBanner zone={user?.zone} onFight={() => onFinish("rival")} />}
                {!fainted && <LegendBanner zone={user?.zone} onApproach={() => onFinish("legendary")} />}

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
                {user && !user.appearance &&
                    <button type="button" className="shop-banner" onClick={() => onFinish("wardrobe")}>
                        <TrainerSprite sprite={null} size={44} />
                        <span className="shop-banner__text">
                            <small>Armario</small>
                            <strong>Elige el aspecto de tu entrenador</strong>
                            <small className="muted">Se verá en la clasificación, en el estadio y en tus combates</small>
                        </span>
                        <ChevronRight size={20} aria-hidden="true" />
                    </button>}
                <MarketSalesBanner sales={sales} onOpen={() => seeSales(true)} onDismiss={() => seeSales(false)} />
                <ShopBanner offers={offers} fresh={freshOffers} onOpen={() => onFinish("shop")} />
                <button className="zone-tile" onClick={() => onFinish("zone")}>
                    <MapIcon size={22} aria-hidden="true" />
                    <span><small>Estás en</small><strong>{user?.zone || "—"}</strong></span>
                    <span className="zone-tile__go">Viajar <ChevronRight size={18} aria-hidden="true" /></span>
                </button>
            </div>

            <div {...panel("pokemon")}>
                {unopened > 0 && (
                    <button type="button" className="packs-banner" onClick={() => onFinish("bag")}>
                        <PackageOpen size={20} aria-hidden="true" />
                        <span><strong>Tienes {unopened === 1 ? "un sobre" : `${unopened} sobres`} sin abrir</strong><small>Ábrelos en la mochila</small></span>
                    </button>
                )}
                <TileGrid actions={POKEMON_ACTIONS} onFinish={onFinish} label="Tus pokemon" badges={{ bag: unopened, shop: freshOffers, market: sales.length }} />
            </div>

            <div {...panel("missions")}>
                <EventsBanner />
                <MissionsPanel onClaimable={onClaimable} />
            </div>

            <div {...panel("challenges")}>
                <TileGrid actions={CHALLENGE_ACTIONS} onFinish={onFinish} label="Retos" />
                <section className="panel account-panel">
                    <h2>Cuenta</h2>
                    {getUserRole() === "admin" &&
                        <button className="btn-ghost" onClick={() => onFinish("admin")}>
                            <Settings size={20} aria-hidden="true" /> Panel de administración
                        </button>}
                    <div className="map-page__logout">
                        <RestartGame onFinish={onFinish} />
                        <Logout onFinish={onFinish} auto={false} />
                    </div>
                </section>
            </div>

            <nav className="map-tabs" role="tablist" aria-label="Secciones">
                {TABS.map(({ key, label, icon: Icon }) => (
                    <button key={key} id={`map-tab-btn-${key}`} role="tab" aria-selected={tab === key} aria-controls={`map-tab-${key}`}
                        className={"map-tabs__tab" + (tab === key ? " active" : "")} onClick={() => setTab(key)}>
                        <span className="map-tabs__icon">
                            <Icon size={22} aria-hidden="true" />
                            {tabBadges[key] > 0 && <span className="tab-badge">{tabBadges[key]}</span>}
                        </span>
                        <span>{label}</span>
                    </button>
                ))}
            </nav>
        </section>
    );
};

export default Map;

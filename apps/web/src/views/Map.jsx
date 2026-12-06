import { useContext, useEffect, useState } from "react";
import { Shirt, Tag, Compass, UserRound, Bell, Lock, Check,
    Trees, Swords, Shield, HeartPulse, Users, Backpack, Store, BookOpen,
    Trophy, Award, Settings, LogIn, Zap, Crown, Castle, ArrowLeftRight, Home, Moon, PackageOpen,
    PawPrint, Target, ChevronRight, Sparkles, Coins,
} from "lucide-react";
import RestartGame from "./game/RestartGame";
import StoryCard from "./game/StoryCard";
import { getMissions } from "../utils/api/game";
import { getZones } from "../utils/fetchPokemons";
import { zoneArt } from "../utils/zoneArt";
import TrainerSprite from "../components/trainer/TrainerSprite";
import { getUnseenSales, markSalesSeen } from "../utils/api/market";
import { getDomains, markDomainNewsSeen } from "../utils/api/domain";
import { getShop } from "../utils/api/game";
import { availableOffers, unseenOffers } from "../utils/shopSeen";
import Logout from "../components/Logout";
import loggedInContext from "../context/loggedInContext";
import pokemonContext from "../context/pokemonContext";
import "./Map.scss";
import Sprite from "../components/pokemon/Sprite";
import { useNight } from "../utils/zoneArt";
import { cap } from "../utils/battleEvents";
import { swapPokemons as swapRequest } from "../utils/fetchPokemons";

/** Pestaña "Pokémon": todo lo que es de tus pokemon. */
const POKEMON_ACTIONS = [
    { state: "list", label: "Equipo y PC", icon: Users },
    { state: "pokedex", label: "Pokédex", icon: BookOpen },
    { state: "daycare", label: "Guardería", icon: Home },
];

/** Pestaña "Objetos": la mochila y todo lo que se compra y se vende. */
const ITEM_ACTIONS = [
    { state: "bag", label: "Mochila", icon: Backpack },
    { state: "shop", label: "Tienda", icon: Store },
    { state: "market", label: "Mercado", icon: Tag },
    { state: "wardrobe", label: "Armario", icon: Shirt },
];

/** Retos (en la pestaña "Entrenador"): medirte con otros, relacionarte y ver cómo vas. */
const CHALLENGE_ACTIONS = [
    { state: "league", label: "Liga", icon: Crown },
    { state: "tower", label: "Torre", icon: Castle },
    { state: "stadium", label: "Estadio", icon: Zap },
    { state: "trades", label: "Intercambios", icon: ArrowLeftRight },
    { state: "leaderboard", label: "Clasificación", icon: Trophy },
    { state: "badges", label: "Medallas", icon: Award },
];

/**
 * Pestañas de la pantalla principal (barra fija abajo, al alcance del pulgar). Las tres primeras son lo
 * de cada día; "Entrenador" junta el perfil, los retos y la cuenta, que se usan menos.
 */
const TABS = [
    { key: "adventure", label: "Aventura", icon: Compass },
    { key: "pokemon", label: "Pokémon", icon: PawPrint },
    { key: "items", label: "Objetos", icon: Backpack },
    { key: "trainer", label: "Entrenador", icon: UserRound },
];
const TAB_KEY = "reactmon.mapTab";
const savedTab = () => {
    const tab = sessionStorage.getItem(TAB_KEY);
    return TABS.some((t) => t.key === tab) ? tab : "adventure";
};

/**
 * Rejilla de botones grandes (dos columnas en el móvil). `thumb`: abajo del todo, junto a la barra de
 * pestañas (donde llega el pulgar), con tres columnas si son tres.
 */
const TileGrid = ({ actions, onFinish, label, badges = {}, thumb = false }) => (
    <nav className={"tile-grid" + (thumb ? " thumb" : "")} aria-label={label} style={thumb ? { "--cols": actions.length === 3 ? 3 : 2 } : undefined}>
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

/** Una línea de la lista de novedades: icono, texto y a dónde lleva. */
const NewsRow = ({ icon: Icon, children, onClick }) => (
    <li>
        <button type="button" className="news-row" onClick={onClick}>
            <Icon size={18} aria-hidden="true" />
            <span>{children}</span>
            <ChevronRight size={18} aria-hidden="true" />
        </button>
    </li>
);

const Map = ({ onFinish }) => {
    const { isLogged, getUserRole, refreshUserData, user } = useContext(loggedInContext);
    const { misPokemons, setPokemons, getMisPokemons } = useContext(pokemonContext);
    const [swapError, setSwapError] = useState(null);
    const [tab, setTabState] = useState(savedTab);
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

    // Productos estrella de la tienda: se avisan en Novedades y los no vistos se marcan en la Tienda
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
    const seeSales = () => {
        setSales([]);
        markSalesSeen();
        refreshUserData();
        onFinish("market");
    };

    // Dominio de gimnasios: quién defiende cada uno y lo que ha pasado en los míos (ver GymDomain.jsx)
    const [domains, setDomains] = useState(null);
    useEffect(() => {
        if (!isLogged) return;
        getDomains().then((res) => !res?.error && setDomains(res)).catch(() => { });
    }, [isLogged, user?.zone]);
    const seeDomainNews = (to = null) => {
        setDomains((d) => (d ? { ...d, unread: 0 } : d));
        markDomainNewsSeen();
        refreshUserData();
        if (to) onFinish(to);
    };

    // Misiones de hoy (resumen: hechas y por cobrar)
    const [missions, setMissions] = useState(null);
    useEffect(() => {
        if (!isLogged) return;
        getMissions().then((res) => !res?.error && setMissions(res.missions || [])).catch(() => { });
    }, [isLogged]);

    // La zona en la que está (imagen, gimnasio) y lo que pasa en ella (Equipo Ocaso, rival...)
    const [zone, setZone] = useState(null);
    useEffect(() => {
        if (!isLogged || !user?.zone) return;
        getZones().then((list) => Array.isArray(list) && setZone(list.find((z) => z.name === user.zone) || null));
    }, [isLogged, user?.zone]);
    const [story, setStory] = useState(null);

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
    const claimable = (missions || []).filter((m) => m.done).length;
    // Guardería (formato nuevo con huecos o el antiguo de uno solo) y huevos
    const daycareCount = Array.isArray(user?.daycare?.slots) ? user.daycare.slots.length : user?.daycare?.pokemon ? 1 : 0;
    const eggs = user?.eggs?.length || 0;

    // Estado del gimnasio de la zona, para verlo sin entrar
    const gym = zone?.gym || null;
    const hasBadge = gym && (user?.badges || []).some((b) => String(b.gym) === String(gym._id));
    const gymClosed = Boolean(story?.villain?.active?.blocksGym);
    // Dominio del gimnasio de la zona (solo interesa con la medalla)
    const gymDomain = gym && hasBadge ? domains?.gyms?.find((g) => String(g.gym) === String(gym._id)) : null;
    const domainStatus = !gymDomain ? null : gymDomain.status === "mine" ? "Lo defiendes" : gymDomain.status === "free" ? "Libre" : gymDomain.status === "held" ? `De ${gymDomain.holder}` : null;
    const gymStatus = !gym ? "Sin gimnasio" : gymClosed ? "Cerrado" : domainStatus || (hasBadge ? "Revancha" : `Nivel ${gym.maxLevel}`);
    // Noticias del dominio sin leer: a quién han echado y cuántos retos han defendido
    const domainNews = (domains?.news || []).slice(0, domains?.unread || 0);
    const kicked = domainNews.filter((n) => n.type === "lost").slice(0, 2);
    const defended = domainNews.filter((n) => n.type === "defended");
    const defendedMoney = defended.reduce((sum, n) => sum + (n.money || 0), 0);
    const wonStakes = defended.filter((n) => n.pokemon);
    const art = zone ? zoneArt(zone, night) : null;

    // Novedades: lo pequeño que antes eran avisos sueltos
    const news = [
        !user?.appearance && { key: "skin", icon: Shirt, text: "Elige el aspecto de tu entrenador", to: () => onFinish("wardrobe") },
        pendingMoves > 0 && { key: "moves", icon: Sparkles, text: pendingMoves === 1 ? "Un pokemon quiere aprender un movimiento" : `${pendingMoves} pokemon quieren aprender movimientos`, to: () => onFinish("list") },
        unopened > 0 && { key: "packs", icon: PackageOpen, text: unopened === 1 ? "Tienes un sobre sin abrir" : `Tienes ${unopened} sobres sin abrir`, to: () => onFinish("bag") },
        sales.length > 0 && { key: "sales", icon: Coins, text: sales.length === 1 ? `Has vendido a ${cap(sales[0].name)} por ${sales[0].earned} monedas` : `Has vendido ${sales.length} pokemon en el mercado`, to: seeSales },
        ...kicked.map((n, i) => ({ key: `domain-lost-${i}`, icon: Crown, text: `${n.by} te ha echado del ${n.gymName}${n.pokemon ? ` y se ha llevado a ${cap(n.pokemon)}` : ""}`, to: () => seeDomainNews() })),
        defended.length > 0 && { key: "domain-defended", icon: Shield, text: `Tus defensores han ganado ${defended.length === 1 ? "un reto" : `${defended.length} retos`}${defendedMoney ? ` (+${defendedMoney} monedas)` : ""}${wonStakes.length ? `; has ganado a ${wonStakes.map((n) => cap(n.pokemon)).join(", ")}` : ""}`, to: () => seeDomainNews() },
        gymDomain?.status === "free" && { key: "domain-free", icon: Crown, text: `Nadie defiende el ${gym.name}: déjalo defendido`, to: () => onFinish("gym") },
        freshOffers > 0 && { key: "offers", icon: Store, text: freshOffers === 1 ? "Hay un producto estrella nuevo en la tienda" : `Hay ${freshOffers} productos estrella nuevos en la tienda`, to: () => onFinish("shop") },
    ].filter(Boolean);

    const tabBadges = {
        adventure: news.length + claimable,
        items: unopened + freshOffers + sales.length,
        trainer: user?.appearance ? 0 : 1,
    };
    // Las pestañas no se desmontan al cambiar (se ocultan): así no se pierde lo que estaban mostrando
    const panel = (key) => ({ id: `map-tab-${key}`, role: "tabpanel", "aria-labelledby": `map-tab-btn-${key}`, hidden: tab !== key, className: "map-tab" });
    return (
        <section className="page map-page">
            <div {...panel("adventure")} className="map-tab adventure-tab">
                {/* La zona en la que estás: su imagen, viajar y lo que se puede hacer en ella */}
                <article className={"zone-hero" + (art?.filter ? " dim" : "")} style={art?.src ? { backgroundImage: `url("${art.src}")` } : undefined}>
                    <header className="zone-hero__head">
                        <span>
                            <small>{night ? <><Moon size={13} aria-hidden="true" /> De noche</> : "Estás en"}</small>
                            <strong>{user?.zone || "—"}</strong>
                        </span>
                        <button type="button" className="zone-hero__travel" onClick={() => onFinish("zone")}>Viajar <ChevronRight size={16} aria-hidden="true" /></button>
                    </header>
                    <button type="button" className="zone-hero__explore" onClick={() => onFinish("explore")} disabled={fainted}>
                        <Trees size={28} aria-hidden="true" /> Explorar
                    </button>
                    <nav className="zone-hero__actions" aria-label="Qué hacer aquí">
                        <button type="button" onClick={() => onFinish("trainer")} disabled={fainted}><Swords size={20} aria-hidden="true" /><span>Entrenador</span></button>
                        <button type="button" onClick={() => onFinish("gym")} disabled={!gym || fainted} className={gymClosed ? "closed" : hasBadge ? "done" : ""}>
                            {gymClosed ? <Lock size={20} aria-hidden="true" /> : hasBadge ? <Check size={20} aria-hidden="true" /> : <Shield size={20} aria-hidden="true" />}
                            <span>Gimnasio</span><small>{gymStatus}</small>
                        </button>
                        <button type="button" onClick={() => onFinish("heal")} className={fainted ? "urgent" : ""}><HeartPulse size={20} aria-hidden="true" /><span>Centro</span></button>
                    </nav>
                    {fainted && <p className="zone-hero__warning">Tu equipo está debilitado: pasa por el Centro Pokémon.</p>}
                </article>

                {!fainted && <StoryCard zone={user?.zone} onFight={onFinish} onStory={setStory} />}

                <article className="panel team-panel">
                    <header className="team-panel__head">
                        <strong>Tu equipo</strong>
                        <button type="button" className="btn-ghost" onClick={() => onFinish("list")}>Equipo y PC <ChevronRight size={16} aria-hidden="true" /></button>
                    </header>
                    <TeamStrip team={misPokemons} onSwap={handleSwap} />
                    {swapError && <p className="trainer-card__warning">{swapError}</p>}
                </article>

                <section className="panel news-panel">
                    <ul className="news-list">
                        <NewsRow icon={Target} onClick={() => onFinish("missions")}>
                            Misiones de hoy {missions ? <strong>{missions.filter((m) => m.done).length}/{missions.length}</strong> : null}
                            {claimable > 0 && <span className="tab-badge inline">{claimable} por cobrar</span>}
                        </NewsRow>
                        {news.map((n) => <NewsRow key={n.key} icon={n.icon} onClick={n.to}>{n.text}</NewsRow>)}
                    </ul>
                    {news.length === 0 && <p className="muted small news-empty"><Bell size={14} aria-hidden="true" /> Sin novedades</p>}
                </section>
            </div>

            <div {...panel("pokemon")} className="map-tab thumb-tab">
                {/* Resumen arriba; los botones, abajo (al alcance del pulgar) */}
                <section className="panel tab-summary">
                    <h2>Tus pokemon</h2>
                    <ul className="summary-list">
                        <li><BookOpen size={18} aria-hidden="true" /> Pokédex <strong>{user?.capturedPokemons?.length ?? 0}</strong> capturados · {user?.seenPokemons?.length ?? 0} vistos</li>
                        <li><Users size={18} aria-hidden="true" /> Equipo <strong>{misPokemons.length}/6</strong>{user?.pc ? <> · PC <strong>{user.pc.used}/{user.pc.capacity}</strong></> : null}</li>
                        <li><Home size={18} aria-hidden="true" /> Guardería <strong>{daycareCount}</strong> pokemon · {eggs} {eggs === 1 ? "huevo" : "huevos"}</li>
                        {pendingMoves > 0 && <li className="summary-list__alert"><Sparkles size={18} aria-hidden="true" /> {pendingMoves === 1 ? "Un pokemon quiere aprender un movimiento" : `${pendingMoves} pokemon quieren aprender movimientos`}</li>}
                    </ul>
                </section>
                <TileGrid thumb actions={POKEMON_ACTIONS} onFinish={onFinish} label="Tus pokemon" badges={{ list: pendingMoves }} />
            </div>

            <div {...panel("items")} className="map-tab thumb-tab">
                <section className="panel tab-summary">
                    <h2>Objetos</h2>
                    <ul className="summary-list">
                        <li><Coins size={18} aria-hidden="true" /> Dinero <strong>{(user?.money ?? 0).toLocaleString("es-ES")}</strong></li>
                        {unopened > 0 && <li className="summary-list__alert"><PackageOpen size={18} aria-hidden="true" /> {unopened === 1 ? "Un sobre sin abrir" : `${unopened} sobres sin abrir`}</li>}
                        {freshOffers > 0 && <li className="summary-list__alert"><Store size={18} aria-hidden="true" /> {freshOffers === 1 ? "Un producto estrella nuevo" : `${freshOffers} productos estrella nuevos`}</li>}
                        {sales.length > 0 && <li className="summary-list__alert"><Tag size={18} aria-hidden="true" /> {sales.length === 1 ? "Has vendido un pokemon en el mercado" : `Has vendido ${sales.length} pokemon en el mercado`}</li>}
                        {!user?.appearance && <li className="summary-list__alert"><Shirt size={18} aria-hidden="true" /> Elige tu aspecto en el Armario</li>}
                    </ul>
                </section>
                <TileGrid thumb actions={ITEM_ACTIONS} onFinish={onFinish} label="Objetos" badges={{ bag: unopened, shop: freshOffers, market: sales.length, wardrobe: user?.appearance ? 0 : 1 }} />
            </div>

            <div {...panel("trainer")} className="map-tab trainer-tab">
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
                    </div>
                    <ul className="profile-facts">
                        <li><Award size={16} aria-hidden="true" /> <strong>{user?.badges?.length ?? 0}</strong> medallas</li>
                        <li><BookOpen size={16} aria-hidden="true" /> <strong>{user?.capturedPokemons?.length ?? 0}</strong> especies</li>
                        <li><Zap size={16} aria-hidden="true" /> Nivel máximo <strong>{user?.maxLevel ?? "-"}</strong></li>
                        <li><Crown size={16} aria-hidden="true" /> <strong>{user?.championships ?? 0}</strong> Ligas</li>
                        <li><Castle size={16} aria-hidden="true" /> Récord de la Torre <strong>{user?.towerRecord ?? 0}</strong></li>
                    </ul>
                </article>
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

import { useContext, useEffect, useState } from "react";
import { Shirt, Bell, Lock, Check,
    Trees, Swords, Shield, HeartPulse, Store, BookOpen,
    Trophy, Award, Settings, LogIn, Zap, Crown, Castle, ArrowLeftRight, Moon, PackageOpen,
    Target, ChevronRight, Sparkles, Coins, BookMarked, Camera,
} from "lucide-react";
import RestartGame from "./game/RestartGame";
import StoryCard from "./game/StoryCard";
import CompanionCard from "../components/companion/CompanionCard";
import ZoneHappenings from "../components/zone/ZoneHappenings";
import { getMissions } from "../utils/api/game";
import { getJournal } from "../utils/api/journal";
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
import PokeSlot from "../components/pokemon/PokeSlot";
import { useNight } from "../utils/zoneArt";
import { cap } from "../utils/battleEvents";
import { swapPokemons as swapRequest } from "../utils/fetchPokemons";

/** Retos (en la pestaña "Entrenador"): medirte con otros, relacionarte y ver cómo vas. */
const CHALLENGE_ACTIONS = [
    { state: "league", label: "Liga", icon: Crown },
    { state: "tower", label: "Torre", icon: Castle },
    { state: "stadium", label: "Estadio", icon: Zap },
    { state: "trades", label: "Intercambios", icon: ArrowLeftRight },
    { state: "leaderboard", label: "Clasificación", icon: Trophy },
    { state: "badges", label: "Medallas", icon: Award },
];

/** Rejilla de botones grandes (dos columnas en el móvil, tres en pantallas anchas). */
const TileGrid = ({ actions, onFinish, label, badges = {} }) => (
    <nav className="tile-grid" aria-label={label}>
        {actions.map(({ state, label: text, icon: Icon }) => (
            <button key={state} className="tile game-tile" onClick={() => onFinish(state)}>
                <span className="game-tile__icon"><Icon size={22} aria-hidden="true" /></span>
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
                    const state = [selected === pokemon._id ? "selected" : selected ? "target" : "", over === pokemon._id && dragging !== pokemon._id && "drop"].filter(Boolean).join(" ");
                    return (
                        <li key={pokemon._id}>
                            <PokeSlot pokemon={pokemon} variant="team" lead={index === 0} state={state}
                                disabled={!canReorder}
                                onClick={() => tap(pokemon._id)}
                                drag={{
                                    draggable: canReorder && !busy,
                                    onDragStart: (e) => { setDragging(pokemon._id); setSelected(null); e.dataTransfer.effectAllowed = "move"; },
                                    onDragOver: (e) => { if (dragging) { e.preventDefault(); setOver(pokemon._id); } },
                                    onDragLeave: () => setOver((o) => (o === pokemon._id ? null : o)),
                                    onDrop: (e) => { e.preventDefault(); swap(dragging, pokemon._id); setDragging(null); setOver(null); },
                                    onDragEnd: () => { setDragging(null); setOver(null); },
                                    "aria-pressed": selected === pokemon._id,
                                }}
                                title={`${cap(pokemon.name)} · nivel ${pokemon.level} · ${pokemon.hp}/${pokemon.maxHp} PS`}
                                label={`${cap(pokemon.name)}, nivel ${pokemon.level}, ${pokemon.hp} de ${pokemon.maxHp} PS${index === 0 ? ", sale a combatir" : ""}`} />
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

/**
 * Pantalla principal: las pestañas Aventura y Entrenador de la barra de abajo (la elige App: `mapTab`).
 * onBadges: avisa a App de lo pendiente que solo se sabe aquí (novedades, productos nuevos, ventas).
 */
const Map = ({ onFinish, mapTab = "adventure", onBadges }) => {
    const { isLogged, getUserRole, refreshUserData, user } = useContext(loggedInContext);
    const { misPokemons, setPokemons, getMisPokemons } = useContext(pokemonContext);
    const [swapError, setSwapError] = useState(null);
    const tab = mapTab === "trainer" ? "trainer" : "adventure";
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
    }, [refreshUserData]);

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

    // Diario: cartas sin leer y rumores por comprobar (al ganar medallas o Ligas pueden llegar cartas)
    const [journal, setJournal] = useState(null);
    useEffect(() => {
        if (!isLogged) return;
        getJournal().then((res) => !res?.error && setJournal(res)).catch(() => { });
    }, [isLogged, user?.badges?.length, user?.championships, user?.region]);
    const unreadMail = journal?.unread || 0;
    const newPages = journal?.newPages || 0;

    // La zona en la que está (imagen, gimnasio) y lo que pasa en ella (Equipo Ocaso, rival...)
    const [zone, setZone] = useState(null);
    useEffect(() => {
        if (!isLogged || !user?.zone) return;
        getZones().then((list) => Array.isArray(list) && setZone(list.find((z) => z.name === user.zone) || null));
    }, [isLogged, user?.zone]);
    const [story, setStory] = useState(null);

    const fainted = misPokemons.length > 0 && misPokemons.every((p) => p.hp === 0);
    const pendingMoves = misPokemons.filter((p) => p.pendingMoves?.length > 0).length;
    const claimable = (missions || []).filter((m) => m.done).length;

    // Estado del gimnasio de la zona, para verlo sin entrar
    const gym = zone?.gym || null;
    const hasBadge = gym && (user?.badges || []).some((b) => String(b.gym) === String(gym._id));
    const gymClosed = Boolean(story?.villain?.active?.blocksGym);
    // Dominio del gimnasio de la zona (solo interesa con la medalla)
    const gymDomain = gym && hasBadge ? domains?.gyms?.find((g) => String(g.gym) === String(gym._id)) : null;
    const domainStatus = !gymDomain ? null : gymDomain.status === "mine" ? "Lo defiendes" : gymDomain.status === "free" ? "Libre" : gymDomain.status === "held" ? `De ${gymDomain.holder}` : null;
    const gymStatus = !gym ? "Sin gimnasio" : gymClosed ? "Cerrado" : domainStatus || (hasBadge ? "Revancha" : `Nivel ${gym.level ?? gym.maxLevel}`);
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

    // Lo pendiente que solo se sabe aquí, para las pestañas y los segmentos (lo demás lo calcula App)
    const adventureBadge = news.length + claimable + unreadMail + newPages;
    useEffect(() => {
        onBadges?.({ adventure: adventureBadge, shop: freshOffers, market: sales.length });
    }, [adventureBadge, freshOffers, sales.length]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!isLogged) {
        return (
            <section className="page map-page">
                <div className="panel welcome">
                    <img className="welcome__logo" src="/reactmon.png" alt="Reactmon" />
                    <p className="welcome__text">Captura, entrena y combate. Consigue todas las medallas y reta a otros entrenadores en el estadio.</p>
                    {/* Lo que se hace en el juego, con las mismas fichas que dentro */}
                    <ul className="welcome__features">
                        <li className="game-tile capture"><span className="game-tile__icon"><Trees size={20} aria-hidden="true" /></span>Explora y captura</li>
                        <li className="game-tile gyms"><span className="game-tile__icon"><Shield size={20} aria-hidden="true" /></span>Gana medallas</li>
                        <li className="game-tile pvp"><span className="game-tile__icon"><Swords size={20} aria-hidden="true" /></span>Reta a otros</li>
                    </ul>
                    <button className="btn-primary welcome__cta" onClick={() => onFinish("login")}>
                        <LogIn size={20} aria-hidden="true" /> Entrar o crear cuenta
                    </button>
                </div>
            </section>
        );
    }

    // Las pestañas no se desmontan al cambiar (se ocultan): así no se pierde lo que estaban mostrando
    const panel = (key) => ({ id: `map-tab-${key}`, hidden: tab !== key, className: "map-tab" });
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
                        <button type="button" className="game-tile trainer" onClick={() => onFinish("trainer")} disabled={fainted}>
                            <span className="game-tile__icon"><Swords size={20} aria-hidden="true" /></span><span>Entrenador</span>
                        </button>
                        <button type="button" onClick={() => onFinish("gym")} disabled={!gym || fainted} className={"game-tile gym " + (gymClosed ? "closed" : hasBadge ? "done" : "")}>
                            <span className="game-tile__icon">{gymClosed ? <Lock size={20} aria-hidden="true" /> : hasBadge ? <Check size={20} aria-hidden="true" /> : <Shield size={20} aria-hidden="true" />}</span>
                            <span>Gimnasio</span><small>{gymStatus}</small>
                        </button>
                        <button type="button" onClick={() => onFinish("heal")} className={"game-tile heal " + (fainted ? "urgent" : "")}>
                            <span className="game-tile__icon"><HeartPulse size={20} aria-hidden="true" /></span><span>Centro</span>
                        </button>
                    </nav>
                    {fainted && <p className="zone-hero__warning">Tu equipo está debilitado: pasa por el Centro Pokémon.</p>}
                </article>

                {/* Tu compañero y lo que comenta (cambia con la zona, la hora y cómo está el equipo) */}
                {misPokemons.length > 0 &&
                    <CompanionCard refresh={`${user?.zone}|${user?.companion}|${night}|${misPokemons.map((p) => p.hp).join(",")}`} onChoose={() => onFinish("list")} />}

                {!fainted && <StoryCard zone={user?.zone} onFight={onFinish} onStory={setStory} />}

                {/* Encargos y secreto de la zona (sin combates) */}
                {misPokemons.length > 0 && <ZoneHappenings refresh={`${user?.zone}|${misPokemons.map((p) => p._id).join(",")}|${user?.badges?.length}`} onFish={() => onFinish("fishing")} />}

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
                        <NewsRow icon={BookMarked} onClick={() => onFinish("journal")}>
                            Diario
                            {unreadMail > 0
                                ? <span className="tab-badge inline">{unreadMail === 1 ? "1 carta nueva" : `${unreadMail} cartas nuevas`}</span>
                                : newPages > 0 ? <span className="tab-badge inline">{newPages === 1 ? "1 página nueva" : `${newPages} páginas nuevas`}</span>
                                : journal?.pendingRumors > 0 && <small className="muted"> · {journal.pendingRumors} rumor{journal.pendingRumors === 1 ? "" : "es"} por comprobar</small>}
                        </NewsRow>
                        <NewsRow icon={Camera} onClick={() => onFinish("album")}>Álbum y concurso de fotos</NewsRow>
                        {news.map((n) => <NewsRow key={n.key} icon={n.icon} onClick={n.to}>{n.text}</NewsRow>)}
                    </ul>
                    {news.length === 0 && <p className="muted small news-empty"><Bell size={14} aria-hidden="true" /> Sin novedades</p>}
                </section>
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

        </section>
    );
};

export default Map;

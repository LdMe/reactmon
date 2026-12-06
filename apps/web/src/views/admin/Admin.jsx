import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { LayoutDashboard, Users, Map as MapIcon, Settings, ShieldCheck, Target, Coins, ChevronLeft } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import adminApi from "../../utils/api/admin";
import { AdminContext } from "./adminUtils";
import { Toast } from "./ui";
import AdminDashboard from "./AdminDashboard";
import AdminUsers from "./AdminUsers";
import AdminZones from "./AdminZones";
import AdminGyms from "./AdminGyms";
import AdminSettings from "./AdminSettings";
import AdminEvents from "./AdminEvents";
import AdminShop from "./AdminShop";
import AdminMissions from "./AdminMissions";
import AdminPacks from "./AdminPacks";
import AdminMarket from "./AdminMarket";
import AdminEconomy from "./AdminEconomy";
import AdminStyle from "./AdminStyle";
import AdminTrainerTypes from "./AdminTrainerTypes";
import "./Admin.scss";

/**
 * Secciones del panel, cada una con sus pestañas (2-4: caben sin deslizar). En el móvil se entra por la
 * portada (tarjetas con las pestañas de cada sección a un toque); en el ordenador, barra lateral.
 */
const SECTIONS = [
    { key: "home", label: "Inicio", icon: LayoutDashboard, hint: "Resumen y avisos", tabs: [["dashboard", "Resumen"]] },
    { key: "players", label: "Jugadores", icon: Users, hint: "Cuentas, equipos y progreso", tabs: [["users", "Jugadores"]] },
    { key: "world", label: "Mundo", icon: MapIcon, hint: "Zonas, gimnasios y entrenadores", tabs: [["zones", "Zonas"], ["gyms", "Gimnasios y Liga"], ["lines", "Entrenadores"]] },
    { key: "economy", label: "Economía", icon: Coins, hint: "Resumen, tienda, mercado, estilo y precios", tabs: [["economy", "Resumen económico"], ["shop", "Tienda"], ["market", "Mercado"], ["style", "Estilo"], ["prices", "Precios"]] },
    { key: "activities", label: "Actividades", icon: Target, hint: "Misiones, sobres y eventos", tabs: [["missions", "Misiones"], ["packs", "Sobres"], ["events", "Eventos"]] },
    { key: "settings", label: "Ajustes", icon: Settings, hint: "Jugadores nuevos y progresión", tabs: [["settings", "Jugadores nuevos"], ["progression", "Progresión"]] },
];
const sectionOf = (tab) => SECTIONS.find((s) => s.tabs.some(([key]) => key === tab)) || null;
const TAB_KEY = "reactmon.adminTab";


// Datos que usan varias secciones (selectores de especies, zonas, objetos...)
const LOADERS = {
    species: adminApi.species,
    habitats: adminApi.habitats,
    types: adminApi.types,
    catalog: adminApi.catalog,
    items: adminApi.items,
    zones: adminApi.zones,
    gyms: adminApi.gyms,
    settings: adminApi.settings,
};

/** Panel de administración del juego. */
const AdminView = ({ onFinish }) => {
    const { getUserRole } = useContext(loggedInContext);
    // Pestaña abierta (null = portada con las secciones); se recuerda al volver al panel
    const [tab, setTabState] = useState(() => {
        try {
            const saved = sessionStorage.getItem(TAB_KEY);
            return saved && sectionOf(saved) ? saved : null;
        } catch { return null; }
    });
    // Alto de la barra fija (migas + pestañas): las listas de debajo se fijan justo bajo ella
    const barRef = useRef(null);
    useEffect(() => {
        const bar = barRef.current;
        if (!bar || typeof ResizeObserver === "undefined") return undefined;
        const root = document.documentElement;
        const observer = new ResizeObserver(() => root.style.setProperty("--admin-bar-h", `${bar.offsetHeight}px`));
        observer.observe(bar);
        return () => { observer.disconnect(); root.style.removeProperty("--admin-bar-h"); };
    }, [tab]);
    const setTab = useCallback((next) => {
        setTabState(next);
        try { if (next) sessionStorage.setItem(TAB_KEY, next); else sessionStorage.removeItem(TAB_KEY); } catch { /* sin almacenamiento */ }
    }, []);
    // Elemento a abrir al cambiar de pestaña (p. ej. desde un aviso del resumen)
    const [focus, setFocus] = useState(null);
    const [data, setData] = useState({});
    const [toast, setToast] = useState(null);
    const toastTimer = useRef(null);
    const onFinishRef = useRef(onFinish);
    onFinishRef.current = onFinish;

    const notify = useCallback((text, type = "ok") => {
        clearTimeout(toastTimer.current);
        setToast({ text, type, id: Date.now() });
        toastTimer.current = setTimeout(() => setToast(null), type === "error" ? 6000 : 3000);
    }, []);

    const reload = useCallback(async (...keys) => {
        const entries = await Promise.all(keys.map(async (key) => [key, await LOADERS[key]()]));
        const failed = entries.find(([, value]) => value?.error);
        if (failed) {
            if (failed[1].status === 401 || failed[1].status === 403) onFinishRef.current("login");
            else notify(failed[1].error, "error");
        }
        setData((current) => ({ ...current, ...Object.fromEntries(entries.filter(([, value]) => !value?.error)) }));
    }, [notify]);

    // El contexto crea funciones nuevas en cada render: se lee el rol una sola vez al entrar
    const isAdmin = useRef(getUserRole() === "admin");
    useEffect(() => {
        if (!isAdmin.current) {
            onFinishRef.current("login");
            return;
        }
        reload(...Object.keys(LOADERS));
    }, [reload]);

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    const goTo = useCallback((nextTab, id = null) => {
        setFocus(id ? { tab: nextTab, id } : null);
        setTab(nextTab);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }, [setTab]);

    const context = useMemo(() => ({ notify, data, reload, goTo }), [notify, data, reload, goTo]);
    const focusId = focus?.tab === tab ? focus.id : null;
    const section = sectionOf(tab);

    return (
        <AdminContext.Provider value={context}>
            <section className="page admin">
                <div className="admin-layout">
                    {/* Ordenador: todas las secciones y pestañas a la vista */}
                    <nav className="admin-sidebar panel" aria-label="Secciones del panel">
                        <button type="button" className={"admin-sidebar__home" + (!tab ? " active" : "")} onClick={() => setTab(null)}>
                            <ShieldCheck size={18} aria-hidden="true" /> Panel
                        </button>
                        {SECTIONS.map((s) => (
                            <div key={s.key} className="admin-sidebar__group">
                                <span className="admin-sidebar__title"><s.icon size={16} aria-hidden="true" /> {s.label}</span>
                                {s.tabs.map(([key, label]) => (
                                    <button key={key} type="button" className={"admin-sidebar__tab" + (tab === key ? " active" : "")}
                                        onClick={() => goTo(key)} aria-current={tab === key ? "page" : undefined}>{label}</button>
                                ))}
                            </div>
                        ))}
                    </nav>

                    <div className="admin-main">
                        {!tab
                            ? <>
                                <header className="panel admin-head">
                                    <ShieldCheck size={32} className="admin-head__icon" aria-hidden="true" />
                                    <div>
                                        <h1>Panel de administración</h1>
                                        <p className="muted">Elige una sección. Cada una tiene sus pestañas a un toque.</p>
                                    </div>
                                </header>
                                {/* Portada: una tarjeta por sección con sus pestañas directamente */}
                                <ul className="admin-sections">
                                    {SECTIONS.map((s) => (
                                        <li key={s.key} className="panel admin-section-card">
                                            <button type="button" className="admin-section-card__head" onClick={() => goTo(s.tabs[0][0])}>
                                                <s.icon size={26} aria-hidden="true" />
                                                <span><strong>{s.label}</strong><small className="muted">{s.hint}</small></span>
                                            </button>
                                            {s.tabs.length > 1 &&
                                                <div className="admin-section-card__tabs">
                                                    {s.tabs.map(([key, label]) => <button key={key} type="button" className="btn-ghost" onClick={() => goTo(key)}>{label}</button>)}
                                                </div>}
                                        </li>
                                    ))}
                                </ul>
                            </>
                            : <>
                                {/* Dónde estás y las pestañas de la sección (caben sin deslizar), fijos arriba */}
                                <div className="admin-bar" ref={barRef}>
                                <div className="admin-crumbs">
                                    <button type="button" className="btn-ghost admin-crumbs__back" onClick={() => setTab(null)} aria-label="Volver a las secciones">
                                        <ChevronLeft size={18} aria-hidden="true" /> Panel
                                    </button>
                                    <span className="admin-crumbs__section">{section && <section.icon size={16} aria-hidden="true" />} {section?.label}</span>
                                </div>
                                {section?.tabs.length > 1 &&
                                    <nav className="admin-tabs" aria-label={section.label}>
                                        {section.tabs.map(([key, label]) => (
                                            <button key={key} type="button" className={"admin-tab" + (tab === key ? " active" : "")}
                                                onClick={() => goTo(key)} aria-current={tab === key ? "page" : undefined}>{label}</button>
                                        ))}
                                    </nav>}
                                </div>

                                {tab === "dashboard" && <AdminDashboard />}
                                {tab === "users" && <AdminUsers focusId={focusId} />}
                                {tab === "zones" && <AdminZones focusId={focusId} />}
                                {tab === "gyms" && <AdminGyms focusId={focusId} />}
                                {tab === "lines" && <AdminTrainerTypes />}
                                {tab === "shop" && <AdminShop />}
                                {tab === "market" && <AdminMarket />}
                                {tab === "economy" && <AdminEconomy />}
                                {tab === "style" && <AdminStyle />}
                                {tab === "prices" && <AdminSettings part="prices" />}
                                {tab === "missions" && <AdminMissions />}
                                {tab === "packs" && <AdminPacks />}
                                {tab === "events" && <AdminEvents />}
                                {tab === "settings" && <AdminSettings part="players" />}
                                {tab === "progression" && <AdminSettings part="progression" />}
                            </>}
                    </div>
                </div>

                <Toast toast={toast} />
                <section className="pokemon-buttons button-footer">
                    <button onClick={() => onFinish("map")}>Volver al mapa</button>
                </section>
            </section>
        </AdminContext.Provider>
    );
};

export default AdminView;

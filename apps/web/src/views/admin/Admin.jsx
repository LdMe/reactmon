import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { LayoutDashboard, Users, Map as MapIcon, Shield, Settings, ShieldCheck, PartyPopper, Store, Target, PackageOpen, Tag, Shirt, MessageSquareQuote } from "lucide-react";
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
import AdminStyle from "./AdminStyle";
import AdminTrainerTypes from "./AdminTrainerTypes";
import "./Admin.scss";

const TABS = [
    { key: "dashboard", label: "Resumen", icon: LayoutDashboard },
    { key: "users", label: "Jugadores", icon: Users },
    { key: "zones", label: "Zonas", icon: MapIcon },
    { key: "gyms", label: "Gimnasios", icon: Shield },
    { key: "events", label: "Eventos", icon: PartyPopper },
    { key: "missions", label: "Misiones", icon: Target },
    { key: "packs", label: "Sobres", icon: PackageOpen },
    { key: "shop", label: "Tienda", icon: Store },
    { key: "market", label: "Mercado", icon: Tag },
    { key: "style", label: "Estilo", icon: Shirt },
    { key: "lines", label: "Frases", icon: MessageSquareQuote },
    { key: "settings", label: "Ajustes", icon: Settings },
];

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
    const [tab, setTab] = useState("dashboard");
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
    }, []);

    const context = useMemo(() => ({ notify, data, reload, goTo }), [notify, data, reload, goTo]);
    const focusId = focus?.tab === tab ? focus.id : null;

    return (
        <AdminContext.Provider value={context}>
            <section className="page admin">
                <header className="panel admin-head">
                    <ShieldCheck size={32} className="admin-head__icon" aria-hidden="true" />
                    <div>
                        <h1>Panel de administración</h1>
                        <p className="muted">Jugadores, zonas, gimnasios y ajustes del juego.</p>
                    </div>
                </header>

                <nav className="admin-tabs" aria-label="Secciones">
                    {TABS.map(({ key, label, icon: Icon }) => (
                        <button key={key} type="button" className={"admin-tab" + (tab === key ? " active" : "")}
                            onClick={() => goTo(key)} aria-current={tab === key ? "page" : undefined}>
                            <Icon size={18} aria-hidden="true" /> <span>{label}</span>
                        </button>
                    ))}
                </nav>

                {tab === "dashboard" && <AdminDashboard />}
                {tab === "users" && <AdminUsers focusId={focusId} />}
                {tab === "zones" && <AdminZones focusId={focusId} />}
                {tab === "gyms" && <AdminGyms focusId={focusId} />}
                {tab === "events" && <AdminEvents />}
                {tab === "missions" && <AdminMissions />}
                {tab === "packs" && <AdminPacks />}
                {tab === "shop" && <AdminShop />}
                {tab === "market" && <AdminMarket />}
                {tab === "style" && <AdminStyle />}
                {tab === "lines" && <AdminTrainerTypes />}
                {tab === "settings" && <AdminSettings />}

                <Toast toast={toast} />
                <section className="pokemon-buttons button-footer">
                    <button onClick={() => onFinish("map")}>Volver al mapa</button>
                </section>
            </section>
        </AdminContext.Provider>
    );
};

export default AdminView;

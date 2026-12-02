import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CircleAlert, Info, Users, Swords, Award, Map as MapIcon, Trash2, RefreshCw, CheckCircle2, Sparkles, BookOpen } from "lucide-react";
import adminApi from "../../utils/api/admin";
import { useAction, useAdmin } from "./adminUtils";

const WARNING_ICONS = { error: CircleAlert, warn: AlertTriangle, info: Info };
const SECTION_LABELS = { zones: "Ir a zonas", gyms: "Ver gimnasio", settings: "Ir a ajustes" };

const StatTile = ({ icon: Icon, label, value, detail, tone }) => (
    <article className={"panel stat-tile " + (tone || "")}>
        <span className="stat-tile__icon"><Icon size={22} aria-hidden="true" /></span>
        <div>
            <span className="stat-tile__label">{label}</span>
            <strong className="stat-tile__value">{value}</strong>
            {detail && <small className="muted">{detail}</small>}
        </div>
    </article>
);

/** Resumen: cifras del juego, avisos de configuración y limpieza de datos. */
const AdminDashboard = () => {
    const { goTo, notify } = useAdmin();
    const [stats, setStats] = useState(null);
    const [maintenance, setMaintenance] = useState(null);
    const [run, busy] = useAction();

    const load = useCallback(async () => {
        const [s, m] = await Promise.all([adminApi.stats(), adminApi.maintenance()]);
        if (!s.error) setStats(s);
        if (!m.error) setMaintenance(m);
    }, []);

    useEffect(() => { load(); }, [load]);

    const handleCleanup = async () => {
        const result = await run(adminApi.cleanup());
        if (!result) return;
        setMaintenance(result);
        load();
        const { deletedPokemons, closedBattles } = result;
        const done = deletedPokemons + closedBattles === 0
            ? "No había nada que limpiar."
            : `Limpieza hecha: ${deletedPokemons} pokemon y ${closedBattles} combates caducados.`;
        notify(done);
    };

    if (!stats) {
        return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;
    }

    const errors = stats.warnings.filter((w) => w.level !== "info");
    const infos = stats.warnings.filter((w) => w.level === "info");

    return (
        <div className="admin-dashboard">
            <section className="stat-grid">
                <StatTile icon={Users} label="Jugadores" value={stats.users.total}
                    detail={`${stats.users.connected} conectados · ${stats.users.activeWeek} esta semana`} tone="blue" />
                <StatTile icon={Sparkles} label="Pokémon en equipos y PC" value={stats.pokemons.owned}
                    detail={`${stats.pokemons.captured} capturas en las Pokédex de los jugadores`} tone="green" />
                <StatTile icon={Award} label="Medallas conseguidas" value={stats.badges}
                    detail={`${stats.battles.gymWins} victorias en gimnasios`} tone="yellow" />
                <StatTile icon={Swords} label="Combates" value={stats.battles.active}
                    detail={`en curso · ${stats.battles.wild} salvajes, ${stats.battles.trainer} entrenadores, ${stats.battles.gym} gimnasio, ${stats.battles.pvp} PvP`} tone="red" />
                <StatTile icon={MapIcon} label="Mundo" value={`${stats.zones} zonas`} detail={`${stats.gyms} gimnasios`} tone="navy" />
            </section>

            {stats.species && (
                <section className="panel">
                    <div className="admin-section-head">
                        <h2><BookOpen size={20} aria-hidden="true" /> Especies</h2>
                        <span className="chip">{stats.species.downloaded} de {stats.species.max} descargadas</span>
                    </div>
                    <ul className="generation-list">
                        {stats.species.generations.map((g) => (
                            <li key={g.number} className={g.enabled ? "" : "off"}>
                                <strong>{g.label}</strong>
                                <span className="generation-list__bar" aria-hidden="true">
                                    <span style={{ width: `${(100 * g.downloaded) / g.total}%` }} />
                                </span>
                                <small className="muted">
                                    {!g.enabled ? "Desactivada (MAX_POKEMON)"
                                        : `${g.downloaded}/${g.total} · ${g.zones === 0 ? "en ninguna zona" : g.zones === 1 ? "en 1 zona" : `en ${g.zones} zonas`}`}
                                </small>
                            </li>
                        ))}
                    </ul>
                    <p className="muted small">
                        Las especies salen en las zonas que tengan marcada su generación (Zonas › Generaciones) y en la Pokédex de cada jugador cuando las ve.
                    </p>
                </section>
            )}

            <section className="panel">
                <div className="admin-section-head">
                    <h2>Estado de la configuración</h2>
                    <button type="button" className="btn-ghost" onClick={load} aria-label="Actualizar"><RefreshCw size={16} aria-hidden="true" /> Actualizar</button>
                </div>
                {errors.length === 0 && (
                    <p className="admin-ok"><CheckCircle2 size={18} aria-hidden="true" /> Todo listo: las zonas tienen pokemon y los gimnasios se pueden jugar.</p>
                )}
                <ul className="warning-list">
                    {[...errors, ...infos].map((warning, i) => {
                        const Icon = WARNING_ICONS[warning.level];
                        return (
                            <li key={i} className={"warning " + warning.level}>
                                <Icon size={18} aria-hidden="true" />
                                <span>{warning.text}</span>
                                {SECTION_LABELS[warning.section] &&
                                    <button type="button" className="btn-ghost" onClick={() => goTo(warning.section, warning.id)}>
                                        {SECTION_LABELS[warning.section]}
                                    </button>}
                            </li>
                        );
                    })}
                </ul>
            </section>

            {maintenance && (
                <section className="panel">
                    <h2>Mantenimiento</h2>
                    <p className="muted">
                        Los rivales de cada combate se borran al terminar. Si un combate se cortó (cierre del servidor, versiones antiguas),
                        pueden quedar pokemon sueltos y combates caducados sin cerrar.
                    </p>
                    <div className="maintenance-row">
                        <span className="chip">{maintenance.orphans} pokemon sueltos</span>
                        <span className="chip">{maintenance.expiredBattles} combates caducados</span>
                        <span className="chip">{maintenance.finishedBattles} combates terminados (se borran solos tras un día)</span>
                    </div>
                    <button type="button" className="btn-primary" onClick={handleCleanup} disabled={busy || (maintenance.orphans + maintenance.expiredBattles === 0)}>
                        <Trash2 size={16} aria-hidden="true" /> Limpiar
                    </button>
                </section>
            )}
        </div>
    );
};

export default AdminDashboard;

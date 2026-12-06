import { useEffect, useState } from "react";
import { Coins, TrendingUp, TrendingDown, Users, RefreshCw } from "lucide-react";
import adminApi from "../../utils/api/admin";

const RANGES = [[7, "7 días"], [30, "30 días"], [90, "90 días"]];
const fmt = (n) => Math.round(n || 0).toLocaleString("es-ES");
const dayLabel = (key) => { const [, m, d] = key.split("-"); return `${Number(d)}/${Number(m)}`; };

/** Barras diarias: ganado (azul) frente a gastado (ámbar), con el detalle al pasar por encima. */
const DailyChart = ({ series }) => {
    const max = Math.max(1, ...series.map((d) => Math.max(d.earned, d.spent)));
    const [hover, setHover] = useState(null);
    const shown = hover ?? series.length - 1;
    const day = series[shown];
    const step = Math.max(1, Math.ceil(series.length / 8));
    return (
        <figure className="eco-chart">
            <div className="eco-chart__head">
                <div className="eco-legend" aria-hidden="true">
                    <span><i className="eco-dot eco-dot--earned" /> Generado</span>
                    <span><i className="eco-dot eco-dot--spent" /> Gastado</span>
                </div>
                {day && <p className="eco-chart__readout">{dayLabel(day.day)}: <strong>+{fmt(day.earned)}</strong> / <strong>−{fmt(day.spent)}</strong> · {day.players} jugadores</p>}
            </div>
            <div className="eco-bars" role="img" aria-label="Dinero generado y gastado cada día" onMouseLeave={() => setHover(null)}>
                {series.map((d, i) => (
                    <div key={d.day} className={"eco-bars__day" + (i === shown ? " active" : "")} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}
                        title={`${dayLabel(d.day)}: +${fmt(d.earned)} / −${fmt(d.spent)}`}>
                        <div className="eco-bars__pair">
                            <span className="eco-bar eco-bar--earned" style={{ height: `${(d.earned / max) * 100}%` }} />
                            <span className="eco-bar eco-bar--spent" style={{ height: `${(d.spent / max) * 100}%` }} />
                        </div>
                        <span className="eco-bars__label">{i % step === 0 || i === series.length - 1 ? dayLabel(d.day) : ""}</span>
                    </div>
                ))}
            </div>
            <figcaption className="muted small">Máximo diario: {fmt(max)} monedas.</figcaption>
        </figure>
    );
};

const Stat = ({ icon: Icon, label, value, hint }) => (
    <div className="eco-stat">
        <span className="eco-stat__label"><Icon size={16} aria-hidden="true" /> {label}</span>
        <strong className="eco-stat__value">{value}</strong>
        {hint && <span className="muted small">{hint}</span>}
    </div>
);

/** Economía: cuánto dinero se genera y se gasta, de dónde sale, a dónde va y quién lo tiene. */
const AdminEconomy = () => {
    const [days, setDays] = useState(30);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const load = () => {
        setError(null);
        adminApi.economy(days).then((res) => (res?.totals ? setData(res) : setError(res?.error || "No se ha podido cargar")));
    };
    useEffect(load, [days]);

    if (error) return <section className="panel admin-form"><p className="error">{error}</p></section>;
    if (!data) return <section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>;
    const { totals, supply, sources, players, richest, series } = data;
    const maxSource = Math.max(1, ...sources.map((s) => Math.max(s.earned, s.spent)));

    return (
        <div className="admin-settings eco">
            <section className="panel admin-form">
                <div className="eco-toolbar">
                    <h2><Coins size={20} aria-hidden="true" /> Resumen económico</h2>
                    <div className="eco-range" role="group" aria-label="Periodo">
                        {RANGES.map(([n, label]) => (
                            <button key={n} type="button" className={days === n ? "active" : ""} aria-pressed={days === n} onClick={() => setDays(n)}>{label}</button>
                        ))}
                        <button type="button" onClick={load} aria-label="Actualizar"><RefreshCw size={16} aria-hidden="true" /></button>
                    </div>
                </div>
                <div className="eco-stats">
                    <Stat icon={TrendingUp} label="Generado" value={fmt(totals.earned)} hint={`en ${data.days} días`} />
                    <Stat icon={TrendingDown} label="Gastado" value={fmt(totals.spent)} hint={totals.earned ? `${Math.round((totals.spent / totals.earned) * 100)} % de lo generado` : null} />
                    <Stat icon={Coins} label="Balance" value={(totals.net >= 0 ? "+" : "−") + fmt(Math.abs(totals.net))} hint={totals.net > 0 ? "entra más de lo que sale (inflación)" : "sale más de lo que entra"} />
                    <Stat icon={Users} label="En circulación" value={fmt(supply.total)} hint={`${supply.users} jugadores · media ${fmt(supply.average)} · mediana ${fmt(supply.median)}`} />
                </div>
                <p className="muted small">Jugadores con movimientos en el periodo: {totals.activePlayers}. Los datos se apuntan desde que existe el libro de cuentas; lo anterior no aparece.</p>
                <DailyChart series={series} />
            </section>

            <section className="panel admin-form">
                <h2>Por origen</h2>
                {sources.length === 0 ? <p className="muted">Todavía no hay movimientos.</p> : (
                    <div className="table-scroll">
                        <table className="prize-table eco-sources">
                            <thead><tr><th>Origen</th><th>Generado</th><th>Gastado</th><th aria-hidden="true" /></tr></thead>
                            <tbody>
                                {sources.map((s) => (
                                    <tr key={s.key}>
                                        <td>{s.label}</td>
                                        <td>{s.earned ? fmt(s.earned) : "—"}</td>
                                        <td>{s.spent ? fmt(s.spent) : "—"}</td>
                                        <td className="eco-sources__bars" aria-hidden="true">
                                            {s.earned > 0 && <span className="eco-hbar eco-bar--earned" style={{ width: `${(s.earned / maxSource) * 100}%` }} />}
                                            {s.spent > 0 && <span className="eco-hbar eco-bar--spent" style={{ width: `${(s.spent / maxSource) * 100}%` }} />}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section className="panel admin-form">
                <h2>Jugadores en el periodo</h2>
                {players.length === 0 ? <p className="muted">Nadie ha ganado ni gastado nada.</p> : (
                    <div className="table-scroll">
                        <table className="prize-table">
                            <thead><tr><th>Jugador</th><th>Generado</th><th>Gastado</th><th>Balance</th><th>Tiene</th><th>Días</th><th>Sobre todo de</th></tr></thead>
                            <tbody>
                                {players.map((p) => (
                                    <tr key={p.id}>
                                        <td>{p.username}</td>
                                        <td>{fmt(p.earned)}</td>
                                        <td>{fmt(p.spent)}</td>
                                        <td>{p.net >= 0 ? "+" : "−"}{fmt(Math.abs(p.net))}</td>
                                        <td>{fmt(p.money)}</td>
                                        <td>{p.activeDays}</td>
                                        <td>{p.topSource || "—"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section className="panel admin-form">
                <h2>Los que más tienen</h2>
                <ol className="eco-richest">
                    {richest.map((u) => <li key={u.id}><span>{u.username}</span><strong>{fmt(u.money)}</strong></li>)}
                </ol>
            </section>

            <section className="panel admin-form">
                <h2>Día a día</h2>
                <div className="table-scroll">
                    <table className="prize-table">
                        <thead><tr><th>Día</th><th>Generado</th><th>Gastado</th><th>Jugadores</th></tr></thead>
                        <tbody>
                            {[...series].reverse().map((d) => <tr key={d.day}><td>{dayLabel(d.day)}</td><td>{fmt(d.earned)}</td><td>{fmt(d.spent)}</td><td>{d.players}</td></tr>)}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
};

export default AdminEconomy;

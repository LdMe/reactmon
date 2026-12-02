import { useCallback, useContext, useEffect, useState } from "react";
import loggedInContext from "../../context/loggedInContext";
import { Award, Coins, Gift, HeartPulse, RotateCcw, Save, ShieldCheck, Swords, Trash2, Users, X } from "lucide-react";
import adminApi from "../../utils/api/admin";
import Modal from "../../components/modal/Modal";
import ItemIcon from "../game/ItemIcon";
import { STATUS_NAMES } from "../../utils/battleEvents";
import { useAction, useAdmin, timeAgo, speciesLabel } from "./adminUtils";
import { ConfirmButton, EmptyDetail, Field, MasterDetail, NumberInput, SearchBox } from "./ui";
import SpeciesPicker from "./SpeciesPicker";
import Sprite from "../../components/pokemon/Sprite";

const FILTERS = [
    { key: "all", label: "Todos" },
    { key: "online", label: "Conectados" },
    { key: "admin", label: "Admins" },
    { key: "ironman", label: "Iron Man" },
];

const matches = (user, filter) =>
    filter === "all"
    || (filter === "online" && user.isConnected)
    || (filter === "admin" && user.role === "admin")
    || (filter === "ironman" && user.ironMan);

const MiniPokemon = ({ pokemon, onRelease, busy }) => (
    <li className="mini-pokemon">
        <Sprite src={pokemon?.sprite || null} id={pokemon?.id} loading="lazy" />
        <span className="mini-pokemon__body">
            <strong>{speciesLabel(pokemon.name)}{pokemon.shiny ? " ✨" : ""}</strong>
            <small>
                Nv. {pokemon.level} · {pokemon.hp}/{pokemon.maxHp} PS
                {pokemon.status && <> · <span className={"status-badge " + pokemon.status}>{STATUS_NAMES[pokemon.status]?.short}</span></>}
            </small>
        </span>
        {onRelease && <ConfirmButton className="btn-ghost small" onConfirm={() => onRelease(pokemon)} disabled={busy} confirmText="¿Liberar?" icon={X}><span className="sr-only">Liberar</span></ConfirmButton>}
    </li>
);

const UserDetail = ({ id, me, onChanged, onDeleted }) => {
    const { data } = useAdmin();
    const { refreshUserData } = useContext(loggedInContext);
    const [user, setUser] = useState(null);
    const [form, setForm] = useState(null);
    const [items, setItems] = useState({});
    const [gift, setGift] = useState(null); // { level } mientras se elige especie
    const [run, busy] = useAction();

    const apply = useCallback((detail) => {
        setUser(detail);
        setForm({ role: detail.role, money: detail.money, maxLevel: detail.maxLevel, zone: detail.zone, ironMan: detail.ironMan });
        setItems(detail.items || {});
    }, []);

    useEffect(() => {
        setUser(null);
        adminApi.user(id).then((detail) => !detail.error && apply(detail));
    }, [id, apply]);

    const act = async (promise, okText) => {
        const detail = await run(promise, okText);
        if (detail) {
            apply(detail);
            onChanged();
            // Si el admin se edita a sí mismo, la cabecera (dinero, medallas...) se actualiza
            if (detail.username === me) refreshUserData();
        }
        return detail;
    };

    if (!user || !form) return <div className="panel admin-empty"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></div>;

    const isMe = user.username === me;
    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
    const catalog = data.items || [];

    return (
        <div className="admin-detail">
            <section className="panel user-head">
                <span className="user-avatar" aria-hidden="true">{user.username.charAt(0).toUpperCase()}</span>
                <div>
                    <h2>{user.username} {isMe && <span className="chip">tú</span>}</h2>
                    <div className="chip-row">
                        <span className={"chip " + (user.isConnected ? "online" : "")}>{user.isConnected ? "Conectado" : `Última vez ${timeAgo(user.lastLogin)}`}</span>
                        {user.role === "admin" && <span className="chip admin-chip"><ShieldCheck size={13} aria-hidden="true" /> Admin</span>}
                        {user.ironMan && <span className="chip">Iron Man</span>}
                        {user.activeBattle && <span className="chip warn-chip"><Swords size={13} aria-hidden="true" /> En combate</span>}
                    </div>
                </div>
                <dl className="user-stats">
                    <div><dt>Jugado</dt><dd>{Math.round((user.activeTime || 0) / 60)} min</dd></div>
                    <div><dt>Sesiones</dt><dd>{user.loginCount || 0}</dd></div>
                    <div><dt>Capturados</dt><dd>{user.captured}</dd></div>
                    <div><dt>Medallas</dt><dd>{user.badges.length}</dd></div>
                </dl>
            </section>

            <form className="panel admin-form" onSubmit={(e) => { e.preventDefault(); act(adminApi.updateUser(user._id, form), "Cambios guardados"); }}>
                <h3>Progreso</h3>
                <div className="form-grid">
                    <Field label="Dinero"><NumberInput value={form.money} onChange={set("money")} min={0} max={9999999} /></Field>
                    <Field label="Nivel máximo" hint="Hasta dónde pueden subir sus pokemon"><NumberInput value={form.maxLevel} onChange={set("maxLevel")} min={1} max={100} /></Field>
                    <Field label="Zona actual">
                        <select value={form.zone} onChange={(e) => set("zone")(e.target.value)}>
                            {(data.zones || []).map((z) => <option key={z._id} value={z.name}>{z.name}</option>)}
                        </select>
                    </Field>
                    <Field label="Rol" hint={isMe ? "No puedes quitarte el rol a ti mismo" : undefined}>
                        <select value={form.role} onChange={(e) => set("role")(e.target.value)} disabled={isMe}>
                            <option value="user">Jugador</option>
                            <option value="admin">Administrador</option>
                        </select>
                    </Field>
                </div>
                <label className="check-row">
                    <input type="checkbox" checked={form.ironMan} onChange={(e) => set("ironMan")(e.target.checked)} />
                    Iron Man (si pierde un combate, empieza de cero)
                </label>
                <div className="form-actions"><button type="submit" className="btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar</button></div>
            </form>

            <section className="panel">
                <div className="admin-section-head">
                    <h3>Equipo <span className="chip">{user.team.length}/6</span></h3>
                    <div className="chip-row">
                        <button type="button" onClick={() => act(adminApi.healUser(user._id), "Equipo curado")} disabled={busy}>
                            <HeartPulse size={16} aria-hidden="true" /> Curar
                        </button>
                        <button type="button" onClick={() => setGift({ level: 5 })} disabled={busy}>
                            <Gift size={16} aria-hidden="true" /> Regalar pokemon
                        </button>
                    </div>
                </div>
                <ul className="mini-pokemon-list">
                    {user.team.map((p) => <MiniPokemon key={p._id} pokemon={p} busy={busy}
                        onRelease={user.team.length > 1 ? (pk) => act(adminApi.releasePokemon(user._id, pk._id), `${speciesLabel(pk.name)} liberado`) : null} />)}
                    {user.team.length === 0 && <li className="muted">Todavía no ha elegido inicial.</li>}
                </ul>
                {user.pc.length > 0 && (
                    <details className="picker-details">
                        <summary>PC ({user.pc.length})</summary>
                        <ul className="mini-pokemon-list">
                            {user.pc.map((p) => <MiniPokemon key={p._id} pokemon={p} busy={busy}
                                onRelease={(pk) => act(adminApi.releasePokemon(user._id, pk._id), `${speciesLabel(pk.name)} liberado`)} />)}
                        </ul>
                    </details>
                )}
            </section>

            <form className="panel" onSubmit={(e) => { e.preventDefault(); act(adminApi.updateUser(user._id, { items }), "Mochila guardada"); }}>
                <div className="admin-section-head">
                    <h3><Coins size={18} aria-hidden="true" /> Mochila</h3>
                    <button type="submit" disabled={busy}><Save size={16} aria-hidden="true" /> Guardar mochila</button>
                </div>
                <div className="bag-grid">
                    {catalog.map((item) => (
                        <label key={item.key} className="bag-item">
                            <span className={"item-icon kind-" + item.kind}><ItemIcon item={item} size={20} /></span>
                            <span>{item.name}</span>
                            <NumberInput value={items[item.key] || 0} min={0} max={99}
                                onChange={(n) => setItems((current) => ({ ...current, [item.key]: Math.max(0, Math.min(99, Number(n) || 0)) }))}
                                aria-label={`Cantidad de ${item.name}`} />
                        </label>
                    ))}
                </div>
            </form>

            <section className="panel">
                <h3><Award size={18} aria-hidden="true" /> Medallas</h3>
                {user.badges.length === 0 && <p className="muted">Ninguna todavía.</p>}
                <ul className="badge-admin-list">
                    {user.badges.map((badge) => (
                        <li key={badge._id}>
                            <span className="badge-dot" aria-hidden="true" />
                            <span><strong>{badge.name}</strong><small className="muted"> · {badge.zone || "zona desconocida"} · {badge.date ? new Date(badge.date).toLocaleDateString("es-ES") : ""}</small></span>
                            <ConfirmButton className="btn-ghost small" disabled={busy} confirmText="¿Quitar?"
                                onConfirm={() => act(adminApi.updateUser(user._id, { removeBadges: [badge._id] }), "Medalla quitada")}>Quitar</ConfirmButton>
                        </li>
                    ))}
                </ul>
            </section>

            <section className="panel danger-zone">
                <h3>Acciones</h3>
                <div className="danger-actions">
                    {user.activeBattle && (
                        <div>
                            <button type="button" onClick={() => act(adminApi.endBattle(user._id), "Combate cerrado")} disabled={busy}>
                                <Swords size={16} aria-hidden="true" /> Cerrar su combate
                            </button>
                            <small className="muted">Por si se ha quedado atascado. Cuenta como abandonado.</small>
                        </div>
                    )}
                    <div>
                        <ConfirmButton onConfirm={() => act(adminApi.resetUser(user._id), "Progreso reiniciado")} disabled={busy} icon={RotateCcw}
                            confirmText="Borra pokemon, medallas y mochila. ¿Seguro?">Reiniciar progreso</ConfirmButton>
                        <small className="muted">Vuelve a empezar: elegirá inicial de nuevo.</small>
                    </div>
                    {!isMe && (
                        <div>
                            <ConfirmButton onConfirm={async () => { if (await run(adminApi.deleteUser(user._id), "Cuenta borrada")) onDeleted(); }}
                                disabled={busy} icon={Trash2} confirmText={`Se borra ${user.username} para siempre. ¿Seguro?`}>Borrar cuenta</ConfirmButton>
                            <small className="muted">No se puede deshacer.</small>
                        </div>
                    )}
                </div>
            </section>

            {gift && (
                <Modal onClose={() => setGift(null)}>
                    <h3>Regalar un pokemon a {user.username}</h3>
                    <p className="muted small">Va al equipo si tiene sitio; si no, al PC.</p>
                    <Field label="Nivel">
                        <NumberInput value={gift.level} onChange={(level) => setGift({ level })} min={1} max={100} />
                    </Field>
                    <SpeciesPicker onPick={async (s) => {
                        const detail = await act(adminApi.giftPokemon(user._id, s.id, gift.level || 5), `${speciesLabel(s.name)} regalado`);
                        if (detail) setGift(null);
                    }} />
                </Modal>
            )}
        </div>
    );
};

/** Jugadores: buscador, filtros y ficha con todo lo editable. */
const AdminUsers = ({ focusId }) => {
    const [users, setUsers] = useState([]);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");
    const [selectedId, setSelectedId] = useState(focusId || null);
    const me = useContext(loggedInContext).getUserName();

    const load = useCallback(() => adminApi.users().then((list) => !list.error && setUsers(list)), []);
    useEffect(() => { load(); }, [load]);

    const visible = users.filter((u) => matches(u, filter) && u.username.toLowerCase().includes(search.trim().toLowerCase()));
    const online = users.filter((u) => u.isConnected).length;

    const list = (
        <div className="panel admin-list">
            <div className="admin-section-head">
                <h2>Jugadores <span className="chip">{users.length}</span></h2>
                <span className="chip online">{online} conectados</span>
            </div>
            <SearchBox value={search} onChange={setSearch} placeholder="Buscar jugador" />
            <div className="filter-chips" role="group" aria-label="Filtro">
                {FILTERS.map((f) => (
                    <button key={f.key} type="button" className={"chip-button" + (filter === f.key ? " active" : "")} onClick={() => setFilter(f.key)} aria-pressed={filter === f.key}>
                        {f.label}
                    </button>
                ))}
            </div>
            <ul>
                {visible.map((u) => (
                    <li key={u._id} className={"admin-row" + (u._id === selectedId ? " active" : "")}>
                        <button type="button" className="admin-row__main" onClick={() => setSelectedId(u._id)}>
                            <span className={"user-avatar small" + (u.isConnected ? " online" : "")} aria-hidden="true">{u.username.charAt(0).toUpperCase()}</span>
                            <span className="admin-row__text">
                                <strong>{u.username} {u.role === "admin" && <ShieldCheck size={13} aria-label="admin" />}</strong>
                                <small>Nv. máx. {u.maxLevel} · {u.badges} medallas · {u.team} en equipo · {u.isConnected ? "conectado" : timeAgo(u.lastLogin)}</small>
                            </span>
                        </button>
                    </li>
                ))}
                {visible.length === 0 && <li className="muted">Nadie con ese filtro.</li>}
            </ul>
        </div>
    );

    const detail = selectedId
        ? <UserDetail key={selectedId} id={selectedId} me={me} onChanged={load} onDeleted={() => { setSelectedId(null); load(); }} />
        : <EmptyDetail icon={Users} title="Elige un jugador" text="Puedes cambiar su dinero, nivel, zona y mochila, curar su equipo, regalarle pokemon o ayudarle si se queda atascado." />;

    return <MasterDetail list={list} detail={detail} selected={Boolean(selectedId)} onBack={() => setSelectedId(null)} backLabel="Todos los jugadores" />;
};

export default AdminUsers;

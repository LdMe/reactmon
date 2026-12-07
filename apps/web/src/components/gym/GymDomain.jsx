import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Crown, Swords, Coins, Shield, Lock, Clock, Dices, Undo2, Pencil, X } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import PokemonContext from "../../context/pokemonContext";
import ArenaSprite from "../combat/ArenaSprite";
import Type from "../types/Type";
import { cap } from "../../utils/battleEvents";
import { getDomain, placeDefenders, withdrawDefenders } from "../../utils/api/domain";
import "./GymDomain.css";
import { useConfirm } from "../feedback/Feedback";

const WHERE = { team: "Equipo", pc: "PC", gym: "Defendiendo" };
const hhmm = (date) => new Date(date).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const daysSince = (date) => Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 86400000));
const heldFor = (date) => {
    const days = daysSince(date);
    return days === 0 ? "desde hoy" : `desde hace ${days} día${days === 1 ? "" : "s"}`;
};

/** Pokemon pequeño con nivel, valor y marcas (apostado, favorito). */
const Mon = ({ pokemon, children, className = "" }) => (
    <div className={"domain-mon " + className}>
        <ArenaSprite pokemon={pokemon} alt={cap(pokemon.name)} boxClass="domain-mon__sprite" />
        <span className="domain-mon__name">{cap(pokemon.name)}{pokemon.shiny ? " ★" : ""}</span>
        <span className="domain-mon__meta">Nv. {pokemon.level} · <Coins size={12} aria-hidden="true" /> {pokemon.value}</span>
        {pokemon.staked && <span className="chip gold domain-mon__tag"><Dices size={12} aria-hidden="true" /> Apostado</span>}
        {children}
    </div>
);

/**
 * Formulario para dejar (o cambiar) defensores: hasta 3, del nivel máximo como mucho, al menos uno del
 * tipo del gimnasio (salvo la Liga); cuáles se apuestan y cómo luchan.
 */
const PlaceForm = ({ data, onDone, onCancel }) => {
    const current = data.status === "mine" ? data.defenders : [];
    const [picked, setPicked] = useState(current.map((p) => String(p._id)));
    const [stakes, setStakes] = useState(current.filter((p) => p.staked).map((p) => String(p._id)));
    const [personality, setPersonality] = useState(data.holder?.personality || "estratega");
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const { maxPokemons } = data.rules;
    const byId = useMemo(() => new Map(data.me.candidates.map((p) => [String(p._id), p])), [data]);
    const chosen = picked.map((id) => byId.get(id)).filter(Boolean);
    const types = data.gym.types;
    const needsType = !data.gym.league && types.length > 0;
    const allType = needsType && chosen.length > 0 && chosen.every((p) => p.ofType);
    const typeOk = !needsType || chosen.some((p) => p.ofType);
    const teamLeft = data.me.candidates.filter((p) => p.where === "team" && !picked.includes(String(p._id))).length;
    const reward = Math.round(data.rewards.base * (1 + data.rewards.perStake * stakes.length) * (allType ? data.rewards.typeBonus : 1));

    const toggle = (id) => {
        if (picked.includes(id)) {
            setPicked(picked.filter((x) => x !== id));
            setStakes(stakes.filter((x) => x !== id));
        } else if (picked.length < maxPokemons) {
            setPicked([...picked, id]);
        }
    };
    const toggleStake = (id) => setStakes(stakes.includes(id) ? stakes.filter((x) => x !== id) : [...stakes, id]);

    const submit = async () => {
        setBusy(true);
        setError(null);
        const res = await placeDefenders(data.gym._id, { pokemonIds: picked, stakes, personality });
        setBusy(false);
        if (res.error) setError(res.error);
        else onDone(res);
    };

    return (
        <div className="domain-form">
            <p className="muted small">
                Elige hasta {maxPokemons} de nivel {data.gym.maxLevel} como mucho
                {needsType ? <>, al menos uno de tipo {types.map((t) => <Type key={t} type={{ name: t }} />)}</> : null}.
                Mientras defienden no puedes usarlos. Si te echan, vuelven a casa y descansan {data.rules.restHours} h.
            </p>
            <ul className="domain-form__list">
                {data.me.candidates.map((p) => {
                    const id = String(p._id);
                    const on = picked.includes(id);
                    const disabled = Boolean(p.blocked) || (!on && picked.length >= maxPokemons);
                    return (
                        <li key={id} className={"domain-form__item" + (on ? " on" : "") + (p.blocked ? " blocked" : "")}>
                            <label>
                                <input type="checkbox" checked={on} disabled={disabled && !on} onChange={() => toggle(id)} />
                                <Mon pokemon={{ ...p, staked: false }}>
                                    <span className="domain-mon__where">{WHERE[p.where]}{p.ofType ? " · de su tipo" : ""}</span>
                                    {p.blocked && <span className="domain-mon__blocked">{p.blocked}</span>}
                                </Mon>
                            </label>
                            {on &&
                                <label className="domain-form__stake" title={p.favorite ? "Los favoritos no se pueden apostar" : "Quien te gane un reto apostado puede llevárselo"}>
                                    <input type="checkbox" checked={stakes.includes(id)} disabled={p.favorite} onChange={() => toggleStake(id)} />
                                    <Dices size={14} aria-hidden="true" /> Apostar
                                </label>}
                        </li>
                    );
                })}
            </ul>
            <label className="domain-form__personality">
                Cómo luchan
                <select value={personality} onChange={(e) => setPersonality(e.target.value)}>
                    {data.rules.personalities.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                </select>
            </label>
            <p className="domain-form__reward">
                <Coins size={16} aria-hidden="true" /> Por cada reto que defiendas: <strong>{reward}</strong> monedas
                (el doble si el reto es apostado), hasta {data.rewards.maxPaidDefenses} al día.
                {stakes.length > 0 && <> Cada pokemon apostado suma un {Math.round(data.rewards.perStake * 100)} %.</>}
                {allType && <> Todos de su tipo: +{Math.round((data.rewards.typeBonus - 1) * 100)} %.</>}
            </p>
            {!typeOk && <p className="toast error">Al menos uno tiene que ser del tipo del gimnasio.</p>}
            {teamLeft < 1 && chosen.length > 0 && <p className="toast error">Tienes que quedarte al menos un pokemon en el equipo.</p>}
            {error && <p className="toast error">{error}</p>}
            <div className="domain-actions">
                {onCancel && <button onClick={onCancel} disabled={busy}><X size={16} aria-hidden="true" /> Cancelar</button>}
                <button className="btn-primary" disabled={busy || chosen.length === 0 || !typeOk || teamLeft < 1} onClick={submit}>
                    <Shield size={16} aria-hidden="true" /> {data.status === "mine" && data.defenders.length ? "Guardar cambios" : "Defender el gimnasio"}
                </button>
            </div>
        </div>
    );
};

/** Elegir la apuesta: uno de los que apuesta el defensor y uno de tu equipo que valga al menos el 80 %. */
const StakeForm = ({ data, onChallenge, onCancel }) => {
    const confirm = useConfirm();
    const offered = data.defenders.filter((p) => p.staked);
    const [theirs, setTheirs] = useState(offered[0] ? String(offered[0]._id) : null);
    const [mine, setMine] = useState(null);
    const target = offered.find((p) => String(p._id) === theirs);
    const need = target ? Math.ceil(target.value * data.rules.stakeRatio) : 0;
    const mineMon = data.me.stakeCandidates.find((p) => String(p._id) === mine);
    const valid = target && mineMon && mineMon.value >= need;
    return (
        <div className="domain-form">
            <p className="muted small">
                Quien gane se lleva el pokemon del otro. El tuyo tiene que estar en tu equipo (luchará) y valer al menos
                el {Math.round(data.rules.stakeRatio * 100)} % del que pides. Los favoritos no se pueden apostar.
            </p>
            <p className="domain-form__label">Pides</p>
            <div className="domain-pick">
                {offered.map((p) => (
                    <button key={p._id} type="button" className={"domain-pick__item" + (theirs === String(p._id) ? " on" : "")} onClick={() => setTheirs(String(p._id))}>
                        <Mon pokemon={{ ...p, staked: false }} />
                    </button>
                ))}
            </div>
            <p className="domain-form__label">Te juegas {target && <span className="muted">(valor mínimo {need})</span>}</p>
            <div className="domain-pick">
                {data.me.stakeCandidates.map((p) => {
                    const short = target && p.value < need;
                    return (
                        <button key={p._id} type="button" disabled={short} title={short ? `Vale ${p.value}: necesitas ${need}` : undefined}
                            className={"domain-pick__item" + (mine === String(p._id) ? " on" : "")} onClick={() => setMine(String(p._id))}>
                            <Mon pokemon={p} />
                        </button>
                    );
                })}
            </div>
            {valid && <p className="domain-form__reward">Te juegas a <strong>{cap(mineMon.name)}</strong> (valor {mineMon.value}) por su <strong>{cap(target.name)}</strong> (valor {target.value}). Si ganas, además cobras {data.rewards.winStaked} monedas.</p>}
            <div className="domain-actions">
                <button onClick={onCancel}><X size={16} aria-hidden="true" /> Cancelar</button>
                <button className="btn-primary" disabled={!valid}
                    onClick={async () => (await confirm({ title: "¿Retar apostando?", message: `Te juegas a ${cap(mineMon.name)} por ${cap(target.name)}.`, note: "Quien gane se queda el pokemon del otro.", confirmLabel: "Retar", danger: true })) && onChallenge({ mine, theirs })}>
                    <Dices size={16} aria-hidden="true" /> Retar apostando
                </button>
            </div>
        </div>
    );
};

/**
 * Dominio del gimnasio: quién lo defiende y con qué pokemon, y lo que puede hacer el jugador
 * (ocuparlo si está libre, retar, retar apostando, o cambiar y retirar a sus defensores).
 * onChallenge(stake | null): empieza el reto (combate "domain").
 */
const GymDomain = ({ gymId, onChallenge }) => {
    const confirm = useConfirm();
    const { refreshUserData } = useContext(loggedInContext);
    const { getMisPokemons } = useContext(PokemonContext);
    const [data, setData] = useState(null);
    const [mode, setMode] = useState(null); // "place" | "stake" | null
    const [error, setError] = useState(null);

    const load = useCallback(() => getDomain(gymId).then((res) => {
        if (res.error) setError(res.error);
        else setData(res);
        return res;
    }), [gymId]);
    useEffect(() => { load(); }, [load]);

    const changed = async (res) => {
        setData(res);
        setMode(null);
        await Promise.all([refreshUserData(), getMisPokemons()]);
    };
    const withdraw = async () => {
        if (!(await confirm({ title: "¿Retirar a tus defensores?", message: "Vuelven a tu equipo (o al PC) y el gimnasio queda libre.", confirmLabel: "Retirar" }))) return;
        const res = await withdrawDefenders(gymId);
        if (res.error) setError(res.error);
        else changed(res);
    };

    if (error && !data) return <section className="panel domain-card"><p className="toast error">{error}</p></section>;
    if (!data) return null;
    const { status, holder, me } = data;
    const reservedForMe = status === "mine" && data.defenders.length === 0;
    const formOpen = mode === "place" || reservedForMe;

    return (
        <section className="panel domain-card" aria-labelledby="domain-title">
            <header className="domain-card__header">
                <span className="domain-card__icon"><Crown size={22} aria-hidden="true" /></span>
                <div>
                    <h2 id="domain-title">Dominio</h2>
                    <p className="muted small">Deja a tus pokemon defendiendo {data.gym.league ? "la Liga" : "el gimnasio"} y reta a quien lo defienda. Opcional.</p>
                </div>
            </header>

            {status === "free" && <p className="domain-card__status">Nadie defiende {data.gym.league ? "la Liga" : "este gimnasio"}. ¡Ocúpalo sin luchar!</p>}
            {status === "reserved" && <p className="domain-card__status"><Clock size={16} aria-hidden="true" /> <strong>{holder.username}</strong> acaba de ganarlo y está eligiendo defensores (hasta las {hhmm(holder.reservedUntil)}).</p>}
            {reservedForMe && <p className="domain-card__status mine"><Crown size={16} aria-hidden="true" /> ¡Lo has ganado! Tienes hasta las {hhmm(holder.reservedUntil)} para dejar a tus defensores.</p>}
            {(status === "held" || (status === "mine" && data.defenders.length > 0)) && (
                <>
                    <p className="domain-card__status">
                        {status === "mine" ? <>Lo defiendes tú</> : <>Lo defiende <strong>{holder.username}</strong></>} {heldFor(holder.since)}
                        {" · "}{holder.defenses} reto{holder.defenses === 1 ? "" : "s"} defendido{holder.defenses === 1 ? "" : "s"}
                        {holder.personalityLabel && <span className="chip">{holder.personalityLabel}</span>}
                    </p>
                    <div className="domain-team">
                        {data.defenders.map((p) => <Mon key={p._id} pokemon={p} />)}
                    </div>
                </>
            )}

            {status === "held" && mode !== "stake" && (
                <>
                    <p className="domain-card__reward"><Coins size={16} aria-hidden="true" /> Si le ganas: {data.rewards.win} monedas y el gimnasio{data.defenders.some((p) => p.staked) ? <>; apostando, {data.rewards.winStaked} y uno de sus pokemon</> : null}.</p>
                    {!me.eligible && <p className="domain-card__why"><Lock size={16} aria-hidden="true" /> {me.reason}</p>}
                    {me.eligible && !me.atGym && <p className="domain-card__why">Tienes que estar en {data.gym.league ? "la región" : "la zona"} para retarle.</p>}
                    {me.cooldownUntil && <p className="domain-card__why"><Clock size={16} aria-hidden="true" /> Podrás volver a retarle a las {hhmm(me.cooldownUntil)}.</p>}
                    {me.overCap.length > 0 && <p className="domain-card__why">Nivel máximo {data.gym.maxLevel}: deja en el PC a {me.overCap.map((p) => `${cap(p.name)} (Nv. ${p.level})`).join(", ")}.</p>}
                    {data.challenge && <p className="domain-card__why">Alguien le está retando ahora mismo.</p>}
                    <div className="domain-actions">
                        <button className="btn-primary" disabled={!me.canChallenge} onClick={() => onChallenge(null)}><Swords size={16} aria-hidden="true" /> Retar</button>
                        {data.defenders.some((p) => p.staked) &&
                            <button disabled={!me.canChallenge || me.stakeCandidates.length === 0} onClick={() => setMode("stake")}><Dices size={16} aria-hidden="true" /> Reto apostado</button>}
                    </div>
                </>
            )}
            {status === "held" && mode === "stake" && <StakeForm data={data} onChallenge={onChallenge} onCancel={() => setMode(null)} />}

            {status === "free" && !formOpen && (
                <>
                    {!me.eligible && <p className="domain-card__why"><Lock size={16} aria-hidden="true" /> {me.reason}</p>}
                    {me.eligible && !me.atGym && <p className="domain-card__why">Tienes que estar en {data.gym.league ? "la región" : "la zona"} para ocuparlo.</p>}
                    {me.eligible && me.held >= me.maxGyms && <p className="domain-card__why">Ya defiendes {me.maxGyms} gimnasios: deja alguno para ocupar otro.</p>}
                    <div className="domain-actions">
                        <button className="btn-primary" disabled={!me.canClaim || me.held >= me.maxGyms} onClick={() => setMode("place")}><Shield size={16} aria-hidden="true" /> Ocupar el gimnasio</button>
                    </div>
                </>
            )}
            {status === "mine" && data.defenders.length > 0 && !formOpen && (
                <div className="domain-actions">
                    <button onClick={() => setMode("place")} disabled={data.challenge}><Pencil size={16} aria-hidden="true" /> Cambiar defensores</button>
                    <button onClick={withdraw} disabled={data.challenge}><Undo2 size={16} aria-hidden="true" /> Retirarlos</button>
                </div>
            )}
            {formOpen && <PlaceForm data={data} onDone={changed} onCancel={reservedForMe ? null : () => setMode(null)} />}
            {error && data && <p className="toast error">{error}</p>}
        </section>
    );
};

export default GymDomain;

import { useContext, useEffect, useState } from "react";
import { MessageCircle, ScrollText, KeyRound, Check, Coins, Feather, Fish } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getHere, acceptErrand, advanceErrand, solveSecret } from "../../utils/api/journal";
import { claimRod } from "../../utils/api/fishing";
import TrainerSprite from "../trainer/TrainerSprite";
import Modal from "../modal/Modal";
import ItemIcon from "../../views/game/ItemIcon";
import { cap } from "../../utils/battleEvents";
import "./ZoneHappenings.css";

/** Premios conseguidos (dinero y objetos). */
const Rewards = ({ rewards }) => {
    if (!rewards || (!rewards.money && !rewards.items?.length)) return null;
    return (
        <ul className="happening-rewards">
            {rewards.money > 0 && <li className="chip"><Coins size={14} aria-hidden="true" /> {rewards.money}</li>}
            {rewards.items?.map((it) => <li key={it.item} className="chip"><ItemIcon item={{ key: it.item, icon: it.item }} size={16} /> {it.quantity} × {it.name}</li>)}
        </ul>
    );
};

/**
 * Lo que pasa en la zona fuera de los combates (ver errands.js y secrets.js en la API):
 * alguien que te pide un encargo, el paso de un encargo que toca hacer aquí y el secreto de la zona
 * (un sitio al que solo llegas con un pokemon de cierto tipo), y si se puede pescar (ver fishing.js).
 * `refresh`: cambia al cambiar de zona o de equipo. `onFish`: ir a pescar.
 */
const ZoneHappenings = ({ refresh, onFish }) => {
    const { refreshUserData } = useContext(loggedInContext);
    const [here, setHere] = useState(null);
    const [offer, setOffer] = useState(null); // encargo que te están pidiendo (ventana)
    const [result, setResult] = useState(null); // lo que ha pasado al hacer algo (ventana)
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getHere().then((res) => !cancelled && !res?.error && setHere(res)).catch(() => { });
        return () => { cancelled = true; };
    }, [refresh]);

    const run = async (request, onDone) => {
        setBusy(true);
        setError(null);
        const res = await request();
        setBusy(false);
        if (res?.error) return setError(res.error);
        // La caña del pescador solo devuelve la pesca; lo demás, todo lo de la zona
        setHere((h) => (res.offers ? res : { ...h, fishing: res.fishing }));
        onDone?.(res);
        refreshUserData();
    };

    if (!here) return null;
    const { offers = [], steps = [], secret = null, fishing = null } = here;
    if (offers.length === 0 && steps.length === 0 && !secret && !fishing) return null;

    return (
        <section className="panel zone-happenings" aria-label="Qué pasa por aquí">
            <ul>
                {steps.map((s) => (
                    <li key={s.id} className="happening step">
                        <TrainerSprite sprite={s.sprite} size={52} className="happening__sprite" />
                        <div className="happening__text">
                            <small className="muted"><ScrollText size={13} aria-hidden="true" /> Encargo · {s.title}</small>
                            <span>{s.hint}</span>
                        </div>
                        <button className="btn-primary" disabled={busy || !s.ready} onClick={() => run(() => advanceErrand(s.id), (res) => setResult(res.result))}
                            title={s.ready ? undefined : `Necesitas un pokemon ${s.needs?.label} en el equipo`}>
                            {s.helper ? `Enseñar a ${cap(s.helper.name)}` : s.ready ? `Hablar con ${s.from}` : `Falta uno ${s.needs?.label}`}
                        </button>
                    </li>
                ))}
                {offers.map((o) => (
                    <li key={o.id} className="happening offer">
                        <TrainerSprite sprite={o.sprite} size={52} className="happening__sprite" />
                        <div className="happening__text">
                            <small className="muted"><MessageCircle size={13} aria-hidden="true" /> {o.from}</small>
                            <span>Quiere pedirte algo.</span>
                        </div>
                        <button className="btn-accent" disabled={busy} onClick={() => setOffer(o)}>Escuchar</button>
                    </li>
                ))}
                {secret && (
                    <li className="happening secret">
                        <span className="happening__icon"><KeyRound size={24} aria-hidden="true" /></span>
                        <div className="happening__text">
                            <small className="muted">{secret.title}</small>
                            <span>{secret.text}</span>
                        </div>
                        <button className="btn-primary" disabled={busy || !secret.helper} onClick={() => run(() => solveSecret(secret.id), (res) => setResult({ ...res.result, secret: true }))}>
                            {secret.helper ? `Usar a ${cap(secret.helper.name)}` : `Falta uno ${secret.needs}`}
                        </button>
                    </li>
                )}
                {fishing && (
                    <li className="happening fishing">
                        <TrainerSprite sprite={fishing.fisher.sprite} size={52} className="happening__sprite" />
                        <div className="happening__text">
                            <small className="muted"><Fish size={13} aria-hidden="true" /> Sitio de pesca</small>
                            <span>{fishing.gift
                                ? `${fishing.fisher.name} quiere darte algo.`
                                : fishing.rod
                                    ? `Con tu ${fishing.rod.name} pican ${fishing.species} de las ${fishing.total} especies de aquí.`
                                    : "Necesitas una caña para pescar."}</span>
                        </div>
                        {fishing.gift
                            ? <button className="btn-accent" disabled={busy} onClick={() => run(() => claimRod(), (res) => setResult({ fishing: true, from: fishing.fisher.name, sprite: fishing.fisher.sprite, title: res.rod.name, text: res.text }))}>Hablar</button>
                            : fishing.rod && <button className="btn-primary" disabled={busy} onClick={onFish}><Fish size={18} aria-hidden="true" /> Pescar</button>}
                    </li>
                )}
            </ul>
            {error && <p className="trainer-card__warning">{error}</p>}

            {offer && (
                <Modal onClose={() => setOffer(null)}
                    title={<div className="happening-sheet__head"><TrainerSprite sprite={offer.sprite} size={56} /><span><small className="muted">{offer.from}</small><h2>{offer.title}</h2></span></div>}
                    footer={<>
                        <button className="btn-ghost" onClick={() => setOffer(null)}>Ahora no</button>
                        <button className="btn-primary" disabled={busy} onClick={() => run(() => acceptErrand(offer.id), () => setOffer(null))}><Check size={18} aria-hidden="true" /> Aceptar</button>
                    </>}>
                    <p className="happening-sheet__quote">«{offer.text}»</p>
                    <p className="muted small">Lo tendrás apuntado en el Diario, en Encargos.</p>
                </Modal>
            )}
            {result && (
                <Modal onClose={() => setResult(null)}
                    title={result.secret
                        ? <h2><KeyRound size={20} aria-hidden="true" /> {result.title}</h2>
                        : <div className="happening-sheet__head"><TrainerSprite sprite={result.sprite} size={56} /><span><small className="muted">{result.from}</small><h2>{result.title}</h2></span></div>}
                    footer={<button className="btn-primary" onClick={() => setResult(null)}>Seguir</button>}>
                    {result.secret ? <p>{result.text}</p> : <p className="happening-sheet__quote">«{result.text}»</p>}
                    {result.outro && <p>{result.outro}</p>}
                    {result.next && <p className="muted small"><ScrollText size={14} aria-hidden="true" /> Siguiente: {result.next}</p>}
                    {result.done && <p className="happening-sheet__done"><Check size={16} aria-hidden="true" /> ¡Encargo terminado!</p>}
                    {result.fishing && <p className="happening-sheet__done"><Fish size={16} aria-hidden="true" /> ¡Ya puedes pescar con la {result.title}!</p>}
                    <Rewards rewards={result.rewards} />
                    {result.pages?.map((p) => (
                        <p key={p.id} className="happening-sheet__page">
                            <Feather size={16} aria-hidden="true" /> También encuentras una página del diario de A.: «{p.title}». La tienes en el Diario, en Historia.
                        </p>
                    ))}
                </Modal>
            )}
        </section>
    );
};

export default ZoneHappenings;

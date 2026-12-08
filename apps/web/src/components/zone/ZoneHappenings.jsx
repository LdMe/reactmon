import { useContext, useEffect, useState } from "react";
import { MessageCircle, ScrollText, KeyRound, Check, Feather, Fish } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getHere, acceptErrand, advanceErrand, solveSecret } from "../../utils/api/journal";
import { claimRod } from "../../utils/api/fishing";
import TrainerSprite from "../trainer/TrainerSprite";
import Conversation, { Received } from "../dialogue/Conversation";
import { cap } from "../../utils/battleEvents";
import "./ZoneHappenings.css";

/** Las páginas del diario de A. que también has encontrado. */
const Pages = ({ pages }) => pages?.map((p) => (
    <p key={p.id} className="happening-sheet__page">
        <Feather size={16} aria-hidden="true" /> Página del diario de A.: «{p.title}». La tienes en el Diario, en Historia.
    </p>
));

/**
 * Lo que pasa en la zona fuera de los combates (ver errands.js y secrets.js en la API):
 * alguien que te pide un encargo, el paso de un encargo que toca hacer aquí y el secreto de la zona
 * (un sitio al que solo llegas con un pokemon de cierto tipo), y si se puede pescar (ver fishing.js).
 * `refresh`: cambia al cambiar de zona o de equipo. `onFish`: ir a pescar.
 */
const ZoneHappenings = ({ refresh, onFish }) => {
    const { refreshUserData } = useContext(loggedInContext);
    const [here, setHere] = useState(null);
    const [offer, setOffer] = useState(null); // encargo que te están pidiendo (conversación); accepted: lo primero que hay que hacer
    const [result, setResult] = useState(null); // lo que ha pasado al hacer algo (conversación)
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
                        <button className="btn-primary" disabled={busy || !s.ready} onClick={() => run(() => advanceErrand(s.id), (res) => setResult({ kind: "errand", ...res.result }))}
                            title={s.ready ? undefined : `Necesitas un pokemon ${s.needs?.label} en el equipo`}>
                            {!s.ready ? `Falta uno ${s.needs?.label}` : s.helper ? (s.from ? `Enseñar a ${cap(s.helper.name)}` : `Ir con ${cap(s.helper.name)}`) : s.from ? `Hablar con ${s.from}` : "Ir"}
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
                        <button className="btn-primary" disabled={busy || !secret.helper} onClick={() => run(() => solveSecret(secret.id), (res) => setResult({ kind: "secret", ...res.result, lines: [{ speaker: null, text: res.result.text }] }))}>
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
                            ? <button className="btn-accent" disabled={busy} onClick={() => run(() => claimRod(), (res) => setResult({
                                kind: "rod", title: `${fishing.fisher.name}: un regalo`, rod: res.rod,
                                lines: [{ speaker: fishing.fisher.name, sprite: fishing.fisher.sprite, text: res.text }],
                                rewards: { items: [{ item: res.rod.key, name: res.rod.name, quantity: 1 }] },
                            }))}>Hablar</button>
                            : fishing.rod && <button className="btn-primary" disabled={busy} onClick={onFish}><Fish size={18} aria-hidden="true" /> Pescar</button>}
                    </li>
                )}
            </ul>
            {error && <p className="trainer-card__warning">{error}</p>}

            {offer && (
                <Conversation title={offer.title} lines={offer.lines} onClose={() => setOffer(null)}
                    actions={offer.accepted
                        ? <button className="btn-primary" onClick={() => setOffer(null)}>¡Vamos!</button>
                        : <>
                            <button className="btn-ghost" onClick={() => setOffer(null)}>Ahora no</button>
                            <button className="btn-primary" disabled={busy} onClick={() => run(() => acceptErrand(offer.id), (res) => setOffer((o) => ({ ...o, accepted: res.next || "" })))}>
                                <Check size={18} aria-hidden="true" /> Aceptar
                            </button>
                        </>}>
                    {offer.accepted != null
                        ? <>
                            <p className="conversation__status done"><Check size={18} aria-hidden="true" /> Encargo aceptado</p>
                            {offer.accepted && <p className="conversation__next"><ScrollText size={16} aria-hidden="true" /> Primero: {offer.accepted}</p>}
                            <p className="muted small">Lo tienes apuntado en el Diario, en Encargos.</p>
                        </>
                        : <p><MessageCircle size={16} aria-hidden="true" /> {offer.from} te pide ayuda. ¿Aceptas?</p>}
                    {error && <p className="trainer-card__warning">{error}</p>}
                </Conversation>
            )}
            {result && (
                <Conversation title={result.title} lines={result.lines} onClose={() => setResult(null)}>
                    {result.kind === "errand" && (result.done
                        ? <>
                            <p className="conversation__status done"><Check size={18} aria-hidden="true" /> ¡Encargo terminado!</p>
                            <Received rewards={result.rewards} />
                        </>
                        : <>
                            <p className="conversation__next"><ScrollText size={16} aria-hidden="true" /> Siguiente: {result.next}</p>
                            <p className="muted small">Los premios llegan al terminar el encargo.</p>
                        </>)}
                    {result.kind === "secret" && <>
                        <p className="conversation__status done"><KeyRound size={18} aria-hidden="true" /> ¡Secreto descubierto!</p>
                        <Received rewards={result.rewards} />
                    </>}
                    {result.kind === "rod" && <>
                        <Received rewards={result.rewards} />
                        <p className="conversation__status done"><Fish size={18} aria-hidden="true" /> ¡Ya puedes pescar con la {result.rod.name}!</p>
                    </>}
                    <Pages pages={result.pages} />
                </Conversation>
            )}
        </section>
    );
};

export default ZoneHappenings;

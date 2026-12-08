import { useContext, useEffect, useState } from "react";
import { MessageCircle, ScrollText, KeyRound, Check, Feather, Fish, TrainFront, Ship, Ticket, HardHat, MapPin } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getHere, acceptErrand, advanceErrand, solveSecret } from "../../utils/api/journal";
import { claimRod } from "../../utils/api/fishing";
import { acceptHook, takeLine } from "../../utils/api/travel";
import TravelAnimation from "../travel/TravelAnimation";
import { useConfirm } from "../feedback/useFeedback";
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
 * También los viajes (ver travel.js): la estación o el puerto de la zona (sus líneas, o quien trabaja allí si
 * están cortadas) y quien te propone ir a otra región tras ganar una Liga. Al viajar: la animación y la llegada.
 * `refresh`: cambia al cambiar de zona o de equipo. `onFish`: ir a pescar.
 */
const ZoneHappenings = ({ refresh, onFish }) => {
    const { refreshUserData } = useContext(loggedInContext);
    const [here, setHere] = useState(null);
    const [offer, setOffer] = useState(null); // encargo que te están pidiendo (conversación); accepted: lo primero que hay que hacer
    const [result, setResult] = useState(null); // lo que ha pasado al hacer algo (conversación)
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [hook, setHook] = useState(null); // viaje que te proponen (conversación)
    const [worker, setWorker] = useState(null); // línea cortada: lo que dice quien trabaja allí
    const [trip, setTrip] = useState(null); // viaje en curso: { ...trip, phase: 'ride' | 'arrive' }
    const confirm = useConfirm();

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
        setHere((h) => (res.offers ? { ...h, ...res } : { ...h, fishing: res.fishing }));
        onDone?.(res);
        refreshUserData();
    };

    /** Viajar (gancho o línea): la animación y luego la llegada. Hasta cerrar la llegada no se recarga el mapa. */
    const travel = async (request) => {
        setBusy(true);
        setError(null);
        const res = await request();
        setBusy(false);
        if (res?.error) return setError(res.error);
        setHook(null);
        setHere((h) => ({ ...h, travel: res.travel, hooks: res.hooks }));
        setTrip({ ...res.trip, phase: "ride" });
    };
    const ride = async (line) => {
        if (!line.open) return setWorker(line);
        const cost = line.price > 0 ? `El billete cuesta ${line.price.toLocaleString("es-ES")} monedas y te da el pase de la línea: los siguientes viajes serán gratis.` : "Tienes el pase de esta línea: el viaje es gratis.";
        if (!(await confirm({ title: `¿Viajar a ${line.toName}?`, message: `${line.name}. ${cost}`, confirmLabel: "Viajar" }))) return;
        travel(() => takeLine(line.key));
    };
    const arrived = () => {
        setTrip(null);
        refreshUserData();
    };

    const tripView = trip && (trip.phase === "ride"
        ? <TravelAnimation trip={trip} onDone={() => setTrip((t) => ({ ...t, phase: "arrive" }))} />
        : <Conversation title={trip.title} lines={trip.lines} onClose={arrived}
            actions={<button className="btn-primary" onClick={arrived}>Explorar {trip.toName}</button>}>
            <p className="conversation__status done"><MapPin size={18} aria-hidden="true" /> Has llegado a {trip.toName}{trip.zone ? `: ${trip.zone}` : ""}</p>
        </Conversation>);

    if (!here) return tripView || null;
    const { offers = [], steps = [], secret = null, fishing = null, travel: lines = [], hooks = [] } = here;
    if (offers.length === 0 && steps.length === 0 && !secret && !fishing && lines.length === 0 && hooks.length === 0) return tripView || null;

    return (
        <section className="panel zone-happenings" aria-label="Qué pasa por aquí">
            <ul>
                {hooks.map((h) => (
                    <li key={h.id} className="happening hook">
                        <TrainerSprite sprite={h.sprite} size={52} className="happening__sprite" />
                        <div className="happening__text">
                            <small className="muted"><MessageCircle size={13} aria-hidden="true" /> {h.from}</small>
                            <span>Quiere proponerte un viaje a {h.toName}.</span>
                        </div>
                        <button className="btn-accent" disabled={busy} onClick={() => setHook(h)}>Escuchar</button>
                    </li>
                ))}
                {lines.map((l) => (
                    <li key={l.key} className={"happening line" + (l.open ? "" : " closed")}>
                        <span className="happening__icon">{l.mode === "ferry" ? <Ship size={26} aria-hidden="true" /> : <TrainFront size={26} aria-hidden="true" />}</span>
                        <div className="happening__text">
                            <small className="muted">{l.place} · {l.name}</small>
                            <span>{l.open
                                ? <>Hacia {l.toName}. {l.pass ? <><Ticket size={14} aria-hidden="true" /> Tienes el pase.</> : `Billete: ${l.price.toLocaleString("es-ES")} monedas.`}</>
                                : <>La línea a {l.toName} está cortada.</>}</span>
                        </div>
                        <button className={l.open ? "btn-primary" : "btn-ghost"} disabled={busy} onClick={() => ride(l)}>
                            {l.open ? `Viajar a ${l.toName}` : <><HardHat size={16} aria-hidden="true" /> Preguntar</>}
                        </button>
                    </li>
                ))}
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
            {hook && (
                <Conversation title={hook.title} lines={hook.lines} onClose={() => setHook(null)}
                    actions={<>
                        <button className="btn-ghost" onClick={() => setHook(null)}>Ahora no</button>
                        <button className="btn-primary" disabled={busy} onClick={() => travel(() => acceptHook(hook.key, hook.to))}>
                            {hook.mode === "ferry" ? <Ship size={18} aria-hidden="true" /> : <TrainFront size={18} aria-hidden="true" />} Viajar a {hook.toName}
                        </button>
                    </>}>
                    <p><MessageCircle size={16} aria-hidden="true" /> {hook.from} te propone ir a {hook.toName}.</p>
                    {hooks.length > 1 && <p className="muted small">Solo puedes aceptar una propuesta: {hooks.filter((h) => h.id !== hook.id).map((h) => `${h.from} (${h.toName})`).join(", ")} se quedará sin respuesta.</p>}
                    {error && <p className="trainer-card__warning">{error}</p>}
                </Conversation>
            )}
            {worker && (
                <Conversation title={`${worker.place}: ${worker.name}`} lines={worker.lines} onClose={() => setWorker(null)}>
                    <p className="muted"><HardHat size={16} aria-hidden="true" /> Hasta que no visites {worker.toName}, esta línea seguirá cortada.</p>
                </Conversation>
            )}
            {tripView}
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

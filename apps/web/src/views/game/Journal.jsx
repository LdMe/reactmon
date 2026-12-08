import { useContext, useEffect, useState } from "react";
import { Mail, MailOpen, Binoculars, Paperclip, Check, ScrollText, MapPin, Feather } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getJournal, openLetter, markPagesSeen } from "../../utils/api/journal";
import Modal from "../../components/modal/Modal";
import Sprite from "../../components/pokemon/Sprite";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import Loading from "../../components/feedback/Loading";
import EmptyState from "../../components/feedback/EmptyState";
import ItemIcon from "./ItemIcon";
import RumorPlace from "../../components/journal/RumorPlace";
import ExplorerDiary from "../../components/journal/ExplorerDiary";
import RumorBoard from "../../components/journal/RumorBoard";
import { cap } from "../../utils/battleEvents";
import "./Game.css";

const shortDate = (date) => new Date(date).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

/** Un rumor: el pokemon (en silueta hasta que lo ves), dónde, cuándo y quién te lo contó. */
const Rumor = ({ rumor }) => (
    <li className={"rumor" + (rumor.found ? " found" : "")}>
        <Sprite className={"rumor__sprite" + (rumor.found ? "" : " silhouette")} src={rumor.sprite} id={rumor.speciesId} alt="" loading="lazy" />
        <div className="rumor__text">
            <strong>{cap(rumor.species)}</strong>
            <RumorPlace rumor={rumor} />
            <q>{rumor.text}</q>
            <small className="muted">— {rumor.from}, {shortDate(rumor.date)}</small>
        </div>
        {rumor.found && <span className="rumor__found" title="Lo has visto"><Check size={14} aria-hidden="true" /> Visto</span>}
    </li>
);

/**
 * Diario: las cartas que te llegan con la aventura, los encargos, los rumores que te cuentan al explorar y
 * la Historia (el diario del explorador desaparecido). Al abrir una carta queda leída y se recogen sus adjuntos.
 */
const Journal = ({ onFinish }) => {
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [tab, setTab] = useState(null);
    const [letter, setLetter] = useState(null);
    const [received, setReceived] = useState([]);
    // Páginas del diario que traía la carta abierta
    const [letterPages, setLetterPages] = useState([]);
    // Páginas nuevas al abrir la Historia (se ven como nuevas aunque ya se hayan marcado como vistas)
    const [fresh, setFresh] = useState([]);

    useEffect(() => {
        getJournal().then((res) => {
            if (res?.error) return setData({ error: res.error });
            setData(res);
            // Con páginas nuevas, en la Historia; sin cartas nuevas pero con rumores pendientes, en Rumores
            setTab((t) => t || (res.newPages > 0 ? "story" : res.unread === 0 && res.pendingRumors > 0 ? "rumors" : "mail"));
        });
    }, []);

    // Al abrir la Historia, las páginas nuevas quedan vistas
    useEffect(() => {
        if (tab !== "story" || !data?.newPages) return;
        setFresh(data.story.pages.filter((p) => p.found && !p.seen).map((p) => p.id));
        markPagesSeen().then((res) => { if (!res?.error) setData(res); });
    }, [tab, data?.newPages]); // eslint-disable-line react-hooks/exhaustive-deps

    const read = async (item) => {
        setLetter(item);
        setReceived([]);
        setLetterPages([]);
        if (item.read && item.claimed) return;
        const res = await openLetter(item.id);
        if (res?.error) return;
        setData(res);
        setReceived(res.received || []);
        setLetterPages(res.pages || []);
        if (res.received?.length) refreshUserData();
    };

    if (!data) return <Loading label="Abriendo el Diario" showLabel />;
    if (data.error) return <EmptyState title="No se ha podido abrir el Diario">{data.error}</EmptyState>;
    const pending = data.rumors.filter((r) => !r.found);
    const found = data.rumors.filter((r) => r.found);

    return (
        <section className="page game-page journal">
            <nav className="segmented full journal-tabs" aria-label="Secciones del Diario">
                <button type="button" className={tab === "mail" ? "active" : ""} aria-pressed={tab === "mail"} onClick={() => setTab("mail")}>
                    <Mail size={16} aria-hidden="true" /> Correo
                    {data.unread > 0 && <span className="tab-badge inline">{data.unread}</span>}
                </button>
                <button type="button" className={tab === "errands" ? "active" : ""} aria-pressed={tab === "errands"} onClick={() => setTab("errands")}>
                    <ScrollText size={16} aria-hidden="true" /> Encargos
                    {data.errands?.active.length > 0 && <small>{data.errands.active.length}</small>}
                </button>
                <button type="button" className={tab === "rumors" ? "active" : ""} aria-pressed={tab === "rumors"} onClick={() => setTab("rumors")}>
                    <Binoculars size={16} aria-hidden="true" /> Rumores
                    {pending.length > 0 && <small>{pending.length}</small>}
                </button>
                <button type="button" className={tab === "story" ? "active" : ""} aria-pressed={tab === "story"} onClick={() => setTab("story")}>
                    <Feather size={16} aria-hidden="true" /> Historia
                    {data.newPages > 0 && <span className="tab-badge inline">{data.newPages}</span>}
                </button>
            </nav>

            {tab === "mail" && (
                data.mail.length === 0
                    ? <EmptyState icon={Mail} title="Sin cartas">Cuando pase algo importante en tu aventura, alguien te escribirá.</EmptyState>
                    : <ul className="panel journal-mail">
                        {data.mail.map((m) => (
                            <li key={m.id}>
                                <button type="button" className={"letter" + (m.read ? "" : " unread")} onClick={() => read(m)}>
                                    <span className="letter__from">
                                        {m.sprite ? <TrainerSprite sprite={m.sprite} size={44} /> : <Mail size={26} aria-hidden="true" />}
                                    </span>
                                    <span className="letter__text">
                                        <small className="muted">{m.from}</small>
                                        <strong>{m.subject}</strong>
                                    </span>
                                    <span className="letter__meta">
                                        <small className="muted">{shortDate(m.date)}</small>
                                        {!m.claimed && m.items?.length > 0 && <Paperclip size={14} aria-label="Con regalo" />}
                                        {m.read ? <MailOpen size={14} aria-hidden="true" className="muted" /> : <span className="letter__dot" aria-label="Sin leer" />}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
            )}

            {tab === "errands" && (
                !data.errands || (data.errands.active.length === 0 && data.errands.done.length === 0)
                    ? <EmptyState icon={ScrollText} title="Sin encargos">
                        Por las zonas hay gente que necesita ayuda. Cuando alguien quiera pedirte algo, lo verás en el mapa.
                    </EmptyState>
                    : <>
                        {data.errands.active.length > 0 && (
                            <section className="panel journal-rumors">
                                <h2><ScrollText size={18} aria-hidden="true" /> En marcha</h2>
                                <ul>
                                    {data.errands.active.map((e) => (
                                        <li key={e.id} className="rumor errand">
                                            <TrainerSprite sprite={e.sprite} size={56} />
                                            <div className="rumor__text">
                                                <strong>{e.title}</strong>
                                                <span className="rumor__place"><MapPin size={13} aria-hidden="true" /> {e.zone}{e.steps > 1 && ` · paso ${e.step} de ${e.steps}`}</span>
                                                <span>{e.hint}</span>
                                                <small className="muted">— {e.from}</small>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                        {data.errands.done.length > 0 && (
                            <section className="panel journal-rumors">
                                <h2><Check size={18} aria-hidden="true" /> Terminados</h2>
                                <ul>
                                    {data.errands.done.map((e) => (
                                        <li key={e.id} className="rumor found errand">
                                            <TrainerSprite sprite={e.sprite} size={56} />
                                            <div className="rumor__text"><strong>{e.title}</strong><small className="muted">— {e.from}, {shortDate(e.date)}</small></div>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </>
            )}

            {tab === "rumors" && <RumorBoard onNoted={(res) => setData(res)} />}
            {tab === "rumors" && (
                data.rumors.length === 0
                    ? <EmptyState icon={Binoculars} title="Sin rumores">
                        Explorando, a veces alguien te cuenta que ha visto un pokemon raro. Lo apuntarás aquí y en la Pokédex,
                        y mientras no lo veas saldrá más en esa zona.
                    </EmptyState>
                    : <>
                        {pending.length > 0 && (
                            <section className="panel journal-rumors">
                                <h2><Binoculars size={18} aria-hidden="true" /> Por comprobar</h2>
                                <p className="muted small">Mientras no lo veas, ese pokemon sale más en su zona (a la hora que dijeron).</p>
                                <ul>{pending.map((r) => <Rumor key={r.id} rumor={r} />)}</ul>
                            </section>
                        )}
                        {found.length > 0 && (
                            <section className="panel journal-rumors">
                                <h2><Check size={18} aria-hidden="true" /> Comprobados</h2>
                                <ul>{found.map((r) => <Rumor key={r.id} rumor={r} />)}</ul>
                            </section>
                        )}
                    </>
            )}

            {tab === "story" && <ExplorerDiary story={data.story} fresh={fresh} onSail={() => onFinish("finale")} />}

            {letter && (
                <Modal onClose={() => setLetter(null)} className="letter-sheet"
                    title={<div className="letter-sheet__head">
                        {letter.sprite && <TrainerSprite sprite={letter.sprite} size={56} />}
                        <span><small className="muted">{letter.from}</small><h2>{letter.subject}</h2></span>
                    </div>}>
                    <div className="letter-sheet__body">
                        {letter.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
                    </div>
                    {letterPages.length > 0 && (
                        <button type="button" className="btn-ghost letter-sheet__page" onClick={() => { setLetter(null); setTab("story"); }}>
                            <Feather size={16} aria-hidden="true" /> Guardas la página en tu Diario, en Historia
                        </button>
                    )}
                    {letter.items?.length > 0 && (
                        <div className="letter-sheet__items">
                            <p><Paperclip size={15} aria-hidden="true" /> {received.length > 0 ? "Has recogido:" : "Venía con:"}</p>
                            <ul>
                                {(received.length ? received : letter.items).map((it) => (
                                    <li key={it.item} className="chip"><ItemIcon item={{ key: it.item, icon: it.item }} size={16} /> {it.quantity} × {it.name || cap(it.item)}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </Modal>
            )}
        </section>
    );
};

export default Journal;

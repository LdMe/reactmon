import { useContext, useEffect, useState } from "react";
import { Camera, Trophy, Trash2, Send, Gift, Check, Sparkles, MapPin, Moon, Coins } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getAlbum, deletePhoto, submitPhoto, claimContest } from "../../utils/api/social";
import Sprite from "../../components/pokemon/Sprite";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import Loading from "../../components/feedback/Loading";
import EmptyState from "../../components/feedback/EmptyState";
import ItemIcon from "./ItemIcon";
import { useConfirm } from "../../components/feedback/useFeedback";
import { cap } from "../../utils/battleEvents";
import "./Game.css";

const day = (key) => new Date(`${key}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
const shortDate = (date) => new Date(date).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

/** Premio (dinero y objetos) en chips. */
const Prize = ({ prize }) => (
    <ul className="happening-rewards">
        <li className="chip"><Coins size={14} aria-hidden="true" /> {prize.money}</li>
        {prize.items.map((it) => <li key={it.item} className="chip"><ItemIcon item={{ key: it.item, icon: it.item }} size={16} /> {it.quantity}</li>)}
    </ul>
);

/** Ranking de un concurso. */
const Ranking = ({ entries }) => (
    <ol className="contest-ranking">
        {entries.map((e) => (
            <li key={`${e.rank}-${e.username}`}>
                <span className="contest-ranking__rank">{e.rank}</span>
                <Sprite id={e.speciesId} shiny={e.shiny} alt="" className="contest-ranking__sprite" loading="lazy" />
                <span className="contest-ranking__who"><strong>{e.username}</strong><small className="muted">{cap(e.species)}{e.shiny ? " ✦" : ""}</small></span>
                <strong>{e.score}</strong>
            </li>
        ))}
    </ol>
);

/**
 * Álbum de fotos (las que haces en los combates salvajes) y concurso semanal de la fotógrafa Lía: cada
 * semana pide fotos de un tipo; presentas una (puedes cambiarla) y la semana siguiente recoges el premio.
 */
const Album = () => {
    const confirm = useConfirm();
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => { getAlbum().then((res) => setData(res)); }, []);

    const run = async (request, done) => {
        setBusy(true);
        setMessage(null);
        const res = await request();
        setBusy(false);
        if (res?.error) return setMessage({ error: res.error });
        setData(res);
        done?.(res);
    };

    if (!data) return <Loading label="Abriendo el álbum" showLabel />;
    if (data.error) return <EmptyState title="No se ha podido abrir el álbum">{data.error}</EmptyState>;
    const { contest, previous } = data;

    const remove = async (photo) => {
        if (!(await confirm({ title: "Borrar la foto", message: `¿Borrar la foto de ${cap(photo.species)}? No se puede deshacer.`, confirmLabel: "Borrar", danger: true }))) return;
        run(() => deletePhoto(photo.id));
    };

    return (
        <section className="page game-page album">
            <section className="panel contest">
                <div className="contest__head">
                    <TrainerSprite sprite={data.host.sprite} size={64} />
                    <div>
                        <small className="muted">{data.host.name}</small>
                        <h2><Trophy size={18} aria-hidden="true" /> Concurso de fotos: tipo {contest.themeLabel}</h2>
                        <p className="muted small">
                            Esta semana busco fotos de pokemon de tipo {contest.themeLabel}. Preséntame tu mejor foto (puedes cambiarla) hasta el {day(contest.ends)}.
                        </p>
                    </div>
                </div>
                {contest.mine
                    ? <p className="contest__mine"><Check size={16} aria-hidden="true" /> Has presentado una foto de {contest.mine.score} puntos: vas {contest.mine.rank}º de {contest.count}.</p>
                    : <p className="muted small">{contest.count > 0 ? `Han presentado ${contest.count} foto${contest.count === 1 ? "" : "s"}.` : "Todavía no ha presentado nadie."} Elige una de tu álbum.</p>}
                {contest.entries.length > 0 && <Ranking entries={contest.entries} />}

                {previous && (
                    <div className="contest__previous">
                        <h3>La semana pasada: tipo {previous.themeLabel}</h3>
                        <Ranking entries={previous.podium} />
                        {previous.rank && (
                            previous.claimed
                                ? <p className="community-done"><Check size={16} aria-hidden="true" /> Quedaste {previous.rank}º. Premio recogido.</p>
                                : <>
                                    <p>Quedaste <strong>{previous.rank}º</strong> de {previous.count}. Tu premio:</p>
                                    <Prize prize={previous.prize} />
                                    <button className="btn-primary" disabled={busy} onClick={() => run(claimContest, (res) => { setMessage({ text: `¡Premio del concurso recogido! Quedaste ${res.rank}º.` }); refreshUserData(); })}>
                                        <Gift size={18} aria-hidden="true" /> Recoger el premio
                                    </button>
                                </>
                        )}
                    </div>
                )}
            </section>

            {message && <p className={message.error ? "trainer-card__warning" : "contest__mine"}>{message.error || message.text}</p>}

            <section className="panel">
                <h2 className="album__title"><Camera size={18} aria-hidden="true" /> Tu álbum <small className="muted">{data.album.length}/{data.limit}</small></h2>
                {data.album.length === 0
                    ? <EmptyState icon={Camera} title="Sin fotos">
                        En los combates contra pokemon salvajes, toca la cámara junto al cuadro de mensajes: haces una foto sin gastar el turno.
                        Cuanto más raro sea el pokemon (y si está dormido, sin un rasguño, de noche o es shiny), más puntos.
                    </EmptyState>
                    : <ul className="album-grid">
                        {data.album.map((p) => {
                            const fits = (p.types || []).includes(contest.theme);
                            const entered = contest.mine?.photoId === p.id;
                            return (
                                <li key={p.id} className={"photo-card" + (p.shiny ? " shiny" : "") + (entered ? " entered" : "")}>
                                    <div className={"photo-card__frame" + (p.time === "night" ? " night" : "")}>
                                        <Sprite id={p.speciesId} shiny={p.shiny} alt={cap(p.species)} loading="lazy" />
                                        <span className="photo-card__score">{p.score}</span>
                                        {p.shiny && <Sparkles className="photo-card__shiny" size={16} aria-label="Shiny" />}
                                    </div>
                                    <strong>{cap(p.species)}</strong>
                                    <small className="muted"><MapPin size={12} aria-hidden="true" /> {p.zone}{p.time === "night" && <> · <Moon size={12} aria-label="de noche" /></>} · {shortDate(p.date)}</small>
                                    <small className="photo-card__notes">{p.notes.join(" · ")}</small>
                                    <div className="photo-card__actions">
                                        {entered
                                            ? <span className="chip"><Trophy size={13} aria-hidden="true" /> Presentada</span>
                                            : fits && <button className="btn-primary" disabled={busy} onClick={() => run(() => submitPhoto(p.id), () => setMessage({ text: "¡Foto presentada al concurso!" }))}><Send size={15} aria-hidden="true" /> Presentar</button>}
                                        <button className="btn-ghost" aria-label="Borrar la foto" disabled={busy} onClick={() => remove(p)}><Trash2 size={15} aria-hidden="true" /></button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>}
            </section>
        </section>
    );
};

export default Album;

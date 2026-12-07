import { useState } from "react";
import { BookOpen, Feather, Lock, Sailboat, Swords, Sparkles, Check } from "lucide-react";
import Modal from "../modal/Modal";
import EmptyState from "../feedback/EmptyState";
import "./ExplorerDiary.css";

const paragraphs = (text) => String(text || "").split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>);

/** El final: la Isla Meridiana (lo que toca ahora y el botón para ir), o el epílogo si ya está hecho. */
const Finale = ({ finale, onSail }) => {
    const current = finale.current;
    return (
        <section className={"panel diary-finale" + (finale.done ? " done" : "")}>
            <h2><Sailboat size={18} aria-hidden="true" /> {finale.place}</h2>
            {finale.done ? (
                <>
                    {paragraphs(finale.epilogue)}
                    <p className="diary-finale__done"><Check size={16} aria-hidden="true" /> Has terminado el diario.</p>
                </>
            ) : (
                <>
                    {finale.stage === 0 && paragraphs(finale.intro)}
                    <div className="diary-finale__step">
                        <small className="muted">Paso {finale.stage + 1} de {finale.steps} · {current.title}</small>
                        <p>{current.text}</p>
                        <small className="muted">{current.kind === "legend" ? "Leyenda" : current.trainer} · nivel {current.level}</small>
                    </div>
                    <button type="button" className="btn-primary" onClick={onSail}>
                        {current.kind === "legend" ? <Sparkles size={18} aria-hidden="true" /> : <Swords size={18} aria-hidden="true" />}
                        {finale.stage === 0 ? " Zarpar" : current.kind === "legend" ? " Acercarte" : " Seguir"}
                    </button>
                </>
            )}
        </section>
    );
};

/**
 * Historia: el diario del explorador desaparecido. Las páginas que tienes (se leen al tocarlas), las que
 * faltan con su pista, y con todas, el final en la Isla Meridiana.
 * `fresh`: ids de las páginas que eran nuevas al abrir la pestaña (se marcan como nuevas esta vez).
 */
const ExplorerDiary = ({ story, fresh = [], onSail }) => {
    const [page, setPage] = useState(null);
    if (!story || (story.found === 0 && story.pages.every((p) => !p.clue))) {
        return (
            <EmptyState icon={BookOpen} title="Nada que contar... todavía">
                Dicen que hace muchos años alguien ganó las tres Ligas y desapareció. Cuando ganes tu primera Liga, quizá sepas algo más.
            </EmptyState>
        );
    }
    const groups = [];
    for (const p of story.pages) {
        const key = p.regionName || "Prólogo";
        if (!groups.length || groups.at(-1).name !== key) groups.push({ name: key, pages: [] });
        groups.at(-1).pages.push(p);
    }
    const percent = Math.round((story.found / story.total) * 100);

    return (
        <>
            <section className="panel diary-head">
                <h2><Feather size={18} aria-hidden="true" /> El diario de {story.explorer}</h2>
                <p className="muted small">
                    {story.found < story.total
                        ? "Páginas sueltas de alguien que viajó por las tres regiones hace mucho. Búscalas en secretos, encargos y lugares de leyenda."
                        : "Tienes todas las páginas. Ya sabes adónde lleva el mapa."}
                </p>
                <div className="diary-progress" role="progressbar" aria-valuemin={0} aria-valuemax={story.total} aria-valuenow={story.found} aria-label="Páginas encontradas">
                    <span style={{ width: `${percent}%` }} />
                </div>
                <small className="muted">{story.found} de {story.total} páginas</small>
            </section>

            {story.finale && <Finale finale={story.finale} onSail={onSail} />}

            {groups.map((g) => (
                <section key={g.name} className="panel diary-group">
                    <h2>{g.name}</h2>
                    <ul>
                        {g.pages.map((p) => (
                            <li key={p.id}>
                                {p.found ? (
                                    <button type="button" className="diary-page" onClick={() => setPage(p)}>
                                        <BookOpen size={18} aria-hidden="true" />
                                        <span className="diary-page__title">{p.title}</span>
                                        {fresh.includes(p.id) && <span className="tab-badge inline">Nueva</span>}
                                    </button>
                                ) : (
                                    <div className="diary-page missing">
                                        <Lock size={16} aria-hidden="true" />
                                        <span className="diary-page__clue">{p.clue || "Una página perdida."}</span>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            ))}

            {page && (
                <Modal onClose={() => setPage(null)} className="diary-sheet"
                    title={<span><small className="muted">{page.regionName || "Prólogo"}</small><h2>{page.title}</h2></span>}>
                    <div className="diary-sheet__paper">{paragraphs(page.text)}</div>
                </Modal>
            )}
        </>
    );
};

export default ExplorerDiary;

import { useContext, useEffect, useState } from "react";
import { Coins, Check, Lock, Sparkles, Shirt, Award } from "lucide-react";
import loggedInContext from "../../context/loggedInContext";
import { getWardrobe, buyStyle, wearStyle } from "../../utils/api/style";
import TrainerSprite from "../../components/trainer/TrainerSprite";
import "./Game.css";
import { Toast } from "../../components/feedback/Feedback";
import { useConfirm } from "../../components/feedback/useFeedback";
import Loading from "../../components/feedback/Loading";
import { ScreenInfo } from "../../context/shellContext";

const SECTIONS = [
    { rarity: "starter", label: "Protagonistas", hint: "Gratis" },
    { rarity: "common", label: "Comunes" },
    { rarity: "rare", label: "Raros" },
    { rarity: "epic", label: "Épicos" },
    { rarity: "reward", label: "Premios", hint: "No se venden: se ganan jugando" },
];

/**
 * Armario: elegir el aspecto del entrenador y el título, y comprar más en la tienda de estilo.
 * Cambiarse es gratis; los premios (líderes, Campeona...) se ganan con el progreso.
 */
const Wardrobe = ({ onFinish }) => {
    const confirm = useConfirm();
    const { refreshUserData } = useContext(loggedInContext);
    const [data, setData] = useState(null);
    const [tab, setTab] = useState("appearances");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        getWardrobe().then((res) => (res?.error ? setMessage({ type: "error", text: res.error }) : setData(res)));
    }, []);

    const run = async (request, okText) => {
        setBusy(true);
        try {
            const res = await request();
            if (res?.error) return setMessage({ type: "error", text: res.error });
            setData(res);
            setMessage(okText ? { type: "ok", text: okText } : null);
            refreshUserData();
        } finally {
            setBusy(false);
        }
    };

    if (!data) return <Loading />;
    const current = data.appearances.find((a) => a.key === data.appearance);
    const currentTitle = data.titles.find((t) => t.key === data.title);
    const featured = data.featured && data.appearances.find((a) => a.key === data.featured.key);

    const wear = (a) => run(() => wearStyle({ appearance: a.key }), `Ahora vas de ${a.name}.`);
    const buy = async (a) => {
        const price = a.featuredPrice ?? a.price;
        if (!(await confirm({ title: `¿Comprar el aspecto ${a.name}?`, message: `Cuesta ${price} monedas.`, confirmLabel: "Comprar" }))) return;
        run(() => buyStyle("appearance", a.key), `¡${a.name} es tuyo! Ya puedes ponértelo.`);
    };

    const card = (a) => {
        const worn = a.key === data.appearance;
        const price = a.featuredPrice ?? a.price;
        return (
            <li key={a.key} className={"wardrobe-card" + (worn ? " worn" : "") + (a.owned ? "" : " locked")}>
                <TrainerSprite sprite={a.key} size={80} alt={a.name} />
                <strong>{a.name}</strong>
                {worn
                    ? <span className="chip wardrobe-card__worn"><Check size={14} aria-hidden="true" /> Puesto</span>
                    : a.owned
                        ? <button className="btn-primary" disabled={busy} onClick={() => wear(a)}>Ponérmelo</button>
                        : price != null
                            ? <button disabled={busy || data.money < price} onClick={() => buy(a)}>
                                <Coins size={14} aria-hidden="true" /> {price}{a.featuredPrice != null && <s className="muted"> {a.price}</s>}
                            </button>
                            : <small className="muted wardrobe-card__unlock"><Lock size={12} aria-hidden="true" /> {a.unlock}</small>}
            </li>
        );
    };

    return (
        <section className="page game-page wardrobe">
            <header className="panel game-head wardrobe-head">
                <TrainerSprite sprite={data.appearance} size={96} alt={current?.name || "Sin aspecto"} />
                <div>
                    <p className="muted">
                        {current ? <>Vas de <strong>{current.name}</strong>{currentTitle ? <> · «{currentTitle.name}»</> : null}.</> : "Todavía no has elegido tu aspecto: empieza por uno de los protagonistas."}
                    </p>
                </div>
            </header>
            <ScreenInfo><p>Cambiarte es gratis; los demás aspectos y títulos se compran o se ganan jugando. Los destacados cambian cada cierto tiempo.</p></ScreenInfo>
            <Toast message={message} onClose={() => setMessage(null)} />

            <nav className="segmented full sticky-bar" aria-label="Armario">
                <button className={tab === "appearances" ? "active" : ""} aria-pressed={tab === "appearances"} onClick={() => setTab("appearances")}><Shirt size={16} aria-hidden="true" /> Aspectos</button>
                <button className={tab === "titles" ? "active" : ""} aria-pressed={tab === "titles"} onClick={() => setTab("titles")}><Award size={16} aria-hidden="true" /> Títulos</button>
            </nav>

            {tab === "appearances" && <>
                {featured && !featured.owned &&
                    <section className="panel wardrobe-featured">
                        <TrainerSprite sprite={featured.key} size={80} alt={featured.name} />
                        <div>
                            <small><Sparkles size={13} aria-hidden="true" /> Destacado de hoy</small>
                            <strong>{featured.name}</strong>
                            <small className="muted">{featured.featuredPrice} monedas en lugar de {featured.price}</small>
                        </div>
                        <button className="btn-primary" disabled={busy || data.money < featured.featuredPrice} onClick={() => buy(featured)}>Comprar</button>
                    </section>}
                {SECTIONS.map(({ rarity, label, hint }) => {
                    const items = data.appearances.filter((a) => a.rarity === rarity);
                    if (items.length === 0) return null;
                    return (
                        <section key={rarity} className="panel">
                            <h2>{label} <small className="muted">{items.filter((a) => a.owned).length}/{items.length}{hint ? ` · ${hint}` : ""}</small></h2>
                            <ul className="wardrobe-grid">{items.map(card)}</ul>
                        </section>
                    );
                })}
            </>}

            {tab === "titles" &&
                <section className="panel">
                    <p className="muted small">El título se ve junto a tu nombre en la clasificación y en el estadio.</p>
                    <ul className="wardrobe-titles">
                        <li className={!data.title ? "worn" : ""}>
                            <span>Sin título</span>
                            {data.title ? <button className="btn-ghost" disabled={busy} onClick={() => run(() => wearStyle({ title: null }), "Te has quitado el título.")}>Quitar</button> : <span className="chip"><Check size={14} aria-hidden="true" /> Puesto</span>}
                        </li>
                        {data.titles.map((t) => (
                            <li key={t.key} className={(t.key === data.title ? "worn" : "") + (t.owned ? "" : " locked")}>
                                <span>«{t.name}»</span>
                                {t.key === data.title
                                    ? <span className="chip"><Check size={14} aria-hidden="true" /> Puesto</span>
                                    : t.owned
                                        ? <button className="btn-primary" disabled={busy} onClick={() => run(() => wearStyle({ title: t.key }), `Ahora eres «${t.name}».`)}>Ponérmelo</button>
                                        : t.price
                                            ? <button disabled={busy || data.money < t.price} onClick={async () => (await confirm({ title: `¿Comprar el título «${t.name}»?`, message: `Cuesta ${t.price} monedas.`, confirmLabel: "Comprar" })) && run(() => buyStyle("title", t.key), `¡Título «${t.name}» conseguido!`)}><Coins size={14} aria-hidden="true" /> {t.price}</button>
                                            : <small className="muted"><Lock size={12} aria-hidden="true" /> {t.unlock}</small>}
                            </li>
                        ))}
                    </ul>
                </section>}

            <p className="muted small wardrobe-credits">Sprites de entrenadores © Nintendo / Game Freak, recopilados por Pokémon Showdown.</p>

        </section>
    );
};

export default Wardrobe;

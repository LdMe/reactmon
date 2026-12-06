import { useEffect, useState } from "react";
import { CalendarClock, PartyPopper } from "lucide-react";
import { getEvents } from "../../utils/api/game";
import { typeLabel } from "../../components/types/Type";
import "./Game.css";

const MULTIPLIER_LABELS = { xp: "experiencia", money: "dinero", capture: "captura", shiny: "shiny" };
const dateTime = (d) => new Date(d).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Eventos activos y próximos (multiplicadores, pokemon especiales y productos en la tienda). */
const EventsBanner = () => {
    const [events, setEvents] = useState([]);
    useEffect(() => { getEvents().then((res) => Array.isArray(res) && setEvents(res)); }, []);
    if (events.length === 0) return null;
    const card = (e) => {
        const bonuses = Object.entries(e.multipliers || {}).filter(([, v]) => v !== 1).map(([k, v]) => `${MULTIPLIER_LABELS[k]} ×${v}`);
        return (
            <article key={`${e._id}-${e.start}`} className={"event-card" + (e.active ? " active" : "")}>
                {e.active ? <PartyPopper size={22} aria-hidden="true" /> : <CalendarClock size={22} aria-hidden="true" />}
                <div>
                    <strong>{e.name}</strong>
                    {e.description && <p>{e.description}</p>}
                    <small>
                        {e.active ? `Hasta el ${dateTime(e.end)}` : `Empieza el ${dateTime(e.start)}`}
                        {bonuses.length > 0 && ` · ${bonuses.join(", ")}`}
                        {e.types?.length > 0 && ` · Salen más: tipo ${e.types.map(typeLabel).join(", ")}`}
                        {e.species?.length > 0 && ` · Aparecen: ${e.species.join(", ")}`}
                        {(e.types?.length > 0 || e.species?.length > 0) && e.zones?.length > 0 && ` (${e.zones.join(", ")})`}
                        {e.shopItems?.length > 0 && ` · En la tienda: ${e.shopItems.map((s) => s.name).join(", ")}`}
                    </small>
                </div>
            </article>
        );
    };
    const active = events.filter((e) => e.active);
    const upcoming = events.filter((e) => !e.active);
    return (
        <section className="events-banner" aria-label="Eventos">
            {active.map(card)}
            {upcoming.length > 0 && (
                <details className="events-upcoming" open={active.length === 0}>
                    <summary><CalendarClock size={16} aria-hidden="true" /> Próximos eventos ({upcoming.length})</summary>
                    {upcoming.map(card)}
                </details>
            )}
        </section>
    );
};

export default EventsBanner;

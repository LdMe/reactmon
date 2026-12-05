import { useEffect, useState } from "react";
import { CalendarClock, PartyPopper } from "lucide-react";
import { getEvents } from "../../utils/api/game";
import "./Game.css";

const MULTIPLIER_LABELS = { xp: "experiencia", money: "dinero", capture: "captura", shiny: "shiny" };
const dateTime = (d) => new Date(d).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Eventos activos y próximos (multiplicadores, pokemon especiales y productos en la tienda). */
const EventsBanner = () => {
    const [events, setEvents] = useState([]);
    useEffect(() => { getEvents().then((res) => Array.isArray(res) && setEvents(res)); }, []);
    if (events.length === 0) return null;
    return (
        <section className="events-banner" aria-label="Eventos">
            {events.map((e) => {
                const bonuses = Object.entries(e.multipliers || {}).filter(([, v]) => v !== 1).map(([k, v]) => `${MULTIPLIER_LABELS[k]} ×${v}`);
                return (
                    <article key={e._id} className={"event-card" + (e.active ? " active" : "")}>
                        {e.active ? <PartyPopper size={22} aria-hidden="true" /> : <CalendarClock size={22} aria-hidden="true" />}
                        <div>
                            <strong>{e.name}</strong>
                            {e.description && <p>{e.description}</p>}
                            <small>
                                {e.active ? `Hasta el ${dateTime(e.end)}` : `Empieza el ${dateTime(e.start)}`}
                                {bonuses.length > 0 && ` · ${bonuses.join(", ")}`}
                                {e.species?.length > 0 && ` · Aparecen: ${e.species.join(", ")}${e.zones?.length ? ` (${e.zones.join(", ")})` : ""}`}
                                {e.shopItems?.length > 0 && ` · En la tienda: ${e.shopItems.map((s) => s.name).join(", ")}`}
                            </small>
                        </div>
                    </article>
                );
            })}
        </section>
    );
};

export default EventsBanner;

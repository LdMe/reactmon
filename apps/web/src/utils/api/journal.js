import fetchData from "./fetch";

/** Diario: { rumors, mail, unread, pendingRumors }. Al pedirlo llegan las cartas que ya tocan. */
export const getJournal = () => fetchData("/api/game/journal", "get");
/** Abrir una carta: { letter, received, ...diario } (received: adjuntos recogidos ahora). */
export const openLetter = (id) => fetchData(`/api/game/journal/mail/${encodeURIComponent(id)}/open`, "post");

import fetchData from "./fetch";

/** Diario: { rumors, mail, unread, pendingRumors }. Al pedirlo llegan las cartas que ya tocan. */
export const getJournal = () => fetchData("/api/game/journal", "get");
/** Abrir una carta: { letter, received, ...diario } (received: adjuntos recogidos ahora). */
export const openLetter = (id) => fetchData(`/api/game/journal/mail/${encodeURIComponent(id)}/open`, "post");

/** Lo que pasa en la zona: { offers, steps, secret } (encargos que te ofrecen, pasos que puedes hacer aquí y su secreto). */
export const getHere = () => fetchData("/api/game/here", "get");
export const acceptErrand = (id) => fetchData(`/api/game/errands/${encodeURIComponent(id)}/accept`, "post");
/** Hacer el paso de un encargo que toca aquí: { result: { text, done, outro, rewards, next }, offers, steps, secret } */
export const advanceErrand = (id) => fetchData(`/api/game/errands/${encodeURIComponent(id)}/advance`, "post");
/** Usar a tu pokemon en el secreto de la zona: { result: { title, text, rewards }, ... } */
export const solveSecret = (id) => fetchData(`/api/game/secrets/${encodeURIComponent(id)}`, "post");

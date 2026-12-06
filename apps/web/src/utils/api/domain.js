import fetchData from "./fetch";

/** Dominio de gimnasios (ver apps/api/src/domain.js). */
/** Todos los gimnasios con quién los defiende, los tuyos, tus noticias y estadísticas. */
export const getDomains = () => fetchData("/api/domain", "get");
/** Un gimnasio: defensores, premios y lo que puedes hacer (ocupar, retar, apostar). */
export const getDomain = (gymId) => fetchData(`/api/domain/${gymId}`, "get");
/** Dejar o cambiar defensores: { pokemonIds, stakes, personality } */
export const placeDefenders = (gymId, body) => fetchData(`/api/domain/${gymId}/place`, "post", body);
export const withdrawDefenders = (gymId) => fetchData(`/api/domain/${gymId}/withdraw`, "post");
export const markDomainNewsSeen = () => fetchData("/api/domain/news/seen", "post");

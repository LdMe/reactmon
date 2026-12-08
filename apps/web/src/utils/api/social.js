import fetchData from "./fetch";

/** Álbum de fotos y concurso semanal de Lía: { album, limit, host, contest, previous }. */
export const getAlbum = () => fetchData("/api/game/album", "get");
export const deletePhoto = (id) => fetchData(`/api/game/album/${encodeURIComponent(id)}`, "delete");
/** Presentar una foto al concurso de esta semana. Devuelve el álbum. */
export const submitPhoto = (id) => fetchData(`/api/game/album/${encodeURIComponent(id)}/submit`, "post");
/** Premio del concurso de la semana pasada: { rank, rewards, ...álbum }. */
export const claimContest = () => fetchData("/api/game/contest/claim", "post");

/** Meta de la comunidad: { current, previous, minShare, reward }. */
export const getCommunity = () => fetchData("/api/missions/community", "get");
export const claimCommunity = (week) => fetchData(`/api/missions/community/${encodeURIComponent(week)}/claim`, "post");

/** Tablón del Centro Pokémon: [{ id, username, species, zone, text, noted... }]. */
export const getBoard = () => fetchData("/api/game/board", "get");
/** Apuntar un aviso como rumor: { rumor, board, ...diario }. */
export const noteBoardPost = (id) => fetchData(`/api/game/board/${encodeURIComponent(id)}/note`, "post");

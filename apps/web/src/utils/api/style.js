import fetchData from "./fetch";

/** Armario: { appearance, title, money, featured, appearances: [...], titles: [...] } */
export const getWardrobe = () => fetchData("/api/style", "get");
export const buyStyle = (kind, key) => fetchData("/api/style/buy", "post", { kind, key });
/** { appearance?, title? } (title null = ninguno) */
export const wearStyle = (changes) => fetchData("/api/style", "put", changes);

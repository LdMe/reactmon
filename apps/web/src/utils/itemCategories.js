/** Categorías de objetos (pestañas de la tienda y filtro de la mochila). kinds null = el resto. */
export const ITEM_CATEGORIES = [
    { key: "heal", label: "Curación", kinds: ["heal", "revive", "pp", "cure"] },
    { key: "ball", label: "Balls", kinds: ["ball"] },
    { key: "moves", label: "MT", kinds: ["tm", "hm", "reminder"] },
    { key: "held", label: "Para equipar", kinds: ["held"] },
    { key: "field", label: "Exploración", kinds: ["incense", "lure"] },
    { key: "breeding", label: "Cría", kinds: ["breeding", "vitamin"] },
    { key: "other", label: "Evolución y más", kinds: null },
];

export const categoryOf = (item) => (ITEM_CATEGORIES.find((c) => c.kinds?.includes(item.kind)) || ITEM_CATEGORIES.at(-1)).key;

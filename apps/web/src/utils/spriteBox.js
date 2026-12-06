/**
 * Contorno real del dibujo de una imagen (lo que no es transparente): { x0, y0, x1, y1, w, h } o null.
 * Las imágenes fijas de PokeAPI (pokemon sin GIF animado) miden 96×96 con mucho margen transparente, y
 * distinto en cada una (del 6 % al 32 % por abajo): con el contorno se colocan y escalan igual que los GIF,
 * que ya vienen recortados. Se lee con una copia de la imagen pedida con CORS (la que se ve no se toca);
 * si el servidor no lo permite, null (y quien llama usa un ajuste aproximado).
 */
const cache = new Map();

const scan = (img) => {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
            if (data[(y * w + x) * 4 + 3] > 16) {
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
            }
        }
    }
    if (x1 < 0) return null;
    return { x0, y0, x1: x1 + 1, y1: y1 + 1, w, h };
};

export const contentBox = (src) => {
    if (!src) return Promise.resolve(null);
    if (!cache.has(src)) {
        cache.set(src, new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
                try { resolve(scan(img)); } catch { resolve(null); }
            };
            img.onerror = () => resolve(null);
            img.src = src;
        }));
    }
    return cache.get(src);
};

/** ¿Es un GIF animado (ya recortado al pokemon)? */
export const isAnimated = (src) => /\.gif(\?|$)/i.test(src || "");

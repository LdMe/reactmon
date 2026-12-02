/**
 * Prepara una imagen para subirla: la reduce a `maxWidth` como mucho y la pasa a WebP.
 * Así pesa poco (nginx-proxy corta por defecto lo que pase de 1 MB) y carga rápido en el móvil.
 * Los GIF y similares también se convierten (se queda el primer fotograma).
 */
export const prepareImage = async (file, { maxWidth = 1920, quality = 0.88 } = {}) => {
    if (!file?.type?.startsWith("image/")) throw new Error("Eso no es una imagen");
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxWidth / bitmap.width);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    // Pixel art: sin suavizar al reducir mucho se vería mal; al ampliar no se amplía nunca
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (!blob) throw new Error("El navegador no ha podido convertir la imagen");
    return blob;
};

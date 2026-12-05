/**
 * Calidad de un pokemon: la media de los multiplicadores de sus stats (0,75–1,25, ver statsController.js)
 * y su nota (C / B / A / S). Sin dependencias: la usan el modelo Pokemon y la valoración.
 */
export const GRADES = [
    { grade: 'S', min: 1.15 },
    { grade: 'A', min: 1.05 },
    { grade: 'B', min: 0.95 },
    { grade: 'C', min: -Infinity },
];

export const qualityOf = (pokemon) => {
    const values = (pokemon?.stats || []).map((s) => Number(s?.multiplier)).filter((n) => Number.isFinite(n) && n > 0);
    if (values.length === 0) return 1;
    return values.reduce((a, b) => a + b, 0) / values.length;
};

export const gradeOf = (quality) => GRADES.find((g) => quality >= g.min).grade;

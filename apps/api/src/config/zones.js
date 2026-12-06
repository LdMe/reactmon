/** Generaciones que pueden salir en una zona. Sin valor (zonas antiguas): solo la 1ª. Sin dependencias. */
export const zoneGenerations = (zone) => (zone?.generations?.length ? zone.generations : [1]);

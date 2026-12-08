/**
 * Lo que te cuenta la gente al darte un rumor (ver src/journal.js), según la hora de la que hablan: day (solo
 * sale de día), night (solo de noche) o any. {species}: el pokemon. Se pueden cambiar desde el panel (ver
 * src/story.js).
 */
export const RUMOR_LINES = {
    day: [
        'Esta mañana he visto un {species} por aquí. Creo que solo sale de día.',
        '¿Te lo puedes creer? He visto un {species} a plena luz del día, aquí mismo.',
        'Si vienes de día, busca bien: yo he visto un {species} rondando por la zona.',
    ],
    night: [
        'Anoche vi un {species} por esta zona. Parece que solo sale de noche.',
        'De noche, por aquí, se ve a veces un {species}. Yo lo vi ayer, cuando ya no había nadie.',
        'No te lo vas a creer, pero anoche un {species} me miraba desde la oscuridad. Aquí mismo.',
    ],
    any: [
        'He visto un {species} por aquí. ¡No se ve todos los días!',
        '¿Sabías que por esta zona hay {species}? Yo vi uno, pero se me escapó.',
        'Llevo días buscando un {species} por aquí. Lo vi una vez y desde entonces nada. ¡A ver si tienes más suerte!',
    ],
};

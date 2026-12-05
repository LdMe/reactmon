import "./TrainerSprite.css";

/**
 * Sprite de un entrenador (aspecto del catálogo, ver content/appearances.js en la API).
 * Las imágenes están en /trainers/<clave>.png (80×80, estilo Negro/Blanco). Sin aspecto: silueta.
 */
const TrainerSprite = ({ sprite, size = 48, className = "", alt = "" }) => (
    sprite
        ? <img className={"trainer-sprite " + className} src={`/trainers/${sprite}.png`} width={size} height={size} alt={alt} loading="lazy" />
        : <span className={"trainer-sprite trainer-sprite--empty " + className} style={{ width: size, height: size }} aria-hidden={!alt} title={alt || undefined}>?</span>
);

export default TrainerSprite;

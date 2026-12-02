import { getName } from "../../utils/utils";
import "./Type.css";
/** Nombres en castellano para cuando el tipo llega sin traducciones (solo { name }). */
const TYPE_ES = {
    normal: "Normal", fire: "Fuego", water: "Agua", grass: "Planta", electric: "Eléctrico", ice: "Hielo",
    fighting: "Lucha", poison: "Veneno", ground: "Tierra", flying: "Volador", psychic: "Psíquico", bug: "Bicho",
    rock: "Roca", ghost: "Fantasma", dragon: "Dragón", dark: "Siniestro", steel: "Acero", fairy: "Hada",
};
export const typeLabel = (type) => {
    const name = type?.name ?? type;
    const translated = type?.names?.length ? getName(type, "es") : null;
    return translated || TYPE_ES[name] || name;
};

const Type = ({ type }) => {
    const name = type?.name ?? type;
    return <span key={name} className={name + " type__name"}>{typeLabel(type)}</span>
}

export default Type;
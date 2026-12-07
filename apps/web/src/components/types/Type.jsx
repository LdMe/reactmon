import { typeLabel } from "../../utils/types";
import "./Type.css";
const Type = ({ type }) => {
    const name = type?.name ?? type;
    return <span key={name} className={name + " type__name"}>{typeLabel(type)}</span>
}

export default Type;
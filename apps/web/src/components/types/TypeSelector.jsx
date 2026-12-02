import { useState, useEffect } from 'react'
import { getTypes } from '../../utils/fetchPokemons'
import Type from './Type';

/** Filtro por tipos: los seleccionados se resaltan; sin ninguno se muestran todos. */
const TypeSelector = ({ onChange, selectedTypes = [] }) => {
    const [types, setTypes] = useState([]);
    useEffect(() => {
        getTypes().then((types) => {
            if (Array.isArray(types)) setTypes(types);
        })
    }, []);
    const isSelected = (type) => selectedTypes.some((t) => t.name === type.name);
    const handleSelectType = (type) => {
        if (isSelected(type)) {
            onChange(selectedTypes.filter((t) => t.name !== type.name));
        }
        else {
            onChange([...selectedTypes, type]);
        }
    }
    return (
        <div className="type-selector">
            <div className="type-selector__head">
                <span className="muted">Filtrar por tipo</span>
                {selectedTypes.length > 0 &&
                    <button className="btn-ghost type-selector__clear" onClick={() => onChange([])}>Quitar filtros</button>}
            </div>
            <div className={"types-list" + (selectedTypes.length > 0 ? " filtering" : "")}>
                {types.map((type) => (
                    <button key={type.name} type="button" className={"type-toggle" + (isSelected(type) ? " active" : "")}
                        onClick={() => handleSelectType(type)} aria-pressed={isSelected(type)}>
                        <Type type={type} />
                    </button>
                ))}
            </div>
        </div>
    )
}

export default TypeSelector

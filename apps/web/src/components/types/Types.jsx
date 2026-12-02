import Type from "./Type"

const Types = ({ types }) => {
    return (
        <div className="types">
            {types.map((type) => <Type key={type.name} type={type} />)}
        </div>
    )
}

export default Types

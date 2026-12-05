/** Sexo de un pokemon: ♂, ♀ o nada (sin sexo, o de antes de que existiera). */
const GenderIcon = ({ gender }) => {
    if (gender === "male") return <span className="gender-icon male" title="Macho" aria-label="macho">♂</span>;
    if (gender === "female") return <span className="gender-icon female" title="Hembra" aria-label="hembra">♀</span>;
    return null;
};

export default GenderIcon;

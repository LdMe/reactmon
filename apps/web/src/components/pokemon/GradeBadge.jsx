/** Nota de calidad de un pokemon (C / B / A / S): la media de los multiplicadores de sus stats. */
const GradeBadge = ({ grade, className = "" }) => (grade
    ? <span className={`grade-badge grade-${grade} ${className}`} title={`Calidad ${grade}`} aria-label={`calidad ${grade}`}>{grade}</span>
    : null);

export default GradeBadge;

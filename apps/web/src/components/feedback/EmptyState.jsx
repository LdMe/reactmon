import "./Feedback.css";

/**
 * Nada que enseñar: icono, título y texto, y si tiene sentido una acción ("Ir a la tienda").
 * bare: sin panel (dentro de otro panel). action: { label, onClick, icon }.
 */
const EmptyState = ({ icon: Icon = null, title = null, children = null, action = null, bare = false }) => (
    <div className={"empty-block" + (bare ? "" : " panel")}>
        {Icon && <Icon size={36} aria-hidden="true" />}
        {title && <strong>{title}</strong>}
        {children && <p>{children}</p>}
        {action &&
            <button type="button" className="btn-primary" onClick={action.onClick}>
                {action.icon && <action.icon size={18} aria-hidden="true" />} {action.label}
            </button>}
    </div>
);

export default EmptyState;

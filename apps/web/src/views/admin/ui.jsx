/** Componentes comunes del panel de administración (lógica compartida en adminUtils.js). */
import { ArrowLeft, Search } from "lucide-react";
import { useConfirm } from "../../components/feedback/useFeedback";

/** Campo con etiqueta y ayuda opcional. */
export const Field = ({ label, hint, children, wide = false }) => (
    <label className={"admin-field" + (wide ? " wide" : "")}>
        <span className="admin-field__label">{label}</span>
        {children}
        {hint && <small className="admin-field__hint">{hint}</small>}
    </label>
);

/**
 * Input numérico que permite vacío (null).
 * El navegador solo da por buenos `min + k·step` (con mínimo 0,1 y paso 0,5, el 3 no valía), así que
 * el campo acepta cualquier valor (`step="any"`) y las flechas (botones y teclado) suman el paso a mano.
 */
export const NumberInput = ({ value, onChange, min, max, step = 1, placeholder, allowEmpty = false, ...rest }) => {
    const decimals = String(step).split(".")[1]?.length || 0;
    const clamp = (n) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    const nudge = (direction) => {
        const current = Number(value);
        const base = Number.isFinite(current) && value !== "" && value !== null ? current : (min ?? 0);
        onChange(clamp(Number((base + direction * step).toFixed(decimals))));
    };
    return (
        <input
            type="number"
            inputMode={step < 1 ? "decimal" : "numeric"}
            value={value ?? ""}
            min={min}
            max={max}
            step="any"
            placeholder={placeholder}
            onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") return onChange(allowEmpty ? null : "");
                onChange(Number(raw));
            }}
            onKeyDown={(e) => {
                if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                    e.preventDefault();
                    nudge(e.key === "ArrowUp" ? 1 : -1);
                }
            }}
            // La rueda del ratón sobre un campo enfocado cambiaba el número sin querer
            onWheel={(e) => e.currentTarget.blur()}
            {...rest}
        />
    );
};

/**
 * Botón para acciones peligrosas: pide confirmación con la ventana del juego.
 * confirmText: la pregunta; si lleva una explicación delante («Se borra X para siempre. ¿Seguro?»),
 * esa parte sale como texto de la ventana.
 */
export const ConfirmButton = ({ onConfirm, children, confirmText = "¿Seguro?", className = "", disabled, icon: Icon }) => {
    const confirm = useConfirm();
    const label = typeof children === "string" ? children : null;
    const handleClick = async () => {
        const parts = confirmText.match(/[^.?!]+[.?!]*/g)?.map((p) => p.trim()).filter(Boolean) || [confirmText];
        const question = parts.at(-1);
        const title = question === "¿Seguro?" && label ? `¿${label}?` : question;
        const message = parts.slice(0, -1).join(" ") || null;
        if (await confirm({ title, message, confirmLabel: label || "Sí", danger: true })) onConfirm();
    };
    return (
        <button type="button" className={"btn-danger " + className} onClick={handleClick} disabled={disabled}>
            {Icon && <Icon size={16} aria-hidden="true" />} {children}
        </button>
    );
};

export const SearchBox = ({ value, onChange, placeholder = "Buscar..." }) => (
    <div className="admin-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
);

/**
 * Lista + editor. En PC van en dos columnas; en móvil se ve uno u otro
 * (con `selected` se muestra el editor y un botón para volver a la lista).
 */
export const MasterDetail = ({ list, detail, selected, onBack, backLabel = "Volver a la lista" }) => (
    <div className={"master-detail" + (selected ? " has-selection" : "")}>
        <div className="master-detail__list">{list}</div>
        <div className="master-detail__detail">
            {selected && (
                <button type="button" className="btn-ghost master-detail__back" onClick={onBack}>
                    <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
                </button>
            )}
            {detail}
        </div>
    </div>
);

export const EmptyDetail = ({ icon: Icon, title, text, action }) => (
    <div className="panel admin-empty">
        {Icon && <Icon size={40} aria-hidden="true" />}
        <h3>{title}</h3>
        {text && <p className="muted">{text}</p>}
        {action}
    </div>
);

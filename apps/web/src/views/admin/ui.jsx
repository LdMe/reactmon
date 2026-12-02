/** Componentes comunes del panel de administración (lógica compartida en adminUtils.js). */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Search } from "lucide-react";

export const Toast = ({ toast }) => {
    if (!toast) return null;
    return (
        <p key={toast.id} className={"admin-toast " + toast.type} role="status">
            {toast.type === "ok" && <Check size={18} aria-hidden="true" />} {toast.text}
        </p>
    );
};

/** Campo con etiqueta y ayuda opcional. */
export const Field = ({ label, hint, children, wide = false }) => (
    <label className={"admin-field" + (wide ? " wide" : "")}>
        <span className="admin-field__label">{label}</span>
        {children}
        {hint && <small className="admin-field__hint">{hint}</small>}
    </label>
);

/** Input numérico que permite vacío (null). */
export const NumberInput = ({ value, onChange, min, max, step = 1, placeholder, allowEmpty = false, ...rest }) => (
    <input
        type="number"
        inputMode={step < 1 ? "decimal" : "numeric"}
        value={value ?? ""}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        onChange={(e) => {
            const raw = e.target.value;
            if (raw === "") return onChange(allowEmpty ? null : "");
            onChange(Number(raw));
        }}
        {...rest}
    />
);

/** Botón para acciones peligrosas: el primer toque pide confirmación. */
export const ConfirmButton = ({ onConfirm, children, confirmText = "¿Seguro? Toca otra vez", className = "", disabled, icon: Icon }) => {
    const [armed, setArmed] = useState(false);
    const timer = useRef(null);
    useEffect(() => () => clearTimeout(timer.current), []);
    const handleClick = () => {
        if (!armed) {
            setArmed(true);
            timer.current = setTimeout(() => setArmed(false), 3500);
            return;
        }
        clearTimeout(timer.current);
        setArmed(false);
        onConfirm();
    };
    return (
        <button type="button" className={"btn-danger " + className + (armed ? " armed" : "")} onClick={handleClick} disabled={disabled}>
            {Icon && <Icon size={16} aria-hidden="true" />} {armed ? confirmText : children}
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

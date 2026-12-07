import { useState } from "react";
import loggedInContext from "../context/loggedInContext";
import { useContext } from "react";
import '../styles/Login.css';
import { useToast } from "../components/feedback/useFeedback";
import { ArrowLeft, KeyRound, LogIn, Skull, User, UserPlus } from "lucide-react";
const VITE_BACKEND_HOST = import.meta.env.VITE_BACKEND_HOST;
const Login = ({ onFinish }) => {
    const notify = useToast();
    const [isRegister, setIsRegister] = useState(false);
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [passwordConfirm, setPasswordConfirm] = useState("");
    const [ironMan, setIronMan] = useState(false);
    const { login } = useContext(loggedInContext);

    const handleLogin = async () => {
        try {

            const VITE_BACKEND_HOST = import.meta.env.VITE_BACKEND_HOST;
            const response = await fetch(VITE_BACKEND_HOST + "/api/user/login", {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ username, password })
            });
            if (response.status === 401 || response.status === 400) {
                throw new Error("Usuario o contraseña incorrectos");
            }
            if (response.status === 429) {
                throw new Error("Demasiados intentos, prueba más tarde");
            }
            if (response.status === 500) {
                throw new Error("Error al conectar con el servidor");
            }
            const data = await response.json();
            if (data.error) {
                notify("error", data.error);
            }
            else {

                login(data.user);
                onFinish("map");
            }
        }
        catch (e) {
            notify("error", e.message || "Error al conectar con el servidor");

        }
    }
    const handleRegister = async () => {
        try {
            if (password !== passwordConfirm) {
                notify("error", "Las contraseñas no coinciden");
                return;
            }
            const response = await fetch(VITE_BACKEND_HOST + "/api/user/register", {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ username, password, passwordConfirm, ironMan })
            });
            if (response.status === 401) {
                throw new Error("La contraseña no coincide");
            }
            if (response.status === 400 || response.status === 429) {
                // validación de usuario/contraseña o demasiados intentos: el servidor explica el motivo
                const { error } = await response.json();
                throw new Error(error);
            }
            if (response.status === 500) {
                throw new Error("Error al conectar con el servidor");
            }
            if (response.status === 409) {
                throw new Error("El usuario ya existe");
            }
            setIsRegister(false);
        }
        catch (e) {
            notify("error", e.message || "Error al conectar con el servidor");
        }
    }
    const handleSubmit = (e) => {
        e.preventDefault();
        isRegister ? handleRegister() : handleLogin();
    };
    return (
        <section className="page login-page">
            <form className="panel login-card" onSubmit={handleSubmit}>
                <img className="login-card__logo" src="/reactmon.png" alt="Reactmon" />
                {/* Entrar o crear cuenta: pestañas como las del resto del juego */}
                <div className="segmented full login-card__tabs" role="tablist" aria-label="Cuenta">
                    <button type="button" role="tab" aria-selected={!isRegister} className={!isRegister ? "active" : ""} onClick={() => setIsRegister(false)}>
                        <LogIn size={16} aria-hidden="true" /> Entrar
                    </button>
                    <button type="button" role="tab" aria-selected={isRegister} className={isRegister ? "active" : ""} onClick={() => setIsRegister(true)}>
                        <UserPlus size={16} aria-hidden="true" /> Crear cuenta
                    </button>
                </div>
                <p className="muted login-card__intro">{isRegister ? "Elige un nombre y una contraseña de al menos 8 caracteres." : "Bienvenido de nuevo, entrenador. Entra para seguir tu aventura."}</p>

                <label className="login-field">
                    <span>Nombre de usuario</span>
                    <span className="login-field__input">
                        <User size={18} aria-hidden="true" />
                        <input type="text" id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
                    </span>
                </label>
                <label className="login-field">
                    <span>Contraseña</span>
                    <span className="login-field__input">
                        <KeyRound size={18} aria-hidden="true" />
                        <input type="password" id="password" autoComplete={isRegister ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
                    </span>
                </label>
                {isRegister &&
                    <>
                        <label className="login-field">
                            <span>Repite la contraseña</span>
                            <span className="login-field__input">
                                <KeyRound size={18} aria-hidden="true" />
                                <input type="password" id="passwordConfirm" autoComplete="new-password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} />
                            </span>
                        </label>
                        {/* Iron Man: una opción con su explicación, como un interruptor */}
                        <label className={"login-ironman" + (ironMan ? " on" : "")} htmlFor="ironMan">
                            <span className="game-tile__icon"><Skull size={18} aria-hidden="true" /></span>
                            <span className="login-ironman__text">
                                <strong>Modo Iron Man</strong>
                                <small className="muted">Si todo tu equipo se debilita, empiezas de cero.</small>
                            </span>
                            <input type="checkbox" role="switch" id="ironMan" className="switch" checked={ironMan} onChange={(e) => setIronMan(e.target.checked)} />
                        </label>
                    </>
                }
                <button type="submit" className="btn-primary login-card__submit">{isRegister ? <><UserPlus size={20} aria-hidden="true" /> Crear cuenta</> : <><LogIn size={20} aria-hidden="true" /> Entrar</>}</button>
                <button type="button" className="btn-ghost login-card__back" onClick={() => onFinish("map")}><ArrowLeft size={16} aria-hidden="true" /> Volver a la portada</button>
            </form>
        </section>
    )
}

export default Login;
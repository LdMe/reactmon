import { useState } from "react";
import loggedInContext from "../context/loggedInContext";
import { useContext } from "react";
import '../styles/Login.css';
import { useToast } from "../components/feedback/Feedback";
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
                <h1>{isRegister ? "Crea tu cuenta" : "Bienvenido, entrenador"}</h1>
                <p className="muted">{isRegister ? "Elige un nombre y una contraseña de al menos 8 caracteres." : "Entra para seguir tu aventura."}</p>

                <div className="field">
                    <label htmlFor="username">Nombre de usuario</label>
                    <input type="text" id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
                </div>
                <div className="field">
                    <label htmlFor="password">Contraseña</label>
                    <input type="password" id="password" autoComplete={isRegister ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                {isRegister &&
                    <>
                        <div className="field">
                            <label htmlFor="passwordConfirm">Confirmar contraseña</label>
                            <input type="password" id="passwordConfirm" autoComplete="new-password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} />
                        </div>
                        <label className="check" htmlFor="ironMan" title="Si tus pokemons se debilitan, empiezas de 0">
                            <input type="checkbox" id="ironMan" checked={ironMan} onChange={(e) => setIronMan(e.target.checked)} />
                            <span>
                                Modo Iron Man
                                <small className="muted">Si todo tu equipo se debilita, empiezas de cero.</small>
                            </span>
                        </label>
                    </>
                }
                <button type="submit" className="btn-primary">{isRegister ? "Registrarse" : "Entrar"}</button>
                <button type="button" onClick={() => setIsRegister(!isRegister)}>{isRegister ? "Ya tengo cuenta" : "Crear cuenta"}</button>
                <button type="button" className="btn-ghost" onClick={() => onFinish("map")}>Volver</button>
            </form>
        </section>
    )
}

export default Login;
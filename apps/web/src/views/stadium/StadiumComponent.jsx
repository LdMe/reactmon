import { useEffect, useState, useContext } from "react";
import pokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import socketContext from "../../context/socketContext";
import Pokemon from "../../components/pokemon/PokemonComponent";
import StadiumUserComponent from "./StadiumUserComponent";
import PvpCombat from "./PvpCombat";
import "./Stadium.css";

const MODES = {
    level50: "Todos a nivel 50 (stats igualadas)",
    real: "Niveles y stats reales",
};

/**
 * Estadio: lista de jugadores conectados, retos y combate PvP.
 * El combate lo resuelve el servidor (ver PvpCombat).
 */
const Stadium = ({ onFinish }) => {
    const { misPokemons } = useContext(pokemonContext);
    const { getUserName } = useContext(loggedInContext);
    const socket = useContext(socketContext);
    const myUsername = getUserName();
    const [users, setUsers] = useState([]);
    const [battle, setBattle] = useState(null);
    const [mode, setMode] = useState("level50");

    useEffect(() => {
        const handleMembers = (members) => setUsers(members.filter((u) => u !== myUsername));
        const handleJoin = (username) => {
            if (username !== myUsername) setUsers((list) => (list.includes(username) ? list : [...list, username]));
        };
        const handleLeave = (username) => setUsers((list) => list.filter((u) => u !== username));
        const handleAskToFight = ({ from: username, mode }) => {
            if (confirm(`${username} quiere luchar contigo (${MODES[mode]}). ¿Aceptas?`)) {
                socket.emit("accept-fight", { username }, (res) => {
                    if (res?.error) alert(res.error);
                });
            } else {
                socket.emit("reject-fight", { username });
            }
        };
        const handleRejectFight = (username) => alert(`${username} ha rechazado el combate`);
        const handleStart = (view) => setBattle(view);

        socket.on("members", handleMembers);
        socket.on("join", handleJoin);
        socket.on("leave", handleLeave);
        socket.on("ask-to-fight", handleAskToFight);
        socket.on("reject-fight", handleRejectFight);
        socket.on("pvp-start", handleStart);

        socket.emit("join", { room: "main" });
        // ¿Había un combate a medias (recarga de página, reconexión)?
        socket.emit("pvp-current", (res) => {
            if (res?.battle) setBattle(res.battle);
        });
        return () => {
            socket.emit("leave", { room: "main" });
            socket.off("members", handleMembers);
            socket.off("join", handleJoin);
            socket.off("leave", handleLeave);
            socket.off("ask-to-fight", handleAskToFight);
            socket.off("reject-fight", handleRejectFight);
            socket.off("pvp-start", handleStart);
        };
    }, [socket, myUsername]);

    const handleChallenge = (username) => {
        socket.emit("ask-to-fight", { username, mode });
        alert(`Has retado a ${username} (${MODES[mode]}). Esperando respuesta...`);
    };

    if (battle) {
        return <PvpCombat key={battle._id} socket={socket} initial={battle} onFinish={() => setBattle(null)} />;
    }
    return (
        <section className="page stadium">
            <section className="panel stadium__intro">
                <h1>Estadio</h1>
                <p className="muted">Reta a otros entrenadores conectados. Se lucha con la vida llena y tus pokemon no pierden vida ni se debilitan.</p>
                <div className="segmented full" role="radiogroup" aria-label="Modo de los combates que propongas">
                    {Object.entries(MODES).map(([value, label]) => (
                        <label key={value} className={mode === value ? "active" : ""}>
                            <input type="radio" name="pvp-mode" value={value} checked={mode === value} onChange={() => setMode(value)} />
                            {label}
                        </label>
                    ))}
                </div>
            </section>

            <section className="panel">
                <h2>Entrenadores conectados</h2>
                {users.length === 0
                    ? <p className="empty-state">No hay nadie más en el estadio ahora mismo.</p>
                    : <div className="user-list">
                        {users.map((user) => (
                            <StadiumUserComponent
                                key={user}
                                username={user}
                                onClick={(e) => { e.stopPropagation(); handleChallenge(user); }}
                            />
                        ))}
                    </div>
                }
            </section>

            <section className="panel">
                <h2>Mi equipo</h2>
                <section className="pokemon-container">
                    {misPokemons.map((pokemon) => (
                        <Pokemon
                            key={pokemon._id}
                            data={pokemon}
                            showJustLevel={true}
                            showHp={false}
                            isCombat={false}
                        />
                    ))}
                </section>
            </section>
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Stadium;

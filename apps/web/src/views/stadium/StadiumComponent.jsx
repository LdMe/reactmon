import { useEffect, useState, useContext } from "react";
import pokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import socketContext from "../../context/socketContext";
import Pokemon from "../../components/pokemon/PokemonComponent";
import StadiumUserComponent from "./StadiumUserComponent";
import PvpCombat from "./PvpCombat";
import "./Stadium.css";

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

    useEffect(() => {
        const handleMembers = (members) => setUsers(members.filter((u) => u !== myUsername));
        const handleJoin = (username) => {
            if (username !== myUsername) setUsers((list) => (list.includes(username) ? list : [...list, username]));
        };
        const handleLeave = (username) => setUsers((list) => list.filter((u) => u !== username));
        const handleAskToFight = (username) => {
            if (confirm(`${username} quiere luchar contigo. ¿Aceptas?`)) {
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
        socket.emit("ask-to-fight", { username });
        alert(`Has retado a ${username}. Esperando respuesta...`);
    };

    if (battle) {
        return <PvpCombat key={battle._id} socket={socket} initial={battle} onFinish={() => setBattle(null)} />;
    }
    return (
        <section className="stadium">
            <h1>Estadio</h1>
            <p>Los combates son a nivel 50 con la vida llena: tus pokemon no se debilitan ni pierden vida.</p>
            <h2>Mis pokemons</h2>
            <section className="pokemons-container">
                {misPokemons.map((pokemon) => (
                    <Pokemon
                        key={pokemon._id}
                        data={pokemon}
                        showJustLevel={true}
                        isCombat={false}
                    />
                ))}
            </section>
            <h2>Usuarios</h2>
            {users.length === 0 && <p>No hay nadie más en el estadio.</p>}
            {users.map((user) => (
                <StadiumUserComponent
                    key={user}
                    username={user}
                    onClick={(e) => { e.stopPropagation(); handleChallenge(user); }}
                />
            ))}
            <section className="pokemon-buttons button-footer">
                <button onClick={() => onFinish("map")}>Volver</button>
            </section>
        </section>
    );
};

export default Stadium;

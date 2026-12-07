import { Users } from "lucide-react";
import { useEffect, useState, useContext } from "react";
import pokemonContext from "../../context/pokemonContext";
import loggedInContext from "../../context/loggedInContext";
import socketContext from "../../context/socketContext";
import PokeSlot from "../../components/pokemon/PokeSlot";
import PokemonSheet from "../../components/pokemon/PokemonSheet";
import StadiumUserComponent from "./StadiumUserComponent";
import PvpCombat from "./PvpCombat";
import "./Stadium.css";
import { useConfirm, useToast } from "../../components/feedback/useFeedback";
import EmptyState from "../../components/feedback/EmptyState";
import { ScreenInfo } from "../../context/shellContext";

const MODES = {
    level50: "Todos a nivel 50 (stats igualadas)",
    real: "Niveles y stats reales",
};

/**
 * Estadio: lista de jugadores conectados, retos y combate PvP.
 * El combate lo resuelve el servidor (ver PvpCombat).
 */
const Stadium = ({ onFinish }) => {
    const confirm = useConfirm();
    const notify = useToast();
    const { misPokemons } = useContext(pokemonContext);
    const { getUserName } = useContext(loggedInContext);
    const socket = useContext(socketContext);
    const myUsername = getUserName();
    const [users, setUsers] = useState([]);
    const [battle, setBattle] = useState(null);
    const [mode, setMode] = useState("level50");
    const [sheet, setSheet] = useState(null); // ficha de un pokemon: { list, index, where }

    useEffect(() => {
        const handleMembers = (members) => setUsers(members.filter((u) => u !== myUsername));
        const handleJoin = (username) => {
            if (username !== myUsername) setUsers((list) => (list.includes(username) ? list : [...list, username]));
        };
        const handleLeave = (username) => setUsers((list) => list.filter((u) => u !== username));
        const handleAskToFight = async ({ from: username, mode }) => {
            if (await confirm({ title: `${username} quiere luchar`, message: `Modo: ${MODES[mode]}.`, confirmLabel: "Aceptar", cancelLabel: "Rechazar" })) {
                socket.emit("accept-fight", { username }, (res) => {
                    if (res?.error) notify("error", res.error);
                });
            } else {
                socket.emit("reject-fight", { username });
            }
        };
        const handleRejectFight = (username) => notify("info", `${username} ha rechazado el combate.`);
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
    }, [socket, myUsername, confirm, notify]);

    const handleChallenge = (username) => {
        socket.emit("ask-to-fight", { username, mode });
        notify("info", `Has retado a ${username} (${MODES[mode]}). Esperando respuesta...`);
    };

    if (battle) {
        return <PvpCombat key={battle._id} socket={socket} initial={battle} onFinish={() => setBattle(null)} />;
    }
    return (
        <section className="page stadium">
            <ScreenInfo><p>Reta a otros entrenadores conectados. Se lucha con la vida llena y tus pokemon no pierden vida ni se debilitan.</p></ScreenInfo>
            <section className="panel stadium__intro">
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
                    ? <EmptyState bare icon={Users} title="No hay nadie más en el estadio">Cuando entre otro entrenador aparecerá aquí.</EmptyState>
                    : <div className="user-list">
                        {users.map((user) => (
                            <StadiumUserComponent
                                key={user}
                                username={user}
                                onClick={(e) => { e.stopPropagation(); handleChallenge(user); }}
                                onShow={(list, index, owner) => setSheet({ list, index, where: `Equipo de ${owner}` })}
                            />
                        ))}
                    </div>
                }
            </section>

            <section className="panel">
                <h2>Mi equipo</h2>
                <ul className="slot-strip" aria-label="Mi equipo">
                    {misPokemons.map((pokemon, i) => (
                        <li key={pokemon._id}>
                            <PokeSlot pokemon={pokemon} variant="team" showHp={false} lead={i === 0}
                                onClick={() => setSheet({ list: misPokemons, index: i, where: "Tu equipo" })} />
                        </li>
                    ))}
                </ul>
                <p className="muted small">Se lucha con la vida llena. Para cambiar el orden o quién va, ve a Pokémon.</p>
            </section>

            {sheet &&
                <PokemonSheet list={sheet.list} index={sheet.index} where={sheet.where} onIndex={(index) => setSheet({ ...sheet, index })}
                    onClose={() => setSheet(null)} pokemonProps={{ showHp: false, showJustLevel: true }} showSellPrice={false} />}
        </section>
    );
};

export default Stadium;

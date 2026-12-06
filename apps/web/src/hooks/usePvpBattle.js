import { useEffect, useRef, useState } from "react";
import { replayEvents, cap } from "../utils/battleEvents";

/**
 * Combate PvP. El servidor espera a que los dos jugadores elijan y envía a cada uno
 * el turno resuelto ('pvp-turn') desde su punto de vista.
 */
const usePvpBattle = (socket, initial, { onEnd } = {}) => {
    const [battle, setBattle] = useState(initial);
    const [view, setView] = useState({ player: initial.me.active, enemy: initial.rival.active, weather: initial.field?.weather?.type || null });
    const [message, setMessage] = useState(`¡${initial.rival.username} saca a ${cap(initial.rival.active.name)}!`);
    const [busy, setBusy] = useState(initial.waitingForRival);
    const [rivalReady, setRivalReady] = useState(false);
    const viewRef = useRef(view);
    viewRef.current = view;
    const onEndRef = useRef(onEnd);
    onEndRef.current = onEnd;

    useEffect(() => {
        const apply = (state) => {
            setBattle(state);
            setView({ player: state.me.active, enemy: state.rival.active, weather: state.field?.weather?.type || null });
        };
        const handleTurn = async ({ events, battle: final }) => {
            setRivalReady(false);
            await replayEvents(events, {
                view: viewRef.current,
                setView,
                setMessage,
                findPokemon: (side, event) => {
                    const team = side === "enemy" ? final.rival.team : final.me.team;
                    return (event.index !== undefined ? team.find((p) => p.index === event.index) : null)
                        || team.find((p) => p.name === event.pokemon);
                },
            });
            apply(final);
            if (final.status !== "active") {
                onEndRef.current?.(final);
                return;
            }
            // Si ya había elegido (el rival estaba sacando a otro pokemon), sigue esperando
            setBusy(Boolean(final.waitingForRival));
        };
        const handleRivalReady = () => setRivalReady(true);
        const handleRivalDisconnected = ({ username, graceMs }) =>
            setMessage(`${username} se ha desconectado. Si no vuelve en ${Math.round(graceMs / 1000)} s, ganas.`);
        const handleRivalReconnected = (username) => setMessage(`${username} ha vuelto.`);

        socket.on("pvp-turn", handleTurn);
        socket.on("pvp-rival-ready", handleRivalReady);
        socket.on("pvp-rival-disconnected", handleRivalDisconnected);
        socket.on("pvp-rival-reconnected", handleRivalReconnected);
        return () => {
            socket.off("pvp-turn", handleTurn);
            socket.off("pvp-rival-ready", handleRivalReady);
            socket.off("pvp-rival-disconnected", handleRivalDisconnected);
            socket.off("pvp-rival-reconnected", handleRivalReconnected);
        };
    }, [socket]);

    const act = (action) => {
        if (busy && action.type !== "surrender") return;
        setBusy(true);
        socket.emit("pvp-action", { battleId: battle._id, action }, (res) => {
            if (res?.error) {
                setMessage(res.error);
                setBusy(false);
                return;
            }
            if (res?.waiting) setMessage(`Esperando a ${battle.rival.username}...`);
        });
    };

    return {
        battle,
        player: view.player,
        enemy: view.enemy,
        message,
        busy,
        rivalReady,
        fx: view.fx || null,
        weather: view.weather || null,
        locked: Boolean(battle?.locked),
        attack: (moveIndex) => act({ type: "move", moveIndex }),
        swap: (index) => act({ type: "swap", index }),
        // Cambio sin gastar turno: 'replace' (ha caído el tuyo) o 'free-switch' (ha caído el del rival)
        choice: battle?.status === "active" ? battle?.choice || null : null,
        rivalChoosing: Boolean(battle?.rivalChoosing),
        switchTo: (index) => act({ type: "switch", index }),
        keep: () => act({ type: "switch" }),
        surrender: () => act({ type: "surrender" }),
    };
};

export default usePvpBattle;

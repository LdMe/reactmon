import { useCallback, useContext, useEffect, useRef, useState } from "react";
import PokemonContext from "../context/pokemonContext";
import { startBattle, sendAction } from "../utils/api/battle";

const EVENT_DELAY = 900;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Texto de cada evento del servidor. */
export const describeEvent = (e) => {
    switch (e.type) {
        case "move": {
            let text = `${e.pokemon} usa ${e.move}.`;
            if (e.missed) return `${text} ¡Pero falla!`;
            if (e.noEffect) return `${text} No tiene ningún efecto.`;
            if (e.critical) text += " ¡Golpe crítico!";
            if (e.effectiveness === 0) text += " No afecta al rival...";
            else if (e.effectiveness > 1) text += " ¡Es muy eficaz!";
            else if (e.effectiveness < 1) text += " No es muy eficaz...";
            return text;
        }
        case "faint": return `${e.pokemon} se ha debilitado.`;
        case "level-up": return `${e.pokemon} sube al nivel ${e.level}.`;
        case "evolve": return `¡${e.from} ha evolucionado en ${e.to}!`;
        case "enemy-switch": return `El rival saca a ${e.pokemon}.`;
        case "next-trainer": return `${e.trainer} saca a ${e.pokemon}.`;
        case "swap": return `¡Adelante, ${e.pokemon}!`;
        case "captured": return `¡Has capturado a ${e.pokemon}!`;
        case "escaped": return `${e.pokemon} se ha escapado.`;
        case "fled": return "Has huido.";
        case "won": return "¡Has ganado el combate!";
        case "lost": return "Tus pokemons se han debilitado.";
        default: return "";
    }
};

/**
 * Combate contra la máquina. El servidor resuelve cada turno y devuelve una lista de eventos;
 * aquí se reproducen uno a uno (vida y mensajes) antes de mostrar el estado final.
 */
const useBattle = (kind, { gymId = null, onEnd } = {}) => {
    const { setPokemons } = useContext(PokemonContext);
    const [battle, setBattle] = useState(null);
    const [view, setView] = useState(null); // { player, enemy } que se muestran durante la animación
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState(null);
    // El contexto crea funciones nuevas en cada render: se guardan en refs para no relanzar el efecto.
    const onEndRef = useRef(onEnd);
    onEndRef.current = onEnd;
    const setPokemonsRef = useRef(setPokemons);
    setPokemonsRef.current = setPokemons;

    const apply = useCallback((state) => {
        setBattle(state);
        setView({ player: state.team[0], enemy: state.enemy });
        setPokemonsRef.current(state.team);
    }, []);

    useEffect(() => {
        let cancelled = false;
        startBattle(kind, gymId).then((data) => {
            if (cancelled) return;
            if (data.error) {
                setError(data.error);
                return;
            }
            apply(data.battle);
            const enemy = data.battle.enemy;
            setMessage(data.resumed
                ? "Continúas el combate."
                : kind === "wild" ? `¡Un ${enemy.name} salvaje!` : `${data.battle.trainer?.name || "El entrenador"} saca a ${enemy.name}.`);
            setBusy(false);
        });
        return () => { cancelled = true; };
    }, [kind, gymId, apply]);

    const replay = async (events, final) => {
        let current = view;
        for (const event of events) {
            if (event.type === "move") {
                const target = event.side === "player" ? "enemy" : "player";
                current = { ...current, [target]: { ...current[target], hp: event.targetHp } };
                setView(current);
            }
            if (event.type === "swap" && event.side === "player" && !event.forced) {
                const next = final.team.find((p) => p.name === event.pokemon);
                if (next) {
                    current = { ...current, player: next };
                    setView(current);
                }
            }
            const text = describeEvent(event);
            if (text) {
                setMessage(text);
                await sleep(EVENT_DELAY);
            }
        }
    };

    const act = async (action) => {
        if (busy || !battle || battle.status !== "active") return;
        setBusy(true);
        const data = await sendAction(battle._id, action);
        if (data.error) {
            setMessage(data.error);
            setBusy(false);
            return;
        }
        await replay(data.events, data.battle);
        apply(data.battle);
        if (data.battle.status !== "active") {
            onEndRef.current?.(data.battle, data.events);
            return;
        }
        setBusy(false);
    };

    return {
        battle,
        player: view?.player,
        enemy: view?.enemy,
        message,
        busy,
        error,
        attack: (moveIndex) => act({ type: "move", moveIndex }),
        swap: (pokemonId) => act({ type: "swap", pokemonId }),
        capture: () => act({ type: "capture" }),
        run: () => act({ type: "run" }),
    };
};

export default useBattle;

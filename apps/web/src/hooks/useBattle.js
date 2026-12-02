import { useCallback, useContext, useEffect, useRef, useState } from "react";
import PokemonContext from "../context/pokemonContext";
import { startBattle, sendAction } from "../utils/api/battle";
import { replayEvents, cap, skipWait } from "../utils/battleEvents";

/**
 * Combate contra la máquina. El servidor resuelve cada turno y devuelve una lista de eventos;
 * aquí se reproducen uno a uno (vida y mensajes) antes de mostrar el estado final.
 */
const useBattle = (kind, { gymId = null, onEnd } = {}) => {
    const { setPokemons } = useContext(PokemonContext);
    const [battle, setBattle] = useState(null);
    const [view, setView] = useState(null); // { player, enemy } que se muestran durante la animación
    const [message, setMessage] = useState("");
    // Lo que dice un personaje (bocadillo sobre la arena): { speaker, text } o null
    const [speech, setSpeech] = useState(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState(null);
    // El contexto crea funciones nuevas en cada render: se guardan en refs para no relanzar el efecto.
    const onEndRef = useRef(onEnd);
    onEndRef.current = onEnd;
    const setPokemonsRef = useRef(setPokemons);
    setPokemonsRef.current = setPokemons;

    const apply = useCallback((state) => {
        setBattle(state);
        setView({ player: state.team[0], enemy: state.enemy, weather: state.field?.weather?.type || null });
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
            // Gimnasio o rival: lo que dice al empezar, en un bocadillo hasta que se toca o se actúa
            const gym = data.battle.gym;
            const rival = data.battle.rival;
            if (!data.resumed && gym?.intro) setSpeech({ speaker: gym.leader || gym.name, text: gym.intro });
            else if (!data.resumed && rival?.intro) setSpeech({ speaker: rival.name, text: rival.intro });
            else if (!data.resumed && data.battle.villain?.intro) setSpeech({ speaker: data.battle.villain.name, text: data.battle.villain.intro });
            else if (!data.resumed && data.battle.legendary?.intro) setSpeech({ speaker: "Leyenda", text: data.battle.legendary.intro, story: true });
            const trail = data.trail ? "Sigues el rastro... " : "";
            setMessage(data.resumed
                ? "Continúas el combate."
                : kind === "legendary" ? `¡${cap(enemy.name)} aparece ante ti!`
                : kind === "wild" ? `${trail}¡Un ${cap(enemy.name)} salvaje${enemy.shiny ? " ¡y es shiny!" : "!"}` : `${data.battle.trainer?.name || "El entrenador"} saca a ${cap(enemy.name)}.`);
            setBusy(false);
        });
        return () => { cancelled = true; };
    }, [kind, gymId, apply]);

    const replay = (events, final) => replayEvents(events, {
        view,
        setView,
        setMessage,
        setSpeech,
        // El pokemon del jugador que entra; el siguiente del rival se ve al aplicar el estado final
        findPokemon: (side, event) => (side === "player"
            ? final.team.find((p) => (event.id ? String(p._id) === event.id : p.name === event.pokemon))
            : null),
    });

    const act = async (action) => {
        if (busy || !battle || battle.status !== "active") return;
        setSpeech(null);
        setBusy(true);
        const data = await sendAction(battle._id, action);
        if (data.error) {
            setMessage(data.error);
            setBusy(false);
            return;
        }
        await replay(data.events, data.battle);
        apply(data.battle);
        // Capturado: la ball se queda en la arena hasta salir del combate
        if (data.battle.status === "captured") {
            const ball = data.events.find((e) => e.type === "throw")?.ball;
            setView((v) => ({ ...v, capture: { phase: "caught", ball, shakes: 3 } }));
        }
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
        captureFx: view?.capture || null,
        levelUp: view?.levelUp || null,
        fx: view?.fx || null,
        weather: view?.weather || null,
        locked: Boolean(battle?.locked),
        effects: battle?.effects || null,
        message,
        speech,
        // Tocar el mensaje o el bocadillo: pasa al siguiente mensaje (o cierra el bocadillo del principio)
        skip: () => { if (!skipWait()) setSpeech(null); },
        busy,
        error,
        attack: (moveIndex) => act({ type: "move", moveIndex }),
        swap: (pokemonId) => act({ type: "swap", pokemonId }),
        capture: (ball = "poke-ball") => act({ type: "capture", ball }),
        applyItem: (item, pokemonId) => act({ type: "item", item, pokemonId }),
        run: () => act({ type: "run" }),
    };
};

export default useBattle;

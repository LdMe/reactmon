import { useCallback, useContext, useEffect, useRef, useState } from "react";
import PokemonContext from "../context/pokemonContext";
import { startBattle, sendAction, getCurrentBattle } from "../utils/api/battle";
import { replayEvents, cap, skipWait } from "../utils/battleEvents";
import { spriteOf } from "../utils/sprites";

/** Descarga de antemano los sprites del equipo: al cambiar de pokemon se ve el nuevo al momento. */
const preloadSprites = (team = []) => {
    for (const pokemon of team) {
        for (const back of [true, false]) {
            const url = spriteOf(pokemon, { back });
            if (url) new Image().src = url;
        }
    }
};

/**
 * Combate contra la máquina. El servidor resuelve cada turno y devuelve una lista de eventos;
 * aquí se reproducen uno a uno (vida y mensajes) antes de mostrar el estado final.
 */
const useBattle = (kind, { gymId = null, stake = null, onEnd } = {}) => {
    const { setPokemons, getMisPokemons } = useContext(PokemonContext);
    const [battle, setBattle] = useState(null);
    const [view, setView] = useState(null); // { player, enemy } que se muestran durante la animación
    const [message, setMessage] = useState("");
    // Lo que dice un personaje (bocadillo sobre la arena): { speaker, text } o null
    const [speech, setSpeech] = useState(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState(null);
    // Ventanas que paran la reproducción del turno: { from, to, done } y { pokemon, move, label, done }
    const [evolution, setEvolution] = useState(null);
    const [learning, setLearning] = useState(null);
    const battleRef = useRef(null);
    // Entrada del entrenador al empezar: lo que hay que hacer al terminarla (tocar el bocadillo)
    const introEnd = useRef(null);
    // El contexto crea funciones nuevas en cada render: se guardan en refs para no relanzar el efecto.
    const onEndRef = useRef(onEnd);
    onEndRef.current = onEnd;
    // Apuesta del reto a un gimnasio (solo cuenta al empezar)
    const stakeRef = useRef(stake);
    const setPokemonsRef = useRef(setPokemons);
    setPokemonsRef.current = setPokemons;

    const apply = useCallback((incoming) => {
        let state = incoming;
        // Ganado: los rivales ya no existen en el servidor; sus balls se quedan, todas apagadas
        const previous = battleRef.current;
        if (state.status === "won" && !state.enemyTeam?.length && previous?.enemyTeam?.length) {
            state = { ...state, enemyTeam: previous.enemyTeam.map((p) => ({ ...p, hp: 0 })) };
        }
        battleRef.current = state;
        preloadSprites(state.team);
        setBattle(state);
        // Al acabar (ganado, huido...) el servidor ya ha borrado al rival y el estado llega sin él:
        // se sigue viendo el que había (sin él, la vista se quedaba en "cargando")
        // Acabado contra un entrenador: se queda en la arena tras su última frase (no vuelve a verse su pokemon)
        // Acabado: el servidor ya ha devuelto el equipo a su orden, así que team[0] puede ser otro.
        // Se sigue viendo el que estaba en la arena (con sus datos al día); al huir, se va de la arena.
        setView((v) => {
            const ended = state.status !== "active";
            const onField = ended && v?.player ? state.team.find((p) => String(p._id) === String(v.player._id)) || v.player : null;
            return {
                player: onField || state.team[0], enemy: state.enemy || v?.enemy || null, weather: state.field?.weather?.type || null,
                ...(ended && v?.trainerShow ? { trainerShow: v.trainerShow } : {}),
                ...(state.status === "fled" ? { gone: true } : {}),
            };
        });
        setPokemonsRef.current(state.team);
    }, []);

    useEffect(() => {
        let cancelled = false;
        startBattle(kind, gymId, kind === "domain" && stakeRef.current ? { stake: stakeRef.current } : undefined).then((data) => {
            if (cancelled) return;
            if (data.error) {
                setError(data.error);
                return;
            }
            apply(data.battle);
            const enemy = data.battle.enemy;
            const trainer = data.battle.trainer;
            const sendOut = `${trainer?.name || "El entrenador"} saca a ${cap(enemy.name)}.`;
            // Entrenador: entra en la arena y dice su frase (como en los juegos); al tocar, saca a su pokemon
            if (!data.resumed && trainer?.sprite) {
                const speaker = trainer.speaker || trainer.name;
                setView((v) => ({ ...v, trainerShow: trainer.sprite }));
                setMessage(`¡${speaker} quiere luchar!`);
                introEnd.current = () => {
                    introEnd.current = null;
                    setSpeech(null);
                    setView((v) => ({ ...v, trainerShow: null }));
                    setMessage(sendOut);
                    setBusy(false);
                };
                if (trainer.intro) setSpeech({ speaker, text: trainer.intro });
                else setTimeout(() => introEnd.current?.(), 1600);
                return;
            }
            if (!data.resumed && data.battle.legendary?.intro) setSpeech({ speaker: "Leyenda", text: data.battle.legendary.intro, story: true });
            const trail = data.trail ? "Sigues el rastro... " : "";
            setMessage(data.resumed
                ? "Continúas el combate."
                : kind === "legendary" || data.battle.legendary ? `¡${cap(enemy.name)} aparece ante ti!`
                : kind === "fish" ? `¡Ha picado un ${cap(enemy.name)}${enemy.shiny ? " ¡y es shiny!" : "!"}`
                : kind === "wild" ? `${trail}¡Un ${cap(enemy.name)} salvaje${enemy.shiny ? " ¡y es shiny!" : "!"}` : sendOut);
            setBusy(false);
        });
        return () => { cancelled = true; };
    }, [kind, gymId, apply]);

    /** Abre una ventana y espera a que se cierre: lo que se pase a done(...) es lo que devuelve. */
    const waitFor = (open, data) => new Promise((resolve) => open({
        ...data,
        done: (result) => {
            open(null);
            resolve(result);
        },
    }));

    const replay = (events, final, before, learned) => replayEvents(events, {
        view,
        setView,
        setMessage,
        setSpeech,
        // El pokemon del jugador que entra; el siguiente del rival se ve al aplicar el estado final
        findPokemon: (side, event) => (side === "player"
            ? final.team.find((p) => (event.id ? String(p._id) === event.id : p.name === event.pokemon))
            : null),
        // La evolución con su animación; devuelve el pokemon evolucionado (del estado final)
        onEvolve: async (event, player) => {
            const sameMon = (p) => p && String(p._id) === event.id;
            const to = final.team.find(sameMon);
            if (!to) return null;
            const from = sameMon(player) ? player : before.find(sameMon) || { ...to, name: event.from };
            await waitFor(setEvolution, { from: { ...from, name: event.from }, to });
            return to;
        },
        // Ya sabe cuatro: elegir qué olvida. Cerrar la ventana lo deja pendiente para el mapa.
        onLearnMove: async (event) => {
            const pokemon = learned.pokemons[event.id] || final.team.find((p) => String(p._id) === event.id);
            if (!pokemon?.pendingMoves?.includes(event.move)) return null;
            const label = event.moveLabel || event.move;
            const result = await waitFor(setLearning, { pokemon, move: event.move, label });
            const name = cap(pokemon.name);
            if (!result) return { text: `Podrás decidir más tarde si ${name} aprende ${label}.` };
            learned.any = true;
            // Para otro movimiento nuevo en el mismo turno: los que sabe ahora
            learned.pokemons[event.id] = {
                ...pokemon,
                pendingMoves: pokemon.pendingMoves.filter((m) => m !== event.move),
                activeMoves: result.learned
                    ? pokemon.activeMoves.map((m) => (m?.name === result.forgotName ? { name: event.move, names: [{ language: { name: "es" }, name: label }] } : m))
                    : pokemon.activeMoves,
            };
            return { text: result.learned ? `¡${name} ha olvidado ${result.forgot} y ha aprendido ${label}!` : `${name} no ha aprendido ${label}.` };
        },
    });

    const act = async (action) => {
        // Con un bocadillo abierto no se actúa: primero hay que leerlo (tocarlo lo cierra)
        if (busy || speech || !battle || battle.status !== "active") return;
        setBusy(true);
        const data = await sendAction(battle._id, action);
        if (data.error) {
            setMessage(data.error);
            setBusy(false);
            return;
        }
        const learned = { any: false, pokemons: {} };
        await replay(data.events, data.battle, battle.team || [], learned);
        apply(data.battle);
        if (learned.any) {
            // Ha cambiado algún movimiento: el estado del combate (y el equipo) se vuelve a leer
            if (data.battle.status === "active") {
                const current = await getCurrentBattle();
                if (current?.battle) apply(current.battle);
            } else {
                await getMisPokemons();
            }
        }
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
        // Has huido: tu pokemon se retira de la arena
        playerGone: Boolean(view?.gone),
        enemy: view?.enemy,
        captureFx: view?.capture || null,
        levelUp: view?.levelUp || null,
        fx: view?.fx || null,
        weather: view?.weather || null,
        locked: Boolean(battle?.locked),
        effects: battle?.effects || null,
        message,
        speech,
        // Tocar el mensaje o el bocadillo: pasa al siguiente mensaje (o cierra el bocadillo del principio,
        // y con él la entrada del entrenador)
        skip: () => {
            if (skipWait()) return;
            if (introEnd.current) introEnd.current();
            else setSpeech(null);
        },
        // El entrenador que se ve en la arena (al entrar, al hablar al final o al llegar el siguiente)
        trainerShow: view?.trainerShow || null,
        busy,
        error,
        evolution,
        learning,
        attack: (moveIndex) => act({ type: "move", moveIndex }),
        swap: (pokemonId) => act({ type: "swap", pokemonId }),
        // Cambio sin gastar turno (tras caer un pokemon): 'free-switch' (opcional) o 'replace' (obligatorio)
        pending: battle?.status === "active" ? battle?.pending || null : null,
        switchTo: (pokemonId) => act({ type: "switch", pokemonId }),
        keep: () => act({ type: "switch" }),
        capture: (ball = "poke-ball") => act({ type: "capture", ball }),
        applyItem: (item, pokemonId) => act({ type: "item", item, pokemonId }),
        run: () => act({ type: "run" }),
    };
};

export default useBattle;

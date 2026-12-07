import { Suspense, lazy, useState, useEffect, useReducer, useRef } from 'react'
import './App.scss'
import gameStates from './utils/gameStates';
import PokemonContext from './context/pokemonContext';
import loggedInContext from './context/loggedInContext';
import misPokemonsReducer from './reducers/MispokemonsReducer';
import { healPokemons, swapPokemons, removePokemon, getPokemons, getUserData, getZones } from './utils/fetchPokemons';
import { useNight, zoneArt, setForcedTime } from './utils/zoneArt';
// Modo prueba: solo lo cargan los admins
const TestingDock = lazy(() => import('./components/testing/TestingDock'));

import socket from './utils/socket';
import { getCurrentBattle } from './utils/api/battle';
import AppHeader from './components/layout/AppHeader';

/** Fondo de cada pantalla: algunas tienen el suyo; el resto, el de la zona actual. */
const SCREEN_BACKGROUNDS = {
  login: "/forest3.jpg",
  logout: "/forest3.jpg",
  heal: "/heal.jpg",
  stadium: "/stadium2.jpg",
  choose: "/lab.jpg",
};
/**
 * Fondo de la pantalla: el de la pantalla (curar, estadio...) o el de la zona, de día o de noche
 * (`zone` es el documento de la zona con image y nightImage). { src, filter }: filter = oscurecer.
 */
const getBackground = (state, zoneName, zone, night) => {
  if (SCREEN_BACKGROUNDS[state]) return { src: SCREEN_BACKGROUNDS[state], filter: false };
  if (zoneName) return zoneArt(zone || { name: zoneName }, night);
  return { src: "/forest2.jpg", filter: false };
};
import SocketContext from './context/socketContext';

/** Lo que se ignoran los toques al llegar a una pantalla nueva. */
const INPUT_GUARD_MS = 700;

function App() {

  const [, setError] = useState("");
  const [currentGameState, setCurrentGameState] = useState("map");
  const [isLoaded, setIsLoaded] = useState(false);
  const [isLogged, setIsLogged] = useState(false);
  const [user, setUser] = useState(null);
  // Zonas por nombre (para el fondo: imagen de día y de noche) y si es de noche en el juego
  const [zoneDocs, setZoneDocs] = useState({});
  const night = useNight();
  const isAdmin = user?.role === "admin";
  // Hora forzada del modo prueba (solo admins): cambia el fondo como el resto del juego
  useEffect(() => { setForcedTime(isAdmin ? user?.debug?.time : null); }, [isAdmin, user?.debug?.time]);
  const [misPokemons, dispatch] = useReducer(misPokemonsReducer, []);
  const scrollRef = useRef(null);
  // Justo después de cambiar de pantalla no se aceptan toques: si se toca varias veces al acabar un
  // combate, los toques de más caerían en la pantalla nueva (y podrían empezar otro combate)
  const [inputGuard, setInputGuard] = useState(false);
  useEffect(() => {
    setInputGuard(true);
    const timer = setTimeout(() => setInputGuard(false), INPUT_GUARD_MS);
    return () => clearTimeout(timer);
  }, [currentGameState]);


  useEffect(() => {
    setIsLoaded(false);
    getMisPokemons();
    handleGetUserData();
    if (isLogged) {
      // Si se recargó la página en mitad de un combate, se vuelve a él
      getCurrentBattle().then((data) => {
        if (data?.battle) {
          setCurrentGameState(data.battle.kind);
        } else if (data?.pvp) {
          setCurrentGameState("stadium");
        }
      });
      socket.connect();
      socket.emit("login", { username: getUserName() });
    }
  }, [isLogged]);

  // Imágenes de las zonas (día y noche): al entrar y al volver al mapa o a la lista de zonas,
  // por si el panel las ha cambiado
  useEffect(() => {
    if (!isLogged || !["map", "zone"].includes(currentGameState)) return;
    getZones().then((list) => {
      if (Array.isArray(list)) setZoneDocs(Object.fromEntries(list.map((z) => [z.name, { name: z.name, image: z.image, nightImage: z.nightImage }])));
    });
  }, [isLogged, currentGameState]);

  useEffect(() => {

    getMisPokemons();
    if (misPokemons.length !== 0 && misPokemons.filter((pokemon) => pokemon.hp > 0).length === 0) {
      setCurrentGameState("heal");
    }
    if (misPokemons.length === 0 && isLogged && isLoaded) {
      setCurrentGameState("choose");
    }
    scrollRef.current.scrollIntoView({ behavior: "smooth" });

  }, [currentGameState, isLoaded]);


  /**
   * Sesión inexistente o caducada. Desde el mapa o el login no se cambia de pantalla
   * (cada cambio vuelve a pedir los pokemon y daría otro 401 en bucle);
   * desde cualquier otra pantalla se vuelve al login.
   */
  const handleUnauthorized = () => {
    setIsLogged(false);
    setCurrentGameState((state) => (["map", "login", "logout"].includes(state) ? state : "login"));
  };
  const handleGetUserData = async () => {
    const data = await getUserData(getUserName());
    setUser(data);
  }
  const getMisPokemons = async () => {
    try {
      const pokemons = await getPokemons();
      if (pokemons.error) {
        setError(pokemons.error);
        if (pokemons.status === 401) {
          handleUnauthorized();
          return [];
        }
        return [];
      }

      if (!Array.isArray(pokemons)) {
        return [];
      }
      dispatch({ type: "set", payload: pokemons });
      setIsLogged(true);
      setIsLoaded(true);
      if (pokemons.length === 0) {
        setCurrentGameState("choose");
        return [];
      }
      return pokemons;

    }
    catch (error) {
      setError(error.message);
      return [];
    }


  }
  const handleStateChange = (newState) => {
    setCurrentGameState(newState);
  }
  const handleAddPokemon = async (newPokemon) => {
    dispatch({ type: "add", payload: newPokemon });
    return newPokemon;
  }
  const handleRemovePokemon = async (pokemonId, sync = true) => {
    dispatch({ type: "remove", payload: pokemonId });
    if (!sync) {
      return null;
    }
    const data = await removePokemon(pokemonId);
    if (!data || data.error || !Array.isArray(data.pokemons)) {
      getMisPokemons();
      return data;
    }
    dispatch({ type: "set", payload: data.pokemons });
    return data;
  }
  const handleSwapPokemons = async (id1, id2) => {
    if (id1 === id2) {
      return null;
    }
    const data = await swapPokemons(id1, id2);
    // Con error (o sin respuesta) no llega el equipo: se deja el que había
    if (!data || !Array.isArray(data.pokemons)) {
      return data || null;
    }
    dispatch({ type: "set", payload: data.pokemons });
    return data;
  }
  const handleHealPokemons = async () => {
    const data = await healPokemons();
    if (!data) {
      return null;
    }
    dispatch({ type: "set", payload: data.pokemons });
    return data.pokemons;
  }

  const handleSetPokemons = async (pokemons) => {
    dispatch({ type: "set", payload: pokemons });
  }
  const getMaxLevel = () => {
    return user.maxLevel;
  }
  const setMaxLevel = (level) => {
    user.maxLevel = level;
  }
  const pokemonContextValue = {
    misPokemons: misPokemons,
    addPokemon: handleAddPokemon,
    removePokemon: handleRemovePokemon,
    swapPokemons: handleSwapPokemons,
    healPokemons: handleHealPokemons,
    getMisPokemons,
    getMaxLevel,
    setMaxLevel,
    setPokemons: handleSetPokemons,
    seenPokemons: user?.seenPokemons,
    capturedPokemons: user?.capturedPokemons,
    zone: user?.zone
  }
  const login = (user) => {
    setIsLogged(true);
    setUser(user);
    localStorage.setItem("username", user.username);
    localStorage.setItem("role", user.role);
  }
  const logout = () => {
    setIsLogged(false);
    setUser(null)
  }
  const getUserName = () => {
    let username = user?.username || localStorage.getItem("username");
    return username;
  }
  const getUserRole = () => {
    return user?.role || localStorage.getItem("role");
  }

  const loggedInContextValue = {
    user,
    isLogged,
    login,
    logout,
    getUserName,
    getUserRole,
    refreshUserData: handleGetUserData,
  }

  const GameStateComponent = gameStates[currentGameState].component;
  const background = getBackground(currentGameState, user?.zone, zoneDocs[user?.zone], night);
  const nightScreen = night && !SCREEN_BACKGROUNDS[currentGameState];
  return (
    <div className={`App screen-${currentGameState}` + (nightScreen ? " is-night" : "") + (background.filter ? " night-filter-bg" : "")}
      style={{ "--app-bg": `url("${background.src}")` }}>
      {nightScreen && <div className={"night-sky app-night-sky" + (background.filter ? " strong" : "")} aria-hidden="true" />}
      <loggedInContext.Provider value={loggedInContextValue}>
        <SocketContext.Provider value={socket}>
          <PokemonContext.Provider value={pokemonContextValue}>
            <div ref={scrollRef} />
            {inputGuard && <div className="input-guard" aria-hidden="true" />}
            <AppHeader user={user} isLogged={isLogged} onHome={() => handleStateChange("map")} />
            <main className="app-main">
              <Suspense fallback={<section className="loading-section"><img className="pokeball-loading rotate" src="/pokeball.svg" alt="Cargando" /></section>}>
                <GameStateComponent onFinish={handleStateChange} />
              </Suspense>
            </main>
            {isLogged && isAdmin && <Suspense fallback={null}><TestingDock /></Suspense>}
          </ PokemonContext.Provider>
        </SocketContext.Provider>
      </loggedInContext.Provider>
    </div>
  )
}

export default App

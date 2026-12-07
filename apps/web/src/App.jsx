import { Suspense, lazy, useState, useEffect, useReducer, useRef, useMemo } from 'react'
import useStableCallbacks from './hooks/useStableCallbacks';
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
import TabBar from './components/layout/TabBar';
import ScreenHeader from './components/layout/ScreenHeader';
import ShellContext from './context/shellContext';
import { FeedbackProvider } from './components/feedback/Feedback';
import { SECTIONS, SCREENS, MAP_TABS, sectionOf, sectionHome } from './utils/screens';

/** Pestaña del mapa abierta (Aventura o Entrenador): se recuerda al recargar. */
const MAP_TAB_KEY = "reactmon.mapTab";
const savedMapTab = () => (MAP_TABS.includes(sessionStorage.getItem(MAP_TAB_KEY)) ? sessionStorage.getItem(MAP_TAB_KEY) : "adventure");
/** Última pantalla abierta de cada sección con segmentos (al volver a su pestaña se abre esa). */
const lastScreenKey = (section) => `reactmon.screen.${section}`;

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
import Loading from "./components/feedback/Loading";

/** Lo que se ignoran los toques al llegar a una pantalla nueva. */
const INPUT_GUARD_MS = 700;

function App() {

  const [, setError] = useState("");
  const [currentGameState, setCurrentGameState] = useState("map");
  const [mapTab, setMapTabState] = useState(savedMapTab);
  const setMapTab = (tab) => {
    setMapTabState(tab);
    sessionStorage.setItem(MAP_TAB_KEY, tab);
  };
  // Un combate (dentro de cualquier pantalla) esconde la barra de pestañas y la cabecera de sección
  const [immersive, setImmersive] = useState(false);
  // Explicación de la pantalla (ScreenInfo): el hueco bajo la cabecera y si la pantalla tiene una
  const [infoTarget, setInfoTarget] = useState(null);
  // Pantalla que ha puesto explicación (ScreenInfo). Se guarda la pantalla y no un sí/no para que, al
  // cambiar de pantalla, la de la anterior no cuente como de la nueva mientras se desmonta.
  const [infoOwner, setInfoOwner] = useState(null);
  const [titleOwner, setTitleOwner] = useState(null); // { state, title }: título propio de la pantalla
  const [backOwner, setBackOwner] = useState(null); // { state, fn }: qué hace la flecha de volver
  const stateRef = useRef(currentGameState);
  stateRef.current = currentGameState;
  const shellValue = useMemo(() => ({
    setImmersive, infoTarget,
    setHasInfo: (on) => setInfoOwner(on ? stateRef.current : null),
    setTitle: (title) => setTitleOwner(title ? { state: stateRef.current, title } : null),
    setBack: (fn) => setBackOwner(fn ? { state: stateRef.current, fn } : null),
  }), [infoTarget]);
  // Avisos que calcula el mapa al cargar (novedades, productos nuevos, ventas): { adventure, shop, market }
  const [mapBadges, setMapBadges] = useState({});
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
    // Solo al entrar o salir: las funciones de arriba leen el estado de este render
  }, [isLogged]); // eslint-disable-line react-hooks/exhaustive-deps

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
    // Solo al cambiar de pantalla (o al acabar de cargar): con el equipo como dependencia se repetiría
    // cada vez que getMisPokemons lo actualiza
  }, [currentGameState, isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps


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
    // Al volver al mapa desde una pantalla de Aventura o Entrenador, se abre esa pestaña; desde un
    // combate o una pantalla completa, Aventura. Desde Pokémon u Objetos, la que estuviera.
    if (newState === "map") {
      const from = SCREENS[currentGameState]?.section;
      if (MAP_TABS.includes(from)) setMapTab(from);
      else if (from === "admin") setMapTab("trainer"); // al panel se entra desde Entrenador
      else if (!from && currentGameState !== "map") setMapTab("adventure");
    }
    const section = SCREENS[newState]?.section;
    if (SECTIONS[section]?.segments) sessionStorage.setItem(lastScreenKey(section), newState);
    setCurrentGameState(newState);
  }
  /** Tocar una pestaña: Aventura y Entrenador son el mapa; Pokémon y Objetos abren su última pantalla
   * (o la primera, si ya se estaba en esa sección). */
  const handleSelectSection = (section) => {
    const current = sectionOf(currentGameState, mapTab);
    if (MAP_TABS.includes(section)) {
      setMapTab(section);
      setCurrentGameState("map");
      if (currentGameState === "map") scrollRef.current?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const last = sessionStorage.getItem(lastScreenKey(section));
    const valid = SECTIONS[section].segments.some(([key]) => key === last);
    const target = current === section || !valid ? sectionHome(section) : last;
    if (target === currentGameState) {
      scrollRef.current?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    handleStateChange(target);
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
    if (Array.isArray(data.pokemons)) dispatch({ type: "set", payload: data.pokemons });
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
    if (Array.isArray(data.pokemons)) dispatch({ type: "set", payload: data.pokemons });
    return data;
  }
  const handleHealPokemons = async () => {
    const data = await healPokemons();
    if (!data) {
      return null;
    }
    if (Array.isArray(data.pokemons)) dispatch({ type: "set", payload: data.pokemons });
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

  // Las funciones que se reparten son siempre las mismas (llaman a la versión más reciente): las
  // pantallas pueden ponerlas en las dependencias de sus efectos sin repetirlos en bucle
  const actions = useStableCallbacks({
    addPokemon: handleAddPokemon, removePokemon: handleRemovePokemon, swapPokemons: handleSwapPokemons,
    healPokemons: handleHealPokemons, getMisPokemons, getMaxLevel, setMaxLevel, setPokemons: handleSetPokemons,
    login, logout, getUserName, getUserRole, refreshUserData: handleGetUserData,
  });
  const pokemonContextValue = useMemo(() => ({
    misPokemons,
    addPokemon: actions.addPokemon,
    removePokemon: actions.removePokemon,
    swapPokemons: actions.swapPokemons,
    healPokemons: actions.healPokemons,
    getMisPokemons: actions.getMisPokemons,
    getMaxLevel: actions.getMaxLevel,
    setMaxLevel: actions.setMaxLevel,
    setPokemons: actions.setPokemons,
    seenPokemons: user?.seenPokemons,
    capturedPokemons: user?.capturedPokemons,
    zone: user?.zone,
  }), [actions, misPokemons, user?.seenPokemons, user?.capturedPokemons, user?.zone]);
  const loggedInContextValue = useMemo(() => ({
    user,
    isLogged,
    login: actions.login,
    logout: actions.logout,
    getUserName: actions.getUserName,
    getUserRole: actions.getUserRole,
    refreshUserData: actions.refreshUserData,
  }), [actions, user, isLogged]);

  const GameStateComponent = gameStates[currentGameState].component;
  // Barra de pestañas: con sesión, en el mapa y en las pantallas de una sección, y nunca en combate
  const section = sectionOf(currentGameState, mapTab);
  const withTabs = isLogged && Boolean(section) && !immersive;
  const pendingMoves = misPokemons.filter((p) => p.pendingMoves?.length > 0).length;
  const unopened = Object.values(user?.packs || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const noAppearance = user && !user.appearance ? 1 : 0;
  const screenBadges = {
    list: pendingMoves, bag: unopened, wardrobe: noAppearance,
    shop: mapBadges.shop || 0, market: mapBadges.market || 0,
  };
  const tabBadges = {
    adventure: mapBadges.adventure || 0,
    pokemon: pendingMoves + (mapBadges.market || 0),
    items: unopened + noAppearance + (mapBadges.shop || 0),
  };
  const background = getBackground(currentGameState, user?.zone, zoneDocs[user?.zone], night);
  const nightScreen = night && !SCREEN_BACKGROUNDS[currentGameState];
  return (
    <div className={`App screen-${currentGameState}` + (nightScreen ? " is-night" : "") + (background.filter ? " night-filter-bg" : "")
      + (section ? ` section-${section}` : "") + (withTabs ? " has-tabs" : "")}
      style={{ "--app-bg": `url("${background.src}")` }}>
      {nightScreen && <div className={"night-sky app-night-sky" + (background.filter ? " strong" : "")} aria-hidden="true" />}
      <loggedInContext.Provider value={loggedInContextValue}>
        <SocketContext.Provider value={socket}>
          <PokemonContext.Provider value={pokemonContextValue}>
          <ShellContext.Provider value={shellValue}>
          <FeedbackProvider>
            <div ref={scrollRef} />
            {inputGuard && <div className="input-guard" aria-hidden="true" />}
            <AppHeader user={user} isLogged={isLogged} onHome={() => handleSelectSection("adventure")} />
            <main className="app-main">
              {withTabs && <ScreenHeader state={currentGameState} onNavigate={handleStateChange} onBack={backOwner?.state === currentGameState ? backOwner.fn : () => handleStateChange("map")} badges={screenBadges}
                hasInfo={infoOwner === currentGameState} title={titleOwner?.state === currentGameState ? titleOwner.title : null} onInfoTarget={setInfoTarget} />}
              <Suspense fallback={<Loading />}>
                <GameStateComponent onFinish={handleStateChange} mapTab={mapTab} onBadges={setMapBadges} />
              </Suspense>
            </main>
            {withTabs && <TabBar current={section} onSelect={handleSelectSection} badges={tabBadges} />}
            {isLogged && isAdmin && <Suspense fallback={null}><TestingDock /></Suspense>}
          </FeedbackProvider>
          </ShellContext.Provider>
          </ PokemonContext.Provider>
        </SocketContext.Provider>
      </loggedInContext.Provider>
    </div>
  )
}

export default App

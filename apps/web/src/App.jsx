import { useState, useEffect, useReducer, useRef } from 'react'
import './App.scss'
import gameStates from './utils/gameStates';
import PokemonContext from './context/pokemonContext';
import loggedInContext from './context/loggedInContext';
import misPokemonsReducer from './reducers/MispokemonsReducer';
import { healPokemons, swapPokemons, removePokemon, getPokemons, getUserData, resetUser } from './utils/fetchPokemons';

import socket from './utils/socket';
import { getCurrentBattle } from './utils/api/battle';
import SocketContext from './context/socketContext';

function App() {

  const [, setError] = useState("");
  const [currentGameState, setCurrentGameState] = useState("map");
  const [isLoaded, setIsLoaded] = useState(false);
  const [isLogged, setIsLogged] = useState(false);
  const [user, setUser] = useState(null);
  const [misPokemons, dispatch] = useReducer(misPokemonsReducer, []);
  const scrollRef = useRef(null);


  useEffect(() => {
    setIsLoaded(false);
    getMisPokemons();
    handleGetUserData();
    if (isLogged) {
      // Si se recargó la página en mitad de un combate, se vuelve a él
      getCurrentBattle().then((data) => {
        if (data?.battle) {
          setCurrentGameState(data.battle.kind);
        }
      });
      socket.connect();
      socket.emit("login", { username: getUserName() });
    }
  }, [isLogged]);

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
    if (!data) {
      return null;
    }
    dispatch({ type: "set", payload: data.pokemons });
    return data.pokemons;
  }
  const handleUpdatePokemon = async (newPokemon) => {
    dispatch({ type: "update", payload: newPokemon });
    const pokemons = await getPokemons();
    if (pokemons.error) {
      setError(pokemons.error);
      if (pokemons.status === 401) {
        handleUnauthorized();
        return null;
      }
      return null;
    }
    if (newPokemon.hp === 0) {
      await handleAlivePokemons(pokemons);
      return newPokemon;
    }


    return newPokemon;
  }


  const handleSwapPokemons = async (id1, id2) => {
    if (id1 === id2) {
      return null;
    }
    const data = await swapPokemons(id1, id2);
    if (!data) {
      return null;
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

  const handleAlivePokemons = async (pokemons) => {
    const alivePokemons = pokemons.filter((pokemon) => pokemon.hp > 0);
    if (alivePokemons.length === 0) {
      return new Promise((resolve) => {
        setTimeout(async () => {

          alert("Tus pokemons se han desmayado");

          if (user.ironMan) {
            await resetUser();
            await handleGetUserData();
            handleStateChange("choose");
            return null;
          }
          else {
            //await handleSetPokemons(pokemons);
            handleStateChange("heal");
          }
          resolve(null);
        }, 1000);
      });
    }
    else {
      const firstAlivePokemon = alivePokemons[0];
      const firstPokemon = pokemons[0];
      if (firstAlivePokemon._id !== firstPokemon._id) {
        return new Promise((resolve) => {
          setTimeout(async () => {
            await handleSwapPokemons(firstAlivePokemon._id, firstPokemon._id);
            resolve(null);
          }, 1000);
        });
      }
      return null;
    }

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
    updatePokemon: handleUpdatePokemon,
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
  return (
    <div className={`App ${currentGameState} ${user?.zone?.toLowerCase().replace(/\s/g, "-")}`} >
      <loggedInContext.Provider value={loggedInContextValue}>
        <SocketContext.Provider value={socket}>
          <PokemonContext.Provider value={pokemonContextValue}>
            <div ref={scrollRef} />
            <div className='title'>
              <img className="title-image" src='/reactmon.png' alt="titulo" />
            </div>
            {/* <p className="error">{error}</p> */}
            <GameStateComponent onFinish={handleStateChange} />
          </ PokemonContext.Provider>
        </SocketContext.Provider>
      </loggedInContext.Provider>
    </div>
  )
}

export default App

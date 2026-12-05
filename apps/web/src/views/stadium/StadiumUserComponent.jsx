import Pokemon from "../../components/pokemon/PokemonComponent";
import { Swords, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { getUserData } from "../../utils/fetchPokemons";
import TrainerSprite from "../../components/trainer/TrainerSprite";
const StadiumUserComponent = ({ username, onClick }) => {
    const [showPokemons, setShowPokemons] = useState(false);
    const [user, setUser] = useState(null);
    useEffect(() => {
        getUser(username);
    }, [username]);
    const toggleShowPokemons = () => {
        setShowPokemons(showPokemons => !showPokemons);
    }
    const getUser = async (username) =>{
        const user = await getUserData(username);
        setUser(user);
    }
    if (user === null) {
        return null;
    }
    return (
        <article className="user-card">
            <div className="user-card__row">
                <button className="btn-ghost user-card__name" onClick={toggleShowPokemons} aria-expanded={showPokemons}>
                    <ChevronDown size={18} aria-hidden="true" className={showPokemons ? "open" : ""} />
                    <TrainerSprite sprite={user.appearance} size={40} />
                    {user.username}
                    <span className="chip">{user.pokemons.length} pokemon</span>
                </button>
                <button className="btn-primary" onClick={onClick} aria-label={`Retar a ${user.username}`}>
                    <Swords size={18} aria-hidden="true" /> Retar
                </button>
            </div>
            {showPokemons &&
                <section className="pokemon-container">
                    {user.pokemons.map((pokemon) => (
                        <Pokemon
                            key={pokemon._id}
                            data={pokemon}
                            showJustLevel={true}
                            showHp={false}
                            isCombat={false}
                        />
                    ))}
                </section>
            }
        </article>
    );
}

export default StadiumUserComponent;

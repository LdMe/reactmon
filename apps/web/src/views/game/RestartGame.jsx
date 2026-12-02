import { useContext, useState } from "react";
import { RotateCcw } from "lucide-react";
import Modal from "../../components/modal/Modal";
import loggedInContext from "../../context/loggedInContext";
import PokemonContext from "../../context/pokemonContext";
import fetchData from "../../utils/api/fetch";

/**
 * Empezar de cero: borra la partida (pokemon, medallas, dinero, rival, historia...) y conserva la cuenta.
 * Se puede elegir el modo de la nueva partida: normal o Ironman. Pide confirmación con un segundo paso.
 */
const RestartGame = ({ onFinish }) => {
    const { user, refreshUserData } = useContext(loggedInContext);
    const { getMisPokemons } = useContext(PokemonContext);
    const [open, setOpen] = useState(false);
    const [ironMan, setIronMan] = useState(Boolean(user?.ironMan));
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const close = () => { setOpen(false); setConfirming(false); setError(null); };
    const restart = async () => {
        if (!confirming) return setConfirming(true);
        setBusy(true);
        const data = await fetchData("/api/user/reset", "put", { ironMan });
        setBusy(false);
        if (data?.error) return setError(data.error);
        close();
        await refreshUserData();
        await getMisPokemons();
        onFinish("choose");
    };

    return (
        <>
            <button type="button" onClick={() => { setIronMan(Boolean(user?.ironMan)); setOpen(true); }}>
                <RotateCcw size={18} aria-hidden="true" /> Empezar de cero
            </button>
            {open &&
                <Modal onClose={close}>
                    <div className="restart">
                        <h3>Empezar de cero</h3>
                        <p>Se borra toda tu partida: pokemon, medallas, dinero, objetos, sobres, Pokédex, rival e historia. Tu cuenta y tu contraseña se mantienen.</p>
                        <fieldset className="restart__mode">
                            <legend>Modo de la nueva partida</legend>
                            <label className={!ironMan ? "active" : ""}>
                                <input type="radio" name="mode" checked={!ironMan} onChange={() => { setIronMan(false); setConfirming(false); }} />
                                <span><strong>Normal</strong><small>Si pierdes, vas al Centro Pokémon.</small></span>
                            </label>
                            <label className={ironMan ? "active" : ""}>
                                <input type="radio" name="mode" checked={ironMan} onChange={() => { setIronMan(true); setConfirming(false); }} />
                                <span><strong>Ironman</strong><small>Si pierdes un combate, la partida vuelve a empezar.</small></span>
                            </label>
                        </fieldset>
                        {error && <p className="toast error" role="alert">{error}</p>}
                        <button className={"btn-primary" + (confirming ? " restart__confirm" : "")} disabled={busy} onClick={restart}>
                            <RotateCcw size={18} aria-hidden="true" />
                            {confirming ? "¿Seguro? Toca otra vez para borrar la partida" : "Borrar partida y empezar"}
                        </button>
                    </div>
                </Modal>}
        </>
    );
};

export default RestartGame;

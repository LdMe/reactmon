import { cap } from "../../utils/battleEvents";
import "./StatGains.css";

const LABELS = { hp: "PS", attack: "Ataque", defense: "Defensa", spAttack: "At. esp.", spDefense: "Def. esp.", speed: "Velocidad" };

/**
 * Lo que sube cada estadística al subir de nivel, con el valor nuevo (como en los juegos).
 * `stats`: [{ stat, value, gain }].
 */
const StatGains = ({ pokemon, level, stats, className = "" }) => (
    <section className={"stat-gains " + className} aria-label={`${cap(pokemon)} sube al nivel ${level}`}>
        <header>
            <strong>{cap(pokemon)}</strong>
            <span className="level-chip">Nv. {level}</span>
        </header>
        <table>
            <tbody>
                {stats.map(({ stat, value, gain }) => (
                    <tr key={stat}>
                        <th scope="row">{LABELS[stat] || stat}</th>
                        <td className={"stat-gains__gain" + (gain > 0 ? " up" : "")}>{gain > 0 ? `+${gain}` : "—"}</td>
                        <td className="stat-gains__value">{value}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    </section>
);

export default StatGains;

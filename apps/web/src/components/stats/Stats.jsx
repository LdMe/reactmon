import "./Stats.scss";
import { getMultiplierColor, statAtLevel } from "../../utils/utils";

// Mismo orden que PokeAPI: hp, attack, defense, special-attack, special-defense, speed
const STATS = [
    { label: "PS", hint: "Vida máxima" },
    { label: "Ataque", hint: "Daño de los movimientos físicos" },
    { label: "Defensa", hint: "Aguante contra movimientos físicos" },
    { label: "At. esp.", hint: "Daño de los movimientos especiales" },
    { label: "Def. esp.", hint: "Aguante contra movimientos especiales" },
    { label: "Velocidad", hint: "Quién ataca primero" },
];
const BAR_MAX = 160; // base (con su multiplicador) que llena la barra

/**
 * Estadísticas al nivel del pokemon (las mismas que usa el combate).
 * La barra compara la base de la especie; el color, el multiplicador individual (rojo peor, verde mejor).
 */
const Stats = ({ stats, level, maxHp }) => (
    <table className="stats-table">
        <caption>Color: <span className="worse">peor</span> o <span className="better">mejor</span> que lo normal en su especie</caption>
        <tbody>
            {STATS.map(({ label, hint }, index) => {
                const stat = stats[index];
                if (!stat) return null;
                const base = stat.base_stat * (stat.multiplier || 1);
                const value = index === 0 && maxHp ? maxHp : statAtLevel(stat, level, index === 0);
                return (
                    <tr key={label} className="stat__row" title={`${hint} · base ${Math.round(base)}`}>
                        <td>{label}</td>
                        <td className="stat__bar">
                            <span style={{ width: `${Math.min(100, (100 * base) / BAR_MAX)}%`, background: getMultiplierColor(stat.multiplier, true) }} />
                        </td>
                        <td style={{ color: getMultiplierColor(stat.multiplier) }}>{value}</td>
                    </tr>
                );
            })}
        </tbody>
    </table>
);

export default Stats;

import Modal from "../modal/Modal";
import ArenaSprite from "../combat/ArenaSprite";
import Type from "../types/Type";
import ItemIcon from "../../views/game/ItemIcon";
import useItemCatalog from "../../utils/useItemCatalog";
import { cap } from "../../utils/battleEvents";
import { getName } from "../../utils/utils";
import { STAT_LABELS, statValues, statTotal, typeNames } from "../../utils/pokemonStats";
import "./CompareSheet.css";

/** Clase de cada lado en una fila: el que tiene más se resalta. */
const sideClass = (mine, other) => (mine > other ? "better" : mine < other ? "worse" : "");

/**
 * Dos pokemon lado a lado: estadísticas a su nivel (con la mejor de cada fila resaltada),
 * tipos, habilidad, objeto y movimientos. pair: [{ pokemon, where }, { pokemon, where }].
 * footer: botones abajo (cambiar uno, dejar de comparar...).
 */
const CompareSheet = ({ pair, onClose, footer = null }) => {
    const catalog = useItemCatalog();
    const [a, b] = pair.map((p) => p.pokemon);
    const values = [statValues(a), statValues(b)];
    const totals = [statTotal(a), statTotal(b)];

    const statRow = (label, va, vb) => {
        const max = Math.max(va || 0, vb || 0, 1);
        return (
            <tr key={label}>
                <td className={"compare__value " + sideClass(va, vb)}>
                    <span className="compare__bar left"><span style={{ width: `${(100 * (va || 0)) / max}%` }} /></span>
                    <span>{va ?? "-"}</span>
                </td>
                <th scope="row">{label}</th>
                <td className={"compare__value " + sideClass(vb, va)}>
                    <span>{vb ?? "-"}</span>
                    <span className="compare__bar"><span style={{ width: `${(100 * (vb || 0)) / max}%` }} /></span>
                </td>
            </tr>
        );
    };
    const textRow = (label, render) => (
        <tr key={label} className="compare__text">
            <td>{render(a)}</td>
            <th scope="row">{label}</th>
            <td>{render(b)}</td>
        </tr>
    );
    const head = ({ pokemon, where }) => (
        <th scope="col">
            <ArenaSprite pokemon={pokemon} alt="" boxClass="compare__sprite" />
            <strong>{cap(pokemon.name)}</strong>
            <small>Nv. {pokemon.level}{where ? ` · ${where}` : ""}</small>
        </th>
    );
    const held = (p) => (p.heldItem
        ? <span className="compare__item"><ItemIcon item={{ key: p.heldItem }} size={14} /> {catalog[p.heldItem]?.name || p.heldItem}</span>
        : <span className="muted">Ninguno</span>);
    const moves = (p) => (
        <ul className="compare__moves">
            {(p.activeMoves || []).filter(Boolean).map((m) => (
                <li key={m.name} data-type={m.type?.name}>{getName(m)}</li>
            ))}
        </ul>
    );

    return (
        <Modal onClose={onClose} title={<h2>Comparar</h2>} footer={footer} className="compare-sheet">
            <table className="compare">
                <thead>
                    <tr>
                        {head(pair[0])}
                        <th aria-hidden="true" />
                        {head(pair[1])}
                    </tr>
                </thead>
                <tbody>
                    {textRow("Tipo", (p) => <span className="compare__types">{typeNames(p).map((t) => <Type key={t} type={t} />)}</span>)}
                    {STAT_LABELS.map((label, i) => statRow(label, values[0][i], values[1][i]))}
                    {statRow("Total", totals[0], totals[1])}
                    {textRow("Habilidad", (p) => p.abilityInfo?.label || <span className="muted">-</span>)}
                    {textRow("Objeto", held)}
                    {textRow("Movim.", moves)}
                </tbody>
            </table>
            <p className="muted compare__note">Estadísticas a su nivel actual, como en combate. En verde, la mejor de cada fila.</p>
        </Modal>
    );
};

export default CompareSheet;

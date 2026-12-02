import { useState } from "react";
import { PackageOpen } from "lucide-react";
import PackArt from "./PackArt";
import PackOpener from "./PackOpener";
import { openPack } from "../../utils/api/game";
import "./Packs.css";

/**
 * Sobres sin abrir (en la mochila) y su apertura. `packs`: [{ key, name, color, tier, icon, count }].
 * `onChanged(packs)` tras abrir uno (para recargar la mochila, el dinero y el equipo).
 */
const PackShelf = ({ packs, onChanged }) => {
    const [opening, setOpening] = useState(null); // { pack, n } (n para volver a montar el abridor)
    const countOf = (list, key) => list?.find((p) => p.key === key)?.count || 0;

    const close = (next) => {
        setOpening(null);
        if (next) onChanged(next);
    };
    // Abrir otro igual: el abridor se vuelve a montar con lo que queda de ese sobre
    const again = (next) => {
        if (next) onChanged(next);
        setOpening((o) => ({ pack: { ...o.pack, count: countOf(next, o.pack.key) }, n: o.n + 1 }));
    };

    if (!packs?.length) return null;
    return (
        <section className="panel pack-shelf">
            <header className="missions__head">
                <h2><PackageOpen size={20} aria-hidden="true" /> Sobres</h2>
                <span className="chip">{packs.reduce((sum, p) => sum + p.count, 0)} sin abrir</span>
            </header>
            <ul className="pack-shelf__list">
                {packs.map((pack) => (
                    <li key={pack.key}>
                        <button type="button" className="pack-shelf__item" onClick={() => setOpening({ pack, n: 0 })} aria-label={`Abrir ${pack.name} (tienes ${pack.count})`}>
                            <PackArt pack={pack} size="md">
                                {pack.count > 1 && <span className="pack-shelf__count">×{pack.count}</span>}
                            </PackArt>
                            <span className="pack-shelf__label">Abrir</span>
                        </button>
                        {pack.description && <small className="muted">{pack.description}</small>}
                    </li>
                ))}
            </ul>
            {opening && (
                <PackOpener key={`${opening.pack.key}-${opening.n}`} pack={opening.pack}
                    open={() => openPack(opening.pack.key)}
                    remaining={opening.pack.count - 1}
                    onClose={close} onAgain={again} />
            )}
        </section>
    );
};

export default PackShelf;

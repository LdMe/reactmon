/**
 * Contenido de cada región (zonas, gimnasios y Liga) y de qué región es cada zona del contenido.
 * Lo aplica `npm run seed` (ver src/content.js).
 */
import { GEN1_ZONES, GEN1_LEAGUE } from './gen1.js';
import { GEN2_ZONES, GEN2_LEAGUE } from './gen2.js';
import { GEN3_ZONES, GEN3_LEAGUE } from './gen3.js';

export const REGION_CONTENT = {
    auria: { generation: 1, zones: GEN1_ZONES, league: GEN1_LEAGUE },
    brumaria: { generation: 2, zones: GEN2_ZONES, league: GEN2_LEAGUE },
    coralia: { generation: 3, zones: GEN3_ZONES, league: GEN3_LEAGUE },
};

/** { [nombre de zona]: región } de las zonas del contenido. */
export const CONTENT_ZONE_REGIONS = Object.fromEntries(
    Object.entries(REGION_CONTENT).flatMap(([region, c]) => c.zones.map((z) => [z.name, region])),
);

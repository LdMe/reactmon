# Regiones

Hecho el 2026-12-06. El juego se divide en regiones inventadas, cada una con su generación de pokemon, sus zonas, sus gimnasios y su Liga.

| Región | Generación | Iniciales | Ambiente |
|---|---|---|---|
| **Auria** | 1ª | Bulbasaur, Charmander, Squirtle | Llanuras doradas, bosques, una gran metrópolis (el contenido de siempre) |
| **Brumaria** | 2ª | Chikorita, Cyndaquil, Totodile | Montañas con niebla, templos con campanas, pueblos de tradiciones |
| **Coralia** | 3ª | Treecko, Torchic, Mudkip | Islas tropicales, un volcán, mar abierto |

## Cómo funciona

- **Al empezar partida** se elige región (y con ella los iniciales). Se empieza en su primera zona.
- **Dentro de una región** solo se ven sus zonas, sus salvajes, las ofertas del sistema del mercado de esa región y los sobres "de cualquier sitio" dan especies de su generación. Las medallas, la Liga y los requisitos de las zonas ("X medallas", "haber ganado la Liga") son los de la región.
- **Al ganar la Liga** de una región se puede viajar a las demás (Mapa › Zonas › Otras regiones). Se llega a su primera zona.
- **En las regiones que no son la de inicio**, gimnasios, Liga, rival y Equipo Ocaso se adaptan al nivel del jugador (si no, serían un paseo). Ganar sus gimnasios por primera vez sigue subiendo el nivel máximo (desde el nivel al que se ha luchado), hasta 100.
- **Intercambios y ventas entre jugadores** se pueden hacer entre regiones: es la forma de conseguir pokemon de otras.
- **Partidas de antes:** todo cuenta como Auria (zonas, medallas y, si ganaron la Liga, campeones de Auria: ya pueden viajar).

## Contenido

- `apps/api/content/regions.js`: las regiones (nombre, descripción, generación, iniciales).
- `apps/api/content/gen1.js`, `gen2.js`, `gen3.js`: zonas, gimnasios y Liga de Auria, Brumaria y Coralia. Mismo formato y progresión: gimnasios de 10 a 45, Liga 60, una zona final solo para campeones.
- `apps/api/content/rivals.js`: 5 encuentros con el rival por región; sus compañeros cambian según la región.
- `apps/api/content/villains.js`: el Equipo Ocaso se extiende a las nuevas regiones (3 capítulos en cada una, con administradores nuevos: Cierzo y Nébula en Brumaria, Abismo y Resaca en Coralia).
- `apps/api/content/legendaries.js`: bestias, Lugia, Ho-Oh y Celebi en Brumaria; Regis, Latias, Latios, Kyogre, Groudon, Rayquaza y Jirachi en Coralia.
- Los entrenadores normales no llevan nombre: sale uno al azar de su título (también en los gimnasios, salvo el líder).
- Lógica: `apps/api/src/regions.js`.

## Al desplegar

```bash
docker compose -f docker-compose.prod.yml exec api npm run setup
```

Crea las zonas, gimnasios y Ligas de Brumaria y Coralia, y pasa a Auria lo que ya existía (zonas, Liga y medallas). Las zonas y gimnasios de Auria que ya existen **no se tocan**: para quitar los nombres fijos de sus entrenadores (y que salgan al azar), hay que actualizarlos con el contenido:

```bash
docker compose -f docker-compose.prod.yml exec api npm run setup -- --update-zones --update-gyms
```

(Sobrescribe la descripción, especies y entrenadores de las zonas del contenido y sus gimnasios; las medallas ganadas siguen valiendo. Lo cambiado a mano en el panel en esas zonas se pierde: compruébalo antes con `npm run seed -- --update-zones --update-gyms --dry-run`.)

En el panel: cada zona tiene su región (Mundo › Zonas) y cada Liga la suya (Mundo › Gimnasios y Liga).

## Día y noche

Cada especie tiene en cada zona un horario fijo (`timeProfiles` en `apps/api/src/spawns.js`): solo de día, solo de noche, más de día (×2,5 de día, ×0,3 de noche), más de noche o igual. Se sortea con un número fijo por zona y especie, así que el mismo pokemon puede ser nocturno en una zona y salir a todas horas en otra. El sorteo se inclina según la especie: las nocturnas (Zubat, Gastly, Hoothoot, Murkrow, Duskull...) casi nunca salen solo de día, y las diurnas (Pidgey, Ledyba, Sunkern, Taillow...) al revés; las demás tiran un poco según sus tipos.

- En cada zona con 5 especies o más hay al menos una solo de día y otra solo de noche, y a cualquier hora sale al menos la mitad.
- Legendarios y especies de eventos salen a cualquier hora.
- Una rareza elegida a mano en el panel para un momento manda sobre el horario.
- El juego no avisa de qué sale más a cada hora: se descubre jugando (la Pokédex apunta a qué horas se vio cada especie en cada zona).

## Iniciales

Los iniciales de todas las regiones y sus evoluciones (`STARTER_LINE_IDS` en `apps/api/content/regions.js`) no salen salvajes. Se consiguen al empezar, por intercambio, en el mercado, en sobres o como premio.

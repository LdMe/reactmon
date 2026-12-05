# Economía, PC, cría y mercado

Diseño acordado el 2026-12-05 para darle más recorrido a la partida: un PC más grande y fácil de usar, más formas de ganar y gastar dinero, cría que permita mejorar la calidad de los pokemon y un mercado de pokemon.
Estado: fases 1 a 4 y Pokédex hechas (2026-12-06). Las cifras son **propuestas de partida**: hay que ajustarlas con los datos reales (ver [Antes de poner precios](#antes-de-poner-precios)).

| Fase | Qué | Depende de |
|---|---|---|
| 1 | PC: capacidad por medallas y comprada, filtros, favoritos, soltar varios | — |
| 2 | Valoración y nota de calidad, venta directa, venta de objetos, inciensos | 1 |
| 3 | Cría: sexo, dos huecos en la guardería, herencia de stats, objetos de cría, vitaminas | 2 |
| 4 | Mercado: primero ofertas del sistema, después ventas entre usuarios | 2 (y 3 para que tenga sentido) |
| — | Otras formas de gastar: servicios, cosméticos, entrada a la Torre, racha diaria | 2 |
| — | Pokédex: dónde has visto cada especie | — |

Cada fase se puede subir por separado y deja el juego funcionando.

## Situación actual

- **PC:** 30 huecos fijos. `MAX_PC = 30` está copiado en `apps/api/src/battle/service.js`, `daycare.js`, `packs.js`, `trades.js`, `controllers/adminController.js` y `apps/web/src/views/team/TeamView.jsx`.
- **Entra dinero por:** pokemon derrotados (`moneyForKo`), gimnasios, misiones, explorar (`find-money`), hitos de la Pokédex y sobres.
- **Sale dinero por:** la tienda y la guardería (pagar al recoger). Curar es gratis. No se puede vender nada.
- **Stats:** cada stat tiene un `multiplier` aleatorio entre 0,75 y 1,25 sobre la stat base de la especie (`randomizeStatValues` en `controllers/pokemon/statsController.js`). Al evolucionar se conserva (`copyStatMultipliers`). No hay forma de mejorarlo.
- **Guardería:** un solo pokemon. Cada `EGG_HOURS` sale un huevo de su especie base, con stats aleatorias nuevas. Los pokemon no tienen sexo.

El riesgo principal es que el dinero se acumule sin nada en lo que gastarlo. Por eso la prioridad son las formas de gastar.

---

## Fase 1 — PC (hecha)

### Capacidad
- `apps/api/src/storage.js` (`pcCapacity`, `pcHasRoom`, `storageFull`, `pcInfo`, `buyPcBox`) sustituye a todas las copias de `MAX_PC`. El cliente pide la capacidad a `GET /api/user/pc` (también va en `pc` de los datos del usuario).
- Capacidad = mín(máximo gratis, base + por medalla × medallas) + cajas compradas × tamaño de caja. Las compradas van aparte: ganar medallas después no hace perder lo comprado.
- Valores por defecto (8 gimnasios): **60 de base, +15 por medalla hasta 180 gratis, y 4 cajas de 30 a la venta (2.000, 4.000, 8.000 y 16.000)**: hasta 300 en total. Todo se cambia en el panel (Ajustes → PC, `settings.pc`).
- **Ampliaciones compradas:** `POST /api/user/pc/boxes`. Se guardan en `user.pcBoxes` y se pierden al reiniciar la partida.
- El tope de ~300 es una decisión de diseño, no técnica: que capturar y soltar sigan importando y que los sobres y los intercambios no inflen la economía.

### Una sola lista con filtros, sin cajas manuales
Organizar cajas a mano es incómodo en el móvil y caro de hacer. Con 300 como máximo, una lista única es más práctica:
- Búsqueda por nombre o especie.
- Filtros: tipo, generación (sale del número de Pokédex), shiny, legendario, rango de nivel, "puede evolucionar" y, desde la fase 2, nota de calidad.
- La ordenación que ya hay (`PC_SORTS` en `TeamView.jsx`).
- **Favoritos** (`Pokemon.favorite`, `PUT /api/user/pokemons/:id/favorite`): un pokemon marcado no se puede soltar ni intercambiar (y, cuando exista, vender) hasta quitar la marca.
- **Soltar varios a la vez** (`POST /api/user/pokemons/pc/release`) entre los filtrados, con confirmación y sin tocar los favoritos.

Filtros: búsqueda, tipo, generación, calidad, shiny, favoritos, legendarios y "puede evolucionar" (`legendary` y `canEvolve` los calcula el servidor, `withListInfo` en `valuation.js`).

**Listado ligero:** el equipo y el PC ya no mandan la cadena evolutiva, las habilidades de la especie ni los campos pesados de los movimientos (`learned_by_pokemon`, `effect_changes`, que el cliente no usa). El PC, además, va sin la lista de movimientos que puede aprender; la mochila la pide (`?full=1`) solo al ver también los del PC.

Desde la mochila se pueden dar objetos (equipables, de cría, vitaminas, curas, MT...) también a los pokemon del PC ("Ver también los del PC"); los evolutivos siguen siendo solo para el equipo.

---

## Fase 2 — Valoración y primeras formas de ganar y gastar (hecha)

### Valoración (`apps/api/src/valuation.js`)
**valor = RARITY_VALUE[rareza] × (1 + nivel / 10) × Q^((calidad − 1) / 0,25) × (shiny ? 5 : 1)**
- Rareza de la especie (`defaultRarity`, por ratio de captura): común 100, poco común 200, rara 400, muy rara 800, legendaria 3.000.
- Calidad, con Q = `economy.qualityWeight` (4; antes 2): ×0,25 con todas las stats en 0,75, ×1 en la media, ×4 con todas en 1,25 y ×5,3 en 1,30 (solo criando).
- **Valor de mercado** = valor × `market.valueScale` (5). El mercado usa este; vender al sistema usa el valor sin multiplicar. Así el mercado puede tener precios altos sin que vender al sistema se convierta en una fuente de dinero.
- Ejemplos: común de nivel 20 y calidad media = 300 (se vende por 150; debilitarlo da 300 y la Poké Ball cuesta 200, así que no compensa capturar para vender). Rara de nivel 40 con nota S ≈ 3.400.
- Es la base de la venta directa y lo será del mercado (límites de precio y ofertas del sistema).

### Nota de calidad (`apps/api/src/config/quality.js`)
Media de los multiplicadores: **C < 0,95 ≤ B < 1,05 ≤ A < 1,15 ≤ S**. Va en cada pokemon (`quality` y `grade`, virtuales del modelo). Se ve en las filas, en la ficha (con el precio de venta) y el PC se puede filtrar y ordenar por calidad y por precio.

### Venta directa de pokemon
- `POST /api/user/pokemons/:id/sell` (uno, del equipo o del PC) y `POST /api/user/pokemons/pc/sell` (varios del PC). Paga `economy.pokemonSellRate` del valor (50 % por defecto). El equipo y el PC llegan con `sellPrice`.
- No se venden favoritos, pokemon en un intercambio abierto ni el último del equipo. El objeto equipado vuelve a la mochila.
- Soltar sigue siendo gratis y no da nada. En el PC, "Soltar o vender" elige varios y deja hacer una cosa u otra.

### Venta de objetos
`POST /api/bag/sell`: `economy.itemSellRate` del precio de la tienda (50 % por defecto; los que no están a la venta, de su precio de catálogo). No se venden la Master Ball ni las MO. El catálogo (`/api/shop/items`) lleva `sellPrice`.

### Incienso y Cebo (en la tienda, categoría "Exploración")
- **Incienso** (1.500): en la zona actual, los próximos 5 salvajes salen como siguiendo un rastro. Se suma al rastro que haya.
- **Cebo** (1.000): se elige un tipo de los que salen en la zona (`GET /api/bag/lure-types`) y, durante 10 encuentros salvajes, los de ese tipo salen ×6 (`LURE_BOOST`). `user.lure = { zone, type, left }`; uno nuevo sustituye al anterior.

Los porcentajes de venta se cambian en el panel (Ajustes → Venta al sistema); los precios del Incienso y el Cebo, en la pestaña Tienda.

---

## Fase 3 — Cría (hecha)

### Sexo
- `Pokemon.gender`: `male`, `female` o `null` (sin sexo), sorteado con el `gender_rate` de la especie al crear el pokemon (`genderFor` en `apps/api/src/config/breeding.js`).
- Los pokemon de antes no tienen el campo: se sortea y se guarda la primera vez que se cargan (equipo, PC o guardería; `ensureGenders` en `breeding.js`). Al evolucionar se conserva.

### Guardería con dos huecos (`apps/api/src/daycare.js`)
- `user.daycare = { slots: [{ pokemon, since }], eggAt }`. La de antes (`{ pokemon, since, eggAt }`) se sigue leyendo.
- Cada pokemon gana experiencia y se recoge por separado (`POST /api/daycare/withdraw { pokemonId }`), pagando lo suyo.
- **Hay huevo si** (`pairInfo` en `breeding.js`, como en Oro y Plata): macho y hembra que compartan algún **grupo huevo** (`egg_groups` de la especie), aunque sean de especies distintas, o cualquiera que pueda criar con un Ditto. Los que no tienen sexo solo crían con Ditto; dos Ditto, no. Siguen sin criar los legendarios, los míticos y los del grupo `no-eggs`.
- **El huevo es de la especie (base) de la madre**; con Ditto, de la del otro padre. Así, para criar una especie rara basta con una hembra de esa especie y un macho común compatible, que además aporta sus stats.
- **Aviso antes de dejar el segundo:** `GET /api/daycare/compatibility` dice, para cada pokemon del equipo y del PC, si tendría huevos con el que ya está. En la lista se ve "♥ Huevos de X" o "Sin huevos", y al elegir uno incompatible se pide confirmación (se puede dejar igual: gana experiencia, pero no habrá huevos).
- El reloj del huevo (4 horas) empieza cuando hay pareja y se para si se recoge uno.
- Sin pareja ya no salen huevos (antes salían con un solo pokemon).
- Fuera a propósito: los casos especiales (Nidoran♀ que da Nidoran♂, bebés con incienso...).

### Herencia de stats (`inheritStats` en `config/breeding.js`)
Por cada stat: el multiplicador de un padre, el del otro o la media (un tercio cada uno); ±0,03 de ruido; 5 % de mutación de ±0,10; entre 0,75 y **1,30** (por encima del 1,25 que sale al capturar: solo se llega criando). El huevo guarda las stats (`egg.stats`) y los padres; al eclosionar nace con ellas. Los huevos de antes nacen al azar, como siempre.

### Movimientos heredados (`inheritedMoves` en `config/breeding.js`)
Como en Oro y Plata, hasta 4, por delante de los que tendría al nacer: los **movimientos huevo** de la cría que sepa el padre, y los que saben **los dos padres** y la cría aprende subiendo de nivel. El huevo los guarda (`egg.moves`) y la guardería los enseña.

Para saber cuáles son movimientos huevo, las plantillas de especie guardan ahora **todos los métodos** con los que se aprende cada movimiento (`moves[].methods`: `level-up`, `egg`, `machine`, `tutor`...), además del primero (`method`), que es el que usa el resto del juego. **Tras desplegar hay que ejecutar `npm run seed` una vez** para completar las especies ya descargadas (vuelve a pedir a PokeAPI las que no tengan `methods`; tarda unos minutos). Sin eso, solo cuentan como movimientos huevo los que en la plantilla antigua ya figuraban como `egg`.

### Objetos de cría (en la tienda, categoría "Cría")
Se equipan a un padre antes de dejarlo en la guardería y se gastan al salir el huevo:
- **Lazo destino** (4.000): las dos mejores stats de ese padre pasan tal cual (si lo llevan los dos, cuenta el de mejores stats).
- **Piedra eterna** (3.000): el azar solo suma (sin ruido ni mutaciones negativas).

### Vitaminas
Más PS, Proteína, Hierro, Calcio, Zinc y Carburante (2.000 cada una): +0,03 al multiplicador de su stat, **solo hasta 1,0** (la media). Arreglan un pokemon malo; la excelencia solo sale criando.

### PvP (decidido y hecho)
El PvP será poco habitual y el trabajo de criar buenas stats tiene que verse recompensado. Quien reta elige:
- **Nivel 50:** todos a nivel 50 y con los multiplicadores a 1 (las stats de la media de la especie). Combate igualado.
- **Niveles y stats reales:** cada pokemon con su nivel y sus multiplicadores.

De paso se arregló que el modo nivel 50 calculaba ataque, defensa, etc. con el nivel real (solo bajaba el nivel que se ve y los PS).

---

## Fase 4 — Mercado (hecha)

Inspirado en Planet Zoo: unos pokemon aparecen solos y otros los ponen a la venta los jugadores. Código en `apps/api/src/market.js`, rutas `/api/market`, pantalla "Mercado" en la pestaña Pokémon del mapa. Todos los números se cambian en el panel (pestaña Mercado, `settings.market`).

### Ofertas del sistema
- Cada 6 horas salen 4 pokemon nuevos, los mismos para todos, que duran 24 horas (así se ven unos 16 a la vez).
- Especies de cualquier zona (sin legendarios), de nivel 5 a 40, con algo más de calidad de lo normal (cada stat, la mejor de dos tiradas) y el doble de probabilidad de shiny.
- Precio: valor de mercado × 1,5. Ejemplo: un Golem de nivel 23 con nota A pasó de unas 2.600 monedas a unas 17.000 (2026-12-06, tras ver en pruebas que con cientos de miles ahorrados todo salía demasiado barato).
- No hay tareas programadas: las ofertas que faltan se crean al abrir el mercado. Un índice único por hueco ("periodo-número") evita duplicados si entran varios jugadores a la vez. Las caducadas se cierran y su pokemon se borra.

### Ventas entre jugadores
- Hace falta 1 medalla. Solo pokemon del PC, que no sean favoritos ni estén en un intercambio.
- Precio libre entre 0,5× y 3× el valor de mercado (`GET /api/market/quote/:id` da el valor y los límites).
- Como mucho 5 a la venta a la vez, durante 3 días. Al caducar o retirarla, el pokemon vuelve a estar libre.
- Mientras está a la venta (`Pokemon.listed`) sigue en el PC y ocupa sitio, pero no se puede pasar al equipo, soltar, vender al sistema, intercambiar, dejar en la guardería ni usar objetos con él. El objeto que llevara vuelve a la mochila al ponerlo a la venta.
- Al venderse, el vendedor cobra el precio menos un 10 % de comisión (aunque no esté conectado) y, la próxima vez que entre, ve un aviso en el mapa (`GET /api/market/sales`, `POST /api/market/sales/seen`).
- En las listas de intercambios y de la guardería no salen los pokemon a la venta.
- Reiniciar la partida cierra las ofertas abiertas.

### Comprar
- Nadie puede comprar un pokemon por encima de su nivel máximo (no sirve para saltarse la progresión), ni lo suyo, ni con el equipo y el PC llenos.
- Primero se cobra al comprador (solo si le llega) y luego se reserva la oferta de forma atómica; si otro la compró antes, se devuelve el dinero.
- El pokemon va al equipo si cabe o al PC, y cuenta como capturado en la Pokédex.

### Panel
Pestaña Mercado: los ajustes y las últimas 100 ventas de jugadores con vendedor, comprador, precio y cuántas veces su valor. En rojo las vendidas a 2,5× o más, por si alguien se pasa dinero entre cuentas.

## Otras formas de gastar dinero

- **Servicios para pokemon:** ponerle mote o cambiar su ball. **No** se podrá cambiar la habilidad ni la naturaleza: que salgan al azar le da al pokemon algo que el jugador no controla.
- **Cosméticos (para más adelante):** personajes que se puedan elegir, también para los entrenadores, y quizá modulares, con complementos (gorras, mochilas...) que se compren o salgan en sobres. Se verían en el PvP y en los intercambios. Pendiente de diseñar.
- **Entrada a la Torre** con premios que crecen con la racha.
- **Racha diaria:** un premio pequeño por entrar varios días seguidos, que crece con la racha.

## Pokédex: dónde has visto cada especie (hecha)

En la ficha de la Pokédex, cada especie muestra las zonas donde **el jugador** la ha visto en estado salvaje; las que no ha visto no aparecen.
- `user.seenAt = { [nº de especie]: { [zona]: ['day' | 'night'] } }`, apuntado con `markSeenAt` (`apps/api/src/pokedex.js`) al empezar un combate salvaje. No cuentan los legendarios de la historia, los entrenadores, los sobres, los intercambios ni los huevos.
- `GET /api/game/pokedex/:id/locations` devuelve esas zonas, si se vio de día o de noche, y si sigue saliendo ahí según la tabla de aparición actual sin eventos (`available`) y a qué horas (`times`). En la ficha: "Ya no sale aquí" o "Solo de noche".
- Lo visto antes de este cambio no tiene zona: se empieza vacío. Al reiniciar la partida se vacía.

## Descartado

- **Cobrar por curar:** solo molesta.
- **Apuestas en PvP:** invitan a hacer trampas con cuentas falsas.

## Antes de poner precios

Sacar de la base de datos de producción cuánto dinero tienen los usuarios (media, mediana y los que más tienen). Con eso se ajustan desde el panel los precios de las cajas del PC, los objetos de cría, las vitaminas, el Incienso y el Cebo, y los porcentajes de venta. En el servidor:

```bash
docker compose -f docker-compose.prod.yml exec mongo mongosh -u "$MONGO_ROOT_USER" -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin "${DB_NAME:-nodejsmon}" --eval '
  const m = db.users.find({}, { money: 1, _id: 0 }).toArray().map((u) => u.money || 0).sort((a, b) => a - b);
  printjson({ usuarios: m.length, media: Math.round(m.reduce((a, b) => a + b, 0) / m.length), mediana: m[Math.floor(m.length / 2)], p90: m[Math.floor(m.length * 0.9)], max: m.at(-1) });'
```

(Con las variables del `.env` de producción cargadas en la shell, p. ej. `set -a; . ./.env; set +a`.)

## Decisiones pendientes

- Cifras definitivas: capacidad del PC, precios, cortes de la nota de calidad, ruido y mutación de la cría, comisión del mercado.
- Si la venta directa usa el mismo descuento para todos los pokemon o depende de la rareza.

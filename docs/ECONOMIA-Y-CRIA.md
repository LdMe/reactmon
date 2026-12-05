# Economía, PC, cría y mercado

Diseño acordado el 2026-12-05 para darle más recorrido a la partida: un PC más grande y fácil de usar, más formas de ganar y gastar dinero, cría que permita mejorar la calidad de los pokemon y un mercado de pokemon.
Estado: fases 1 y 2 y Pokédex hechas (2026-12-05). Las cifras son **propuestas de partida**: hay que ajustarlas con los datos reales (ver [Antes de poner precios](#antes-de-poner-precios)).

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

Hecho: búsqueda, tipo, generación, shiny y favoritos. Falta "legendario" y "puede evolucionar" (los datos del pokemon del PC no lo traen directamente).

**Pendiente:** con 300 como máximo los filtros van en el cliente sin paginar, pero el PC sigue devolviendo el documento entero de cada pokemon (con movimientos). Si se nota lento, que el listado devuelva una versión ligera (nombre, nivel, tipos, sprite, shiny, nota…) y la ficha pida el pokemon completo al abrirla. Medirlo primero con un PC lleno.

---

## Fase 2 — Valoración y primeras formas de ganar y gastar (hecha)

### Valoración (`apps/api/src/valuation.js`)
**valor = RARITY_VALUE[rareza] × (1 + nivel / 10) × 2^((calidad − 1) / 0,25) × (shiny ? 5 : 1)**
- Rareza de la especie (`defaultRarity`, por ratio de captura): común 100, poco común 200, rara 400, muy rara 800, legendaria 3.000.
- Calidad: ×0,5 con todas las stats en 0,75, ×1 en la media, ×2 con todas en 1,25.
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

## Fase 3 — Cría

### Sexo
- Campo `gender` en `Pokemon`: `male`, `female` o `null` (sin sexo). Se sortea con el `gender_rate` de la especie (ya está en `SpeciesTemplate`; -1 = sin sexo).
- Migración: se asigna a todos los pokemon que ya existen con el mismo sorteo.

### Guardería con dos huecos
- `user.daycare` pasa a tener dos pokemon. Siguen ganando experiencia con el tiempo como ahora.
- **Hay huevo si:** macho y hembra de la misma familia evolutiva (Charmander con Charmeleon vale), o cualquiera que pueda criar con un Ditto. Los pokemon sin sexo solo crían con Ditto. Siguen sin criar los legendarios, los míticos y los del grupo `no-eggs` (`canBreed`).
- El huevo es de la especie base de la familia (`eggSpecies`); con Ditto, de la del otro padre.

### Herencia de stats
Por cada stat del hijo:
1. Se elige al azar el valor de un padre, el del otro o la media de los dos.
2. Se suma un poco de ruido (p. ej. ±0,03).
3. Con poca probabilidad (p. ej. 5 %) hay una mutación más grande (p. ej. ±0,10).
4. Se limita al rango permitido.

Así, criando y quedándose con los mejores hijos, la calidad sube poco a poco.

- **Tope:** 1,25, o como mucho 1,30 para un pokemon "perfecto" muy difícil de conseguir. Sin tope, al final todo el mundo tendría pokemon al máximo.
- **Mínimo:** 0,75, como ahora.

### Objetos de cría (en la tienda)
- Uno que asegura que el hijo hereda las 2 mejores stats de uno de los padres.
- Uno que quita el ruido negativo durante una cría.

### Vitaminas
Suben un poco una stat concreta, **solo hasta 1,0** (la media). Sirven para arreglar un pokemon malo que te gusta; la excelencia sigue saliendo solo de criar.

### PvP
Un ±25 % por stat ya pesa mucho. Si criando todo el mundo llega a S, el PvP lo gana quien más horas haya echado. Opciones:
- en el PvP los multiplicadores se igualan a 1,0 (o se estrechan a un rango pequeño), o
- dos modos de PvP, igualado y libre, igual que ya se elige entre nivel 50 y niveles reales.

**Pendiente de decidir.**

---

## Fase 4 — Mercado

Inspirado en Planet Zoo: unos pokemon aparecen solos y otros los ponen a la venta los usuarios.

### Ofertas del sistema
- Cada cierto tiempo (como las ofertas del día de la tienda) aparecen pokemon a la venta.
- Sirven para conseguir especies que no salen en tus zonas o pokemon de buena calidad, a precio alto (valoración × un recargo).
- Riesgo bajo: se hace primero.

### Ventas entre usuarios
- Cualquier usuario pone un pokemon a la venta por el precio que quiera, **entre ~0,5× y ~3× su valoración**.
- La oferta caduca pasado un tiempo (p. ej. 3 días) y el pokemon vuelve al PC.
- Mientras está a la venta no se puede usar ni intercambiar, y **sigue ocupando sitio en el PC** (que no sirva de almacén gratis).
- Los favoritos no se pueden poner a la venta.

### Para que no se rompa
- **Comisión del 5–10 %** al vender. También saca dinero de la economía.
- Los límites de precio impiden pasar dinero entre cuentas falsas (un Rattata por 50.000).
- Máximo de ofertas abiertas por usuario (p. ej. 5).
- Las cuentas nuevas no pueden vender hasta tener X medallas.
- Historial de ventas visible en el panel de administración para detectar abusos.

---

## Otras formas de gastar dinero

- **Servicios para pokemon:** cambiar la naturaleza (como las mentas), cambiar la habilidad, ponerle mote o cambiar su ball. Caros y opcionales.
- **Cosméticos:** avatar, títulos, fondo de la tarjeta de entrenador. Gastan dinero sin tocar el equilibrio y se ven en el PvP y en los intercambios.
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

Sacar de la base de datos cuánto dinero tienen ahora los usuarios (media, mediana y los que más tienen) y cuánto ganan por día de juego. Con eso se fijan los precios de las ampliaciones del PC, los servicios, los objetos de cría y el descuento de la venta directa.

## Decisiones pendientes

- Cómo tratar los multiplicadores en el PvP (ver Fase 3).
- Cifras definitivas: capacidad del PC, precios, cortes de la nota de calidad, ruido y mutación de la cría, comisión del mercado.
- Si la venta directa usa el mismo descuento para todos los pokemon o depende de la rareza.

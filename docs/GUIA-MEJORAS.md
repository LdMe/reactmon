# Guía de mejoras de Reactmon

Plan por fases para pasar Reactmon de proyecto de fin de semana a un juego en el que el servidor manda.
Cada fase se puede mergear por separado y deja el juego funcionando.

| Fase | Objetivo | Tamaño aprox. |
|---|---|---|
| 0 | Preparación: tests que funcionen, línea base de lint | 0,5–1 día |
| 1 | Parches de seguridad sin cambiar la jugabilidad | 1–2 días |
| 2 | Combates autoritativos en servidor (salvaje, entrenador, gimnasio) | 4–6 días |
| 3 | PvP (estadio) resuelto en servidor | 2–3 días |
| 4 | Infraestructura: Node, Docker de producción, CI | 1–2 días |
| 5 | Jugabilidad nueva (experiencia, objetos, medallas…) | abierto |

El proyecto es un monorepo (repo `LdMe/reactmon`):
- `apps/api` — backend (antes repo `nodejsmon`, importado con todo su historial).
- `apps/web` — frontend.

Todas las rutas de esta guía son relativas a la raíz del repo.

## Estado (2026-12-01)

- **Hecho:** monorepo, F0 y F1 (rama `fix/seguridad-servidor`), F2 (rama `feat/combate-servidor`), F3 (rama `feat/pvp-servidor`), F4 (rama `chore/infra`) y F5 salvo React Router (rama `feat/jugabilidad`); cada rama parte de la anterior. 84 tests de la API. La F4 se ha probado levantando el compose de producción en local con una copia de los datos. F1 probada con una partida completa contra una copia de la base de datos local; F2 y F3 probadas en Chrome contra esa misma copia (la F3 con dos navegadores a la vez).
- **Decisión tomada en la F1:** se mantiene la regla de experiencia actual. Un rival salvaje derrotado da +1 nivel solo si tenía más nivel; un Pokémon de entrenador da +1 siempre. Cada rival derrotado solo se puede canjear una vez.
- **Cerrado en la F2:** el cliente ya no decide turnos, subidas de nivel, capturas ni victorias de gimnasio contra la máquina.
- **Cerrado en la F3:** el PvP se resuelve en el servidor con turnos simultáneos. Ya no queda ninguna ruta con la que el cliente decida el resultado de un combate.
- **PvP:** se lucha con copias del equipo con la vida llena; los Pokémon reales no se tocan. Quien reta elige el modo: todos a nivel 50 o niveles reales. Quien se desconecta tiene 30 s para volver (`PVP_GRACE_MS`) o pierde.
- **F4:** `bcrypt` se ha cambiado por `bcryptjs` (mismo formato `$2b$`, comprobado con los hashes reales) para no compilar código nativo en las imágenes. Mongo sigue en `mongo:7`; el paso a Mongo 8 está documentado y probado en `docs/DESPLIEGUE.md`.
- **Cambios de equilibrio de la F2** (vigilar al jugar): STAB ×1,5, críticos, factor aleatorio 0,85–1, ataques especiales con At. Esp./Def. Esp., precisión y prioridad. Los movimientos de estado ya no hacen daño (antes hacían como mínimo 2) hasta que tengan efectos en la F5. Los entrenadores eligen el movimiento más dañino el 70 % de las veces; los salvajes, al azar.

Problemas encontrados por el camino (ya resueltos o anotados):
- `jsonwebtoken` no funciona en Node ≥ 25 (`buffer-equal-constant-time` usa `SlowBuffer`). Se ha sustituido por `jose`.
- La base de datos está en `featureCompatibilityVersion` 6.0: **`mongo:8` no arranca con ella**. Los compose fijan `mongo:7`. Además, `mongo:8` ya es la 8.3 y exige pasar antes por `mongo:8.0` (procedimiento en `docs/DESPLIEGUE.md`).
- El modelo `Badge` no existe (el archivo `models/badge.js` solo tiene un comentario). Funciona porque ningún gimnasio tiene medalla; hay que crearlo antes de usar medallas (F5).

---

## Fase 0 — Preparación

### 0.1 Ramas
Una rama por fase, cada una partiendo de la anterior mientras no se haya mergeado:

`chore/monorepo` (hecha) → `fix/seguridad-servidor` (F0 + F1) → `feat/combate-servidor` (F2) → `feat/pvp-servidor` (F3) → `chore/infra` (F4).

**Despliegue:** producción sigue ejecutando el repo antiguo `nodejsmon`. No se despliega nada del monorepo hasta tener cambios que lo merezcan (como mínimo, la F1). Ver la F4 para la migración del servidor.

### 0.2 Tests del backend que funcionen sin Docker
Ahora fallan los 12: necesitan un Mongo real y además llaman a funciones que ya no se exportan (`pokemonController.filterMovesByLevel`).

1. Mover `jest` y `nodemon` a `devDependencies` en `apps/api/package.json`.
2. Instalar `mongodb-memory-server` y `supertest` como devDependencies.
3. Crear `test/setup.js`, que arranca un `MongoMemoryServer`, pone `process.env.DB_HOST`/`DB_NAME`, conecta mongoose y desconecta en `afterAll`.
   - `src/config/db.js` tiene el puerto fijo a `27017`. Cámbialo para que use una URI completa: `MONGO_URI` si existe y, si no, la que se construye ahora.
4. Separar `app` de `listen`: `src/app.js` exporta la app de Express, y `src/index.js` solo crea el `httpServer`, monta socket.io y hace `listen`. Así `supertest` puede usar la app sin abrir puertos.
5. Reescribir o borrar los tests desfasados. Bastan unos tests de humo:
   - registro + login (cookie devuelta),
   - `GET /api/user/pokemons` con y sin cookie (200 / 401).
6. Datos de PokeAPI en tests: **no** llamar a la red. Crear `test/fixtures/` con 2–3 plantillas (`PokemonTemplate`, `Species`, `Move`, `Type`, `EvolutionChain`) e insertarlas en `beforeAll`.

✅ Hecho cuando: `npm test` pasa en local sin Docker.

### 0.3 Lint del frontend
Hay 251 problemas, casi todos de `react/prop-types`.

1. En `apps/web/.eslintrc.cjs` desactivar `react/prop-types` (no se usan PropTypes ni TypeScript).
2. Arreglar los errores reales:
   - `src/App.jsx:57` → `setError(message)` usa una variable que no existe. Debe ser `setError(error)`. Por este error **nunca** se ejecuta la redirección al login cuando hay 401.
   - `fetchData` devuelve `{ error: string }`, así que `error.status` siempre es `undefined`. Hay que devolver `{ error: msg, status }` en `src/utils/api/fetch.js` y comparar `pokemons.status === 401` en `App.jsx`.
   - `src/components/trainer/TrainerCreator.jsx`: renombrar `trainerCreator` → `TrainerCreator`.
   - `src/components/zone/CreateZone.jsx`: no parsea; arreglar o borrar si no se usa.
   - `src/components/combat/BaseCombat.jsx`: código muerto, borrar.
   - Imports y variables sin usar.

✅ Hecho cuando: `npm run lint` da 0 errores (se permiten warnings de `exhaustive-deps` por ahora).

---

## Fase 1 — Parches de seguridad (rama `fix/seguridad-servidor`)

Objetivo: cerrar los accesos a datos ajenos y lo más fácil de explotar **sin rediseñar el combate**.
Lo que depende del turno de combate (quién ataca y cuándo) se arregla de verdad en la Fase 2. Aquí solo se mitiga.

### 1.1 Leer bien la cookie del JWT
`src/middleware/authMiddleware.js` usa `cookie.split("=")[1]`, que se rompe en cuanto el dominio tiene otra cookie.

1. `npm i cookie-parser` y `app.use(cookieParser())` en `src/app.js`.
2. Reescribir el middleware:
   ```js
   const readUser = (req) => {
     const token = req.cookies?.token;
     if (!token) return null;
     try { return Jwt.verify(token, process.env.JWT_SECRET); } catch { return null; }
   };
   export const isAuth = (req, res, next) => {
     const user = readUser(req);
     if (!user) return res.status(401).json({ error: "Unauthorized" });
     req.user = user; next();
   };
   export const isAdmin = (req, res, next) => isAuth(req, res, () =>
     req.user.role === "admin" ? next() : res.status(403).json({ error: "Forbidden" }));
   ```
3. Si `JWT_SECRET` no está definido, el proceso debe fallar al arrancar. Ahora mismo `jwt.verify` con `undefined` falla en silencio.

### 1.2 Comprobar el dueño en todas las rutas que reciben `_id`
Crear un helper en `src/controllers/ownership.js`:

```js
export const assertOwnedBy = async (pokemonId, userId) => {
  const p = await Pokemon.findById(pokemonId);
  if (!p || String(p.owner) !== String(userId)) throw new HttpError(403, "No es tu pokemon");
  return p;
};
```

Aplicarlo en:

| Ruta | Archivo | Qué cambiar |
|---|---|---|
| `POST /user/pokemons` | `routes/user.js:20`, `userController.addPokemonToUser` | Ahora acepta **cualquier** `_id` y le cambia el `owner` (robo). Solo debe aceptar un `_id` que esté en `user.enemies`, no tenga `owner` y tenga `hp > 0`. Este endpoint pasa a ser "capturar" (ver 1.4). |
| `PUT /user/pokemons` | `routes/user.js:33`, `setUserPokemons` | Permite cambiar nivel y movimientos de cualquier Pokémon. **Eliminar** la ruta: el frontend no la usa (comprobado con `grep`). |
| `PUT /pokemon/level` | `routes/pokemon.js:118` | Ver 1.3. |
| `POST /pokemon/attack` | `routes/pokemon.js:106` | Ver 1.3. |
| `DELETE /pokemon/saved/:id` | `routes/pokemon.js` | Solo debe borrar si el `_id` está en `user.enemies`. |
| `GET /pokemon/fetch/:id` (con `_id`) | `routes/pokemon.js` | Solo debe devolverlo si es del usuario o está en `user.enemies` (el PvP lo usa; se revisa en la F3). |

### 1.3 Mitigar las trampas en combate (provisional hasta la F2)
- **`/attack`**: exigir que uno de los dos IDs sea un Pokémon del usuario y el otro esté en `user.enemies`. Así no se puede atacar a Pokémon de otros jugadores. La trampa de atacar dos veces seguidas sigue siendo posible hasta la F2.
- **`/level`**: solo se puede subir nivel si en `user.enemies` hay un enemigo **derrotado** (`hp === 0`) con nivel mayor que el del Pokémon. Ese enemigo se consume (se quita de `enemies` y se borra). Es la misma regla que aplica hoy `WildCombat.jsx:64`, pero comprobada en el servidor.
  - Ojo: `TrainerCombat.jsx:54` sube nivel por **cada** Pokémon del entrenador derrotado, sin mirar el nivel. Decide si mantener esa regla en el servidor (entonces la condición sería "enemigo derrotado de un combate de entrenador") o unificarla.
- **`/fetch/random?level=`**: el servidor ignora el nivel que manda el cliente y lo calcula él: `min(maxNivelEquipo, user.maxLevel)` con la misma aleatoriedad que hoy está en `apps/web/src/utils/fetchPokemons.js` (`getWildPokemon`).
- **`/fetch/:id?level=`** (entrenadores): limitar el nivel a `user.maxLevel`.

### 1.4 Captura en el servidor
Ahora la probabilidad se calcula en el navegador (`apps/web/src/utils/fetchPokemons.js:74`).

1. Crear `POST /api/battle/capture { enemyId }`: comprueba que el enemigo está en `user.enemies` y sin dueño, calcula `p = 1.05 - hp/maxHp` con el `hp` **de la BD**, tira el dado y, si sale bien, asigna el `owner` y lo añade al equipo (máx. 6).
2. Respuesta: `{ captured: boolean, pokemons }`.
3. En el frontend, `capture()` pasa a llamar a ese endpoint sin calcular nada.

### 1.5 `maxLevel` y zona
- **`PUT /user/zone`**: comprobar en el servidor lo mismo que comprueba `Zones.jsx:17`. Si la zona tiene gimnasio con `maxLevel > user.maxLevel`, responder 403.
- **`PUT /user/maxlevel`**: no se puede validar de verdad sin estado de combate. Medida provisional: aceptar solo `gym.maxLevel + 10` del gimnasio de **la zona actual** del usuario y nunca bajar. Cambiar el body a `{ gymId }` en lugar de `{ maxLevel }`. El agujero se cierra del todo en la F2.

### 1.6 Socket.io autenticado
Ahora el evento `login` acepta cualquier `username`.

1. En `index.js` añadir un middleware de socket.io:
   ```js
   io.use((socket, next) => {
     const token = cookie.parse(socket.handshake.headers.cookie || "").token;
     try { socket.user = Jwt.verify(token, process.env.JWT_SECRET); next(); }
     catch { next(new Error("unauthorized")); }
   });
   ```
2. Usar siempre `socket.user.username` y no fiarse nunca de `data.username` para identificar a quien envía el evento. `data.username` solo vale para saber **a quién** va dirigido.
3. En el cliente: `io(VITE_BACKEND_HOST, { autoConnect: false, withCredentials: true })`.
4. Corregir la errata `sockerId` (`index.js:40`).
5. Sustituir el array `members` por un `Map<username, socketId>`.

### 1.7 Auth: registro y login
- `authController.register` devuelve el documento con el hash de la contraseña. Debe devolver solo `{ username, ironMan }`.
- Validar `username` (3–20 caracteres, `[a-zA-Z0-9_]`) y `password` (mín. 8). Con `zod` o a mano.
- Login: devolver el mismo error (`401 Credenciales inválidas`) cuando el usuario no existe y cuando la contraseña es incorrecta. Ahora devuelve 404 y 400, lo que permite saber qué usuarios existen.
- Añadir `express-rate-limit` en `/user/login` y `/user/register`.
- `GET /admin/users` devuelve los hashes de contraseña: usar `.select("-password")`.
- El cookie `secure: true` + `sameSite: 'none'` no funciona en `http://localhost`. Ponlo según `NODE_ENV`.

### 1.8 Bugs de servidor
- **`resetUser`** (`userController.js:311`), que se usa al perder en Iron Man:
  - `forEach(async …)` lanza borrados en paralelo sobre el mismo usuario.
  - `removePokemon(..., saved=true)` hace `user.pokemons = pokemons` con la lista del PC (`userController.js:258`).
  - Reescribir como: `await Pokemon.deleteMany({ _id: { $in: [...user.pokemons, ...user.savedPokemons] } })` y después resetear los campos y un solo `save()`.
- **Rutas sin `await`**: `/user/maxlevel`, `/user/zone`, `/user/reset` y `/user/clear` llaman a funciones `async` sin esperar. Si fallan, la promesa queda sin capturar y en Node ≥15 eso tumba el proceso.
  - Solución general: instalar `express-async-errors` (o pasar a Express 5) y añadir un middleware de errores al final de `app.js` que responda `{ error }` con el status de `HttpError` o 500.
  - Con eso se pueden quitar los `try/catch` repetidos de las rutas.
- `index.js` hace `listen(3000)` pero el log imprime `APP_PORT`, lo que confunde. Usar `PORT` interno (3000) y dejar `APP_PORT` solo para Docker.

### 1.9 Cambios en el frontend de la Fase 1
- `fetchPokemons.js`:
  - `capture` → nuevo endpoint.
  - `setMaxLevel(maxLevel)` → `completeGym(gymId)`.
  - `getWildPokemon` sin `level`.
- `GymCombat.jsx:19` → llamar a `completeGym(gym._id)` y usar el `maxLevel` que devuelve el servidor.
- `socket.js` → `withCredentials: true`.
- `App.jsx` → el `socket.emit("login", { username })` ya no hace falta; basta con conectar.

### 1.10 Tests de la Fase 1
Un test de supertest por agujero cerrado. Ejemplos:
- El usuario A intenta `POST /user/pokemons` con un Pokémon de B → 403.
- `PUT /pokemon/level` sin enemigo derrotado → el nivel no cambia.
- `PUT /user/zone` a una zona bloqueada → 403.
- Socket sin cookie → conexión rechazada.

✅ Hecho cuando: todos los tests anteriores pasan y una partida normal (elegir inicial, salvaje, captura, entrenador, gimnasio, cambio de zona, Iron Man) funciona igual que antes.

---

## Fase 2 — Combates en servidor (rama `feat/combate-servidor`)

Idea: el cliente solo envía **intenciones** (atacar con el movimiento X, cambiar de Pokémon, capturar, huir). El servidor guarda el estado del combate, resuelve el turno completo (jugador + rival) y devuelve el resultado y un registro de lo que ha pasado para animarlo.

### 2.1 Motor de combate puro
Crear `apps/api/src/battle/engine.js` **sin acceso a BD**, solo funciones puras, fácil de testear:

- `resolveTurn(state, playerAction, rng) → { state, events[] }`
- Orden: primero la prioridad del movimiento (`move.priority`) y después la velocidad (`stats[5]`, speed × multiplier). Empate a cara o cruz.
- Precisión: `move.accuracy` (null = no falla).
- Daño: la fórmula actual de `getDamage` (`pokemonController.js`) más:
  - STAB ×1,5 si el tipo del movimiento coincide con un tipo del Pokémon,
  - crítico 1/24 ×1,5,
  - factor aleatorio 0,85–1,0,
  - usar ataque/defensa físicos o especiales según `move.damage_class.name` (`stats[1]/[2]` frente a `stats[3]/[4]`).
- Movimientos de estado (`power` nulo o 0): por ahora `events.push({type:"no-effect"})`. Los efectos se dejan para la F5.
- PP: guardar los PP restantes en el estado del combate (no en el Pokémon) para no migrar la BD todavía.
- `rng` inyectable, para que los tests sean deterministas.

Tests unitarios: tabla de tipos (×2, ×0,5, ×0), STAB, orden por velocidad, prioridad, fallo por precisión, KO.

### 2.2 Modelo `Battle`
`apps/api/src/models/battle.js`:

```js
{
  user: ObjectId(User),
  kind: "wild" | "trainer" | "gym",
  status: "active" | "won" | "lost" | "fled" | "captured",
  gym: ObjectId(Gym) | null,
  trainerIndex: Number,            // gimnasio: entrenador actual
  enemyTeam: [ObjectId(Pokemon)],  // Pokémon generados en el servidor, sin owner
  enemyActive: Number,
  pp: Map,                         // `${pokemonId}:${move}` → pp restantes
  turn: Number,
  log: [Object],                   // eventos, para depurar y repetir
  createdAt, updatedAt             // índice TTL: los combates abandonados caducan en 1 h
}
```

Este modelo **sustituye a `user.enemies`** y a `clearFight`: al acabar o caducar un combate se borran sus `enemyTeam` sin dueño.

### 2.3 Endpoints
Todos bajo `isAuth`, en `apps/api/src/routes/battle.js`.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/battle/wild` | Genera un salvaje según la zona y el nivel del usuario. Devuelve `{ battleId, enemy, team }`. |
| POST | `/api/battle/trainer` | Genera un entrenador aleatorio. El tamaño y el nivel los decide el servidor (lógica actual de `getRandomTrainerPokemons` en `apps/web`). |
| POST | `/api/battle/gym/:gymId` | Comprueba que el gimnasio es de la zona actual. Arranca el entrenador 0. |
| GET | `/api/battle/current` | Recupera un combate activo (si se recarga la página). |
| POST | `/api/battle/:id/action` | Body: `{ type: "move", moveIndex }` \| `{ type: "swap", pokemonId }` \| `{ type: "capture" }` \| `{ type: "run" }`. Resuelve el turno completo. Devuelve `{ events, state }`. |

Reglas dentro de `action`:
- Solo el dueño del combate y solo si `status === "active"`.
- `swap` gasta el turno: el rival ataca. Se mantiene la "penalización" que ya existe hoy.
- `capture` solo en `wild` (la lógica de la F1.4 pasa aquí).
- `run` prohibido en `trainer` y `gym`.
- Si un Pokémon enemigo cae:
  - `wild` → victoria. Si el nivel del enemigo es mayor, se sube un nivel (reutilizar `addLevel`).
  - `trainer` / `gym` → sale el siguiente Pokémon; se sube nivel según la regla decidida en 1.3.
- Si el último entrenador del gimnasio cae → `user.maxLevel = max(user.maxLevel, gym.maxLevel + 10)` **en el servidor**. Opcional: guardar la medalla (`user.badges.push(gym._id)`).
- Si el Pokémon activo del jugador cae → cambio automático al primero vivo (hoy lo hace `App.jsx:handleAlivePokemons`). Si no queda ninguno → `lost`; con Iron Man → `resetUser`.
- El HP del jugador se guarda en su documento `Pokemon` en cada turno, como ahora.

### 2.4 Eliminar las rutas antiguas
Cuando el frontend haya migrado, borrar:
- `POST /pokemon/attack`, `PUT /pokemon/level`, `GET /pokemon/fetch/random`, `GET /pokemon/fetch/:id` (con número), `DELETE /pokemon/saved/:id`, `POST /user/clear`
- `PUT /user/maxlevel`
- El campo `user.enemies`, con una migración que lo vacíe (o simplemente se deja de usar).

### 2.5 Frontend
1. Crear un hook `apps/web/src/hooks/useBattle.js` que encapsule `start`, `act(action)`, `state` y la reproducción de `events`. La reproducción anima uno a uno con `await sleep(400)` para reutilizar las animaciones y la `HealthBar`.
2. `CombatComponent.jsx`: el botón de espadas abre un **selector de movimientos** con los 4 `activeMoves`, su tipo y sus PP. Ahora no se elige movimiento: el servidor escoge uno al azar (`pokemonController.js:360`).
3. Reescribir `WildCombat.jsx`, `TrainerCombat.jsx` y `GymCombat.jsx` sobre `useBattle`. Desaparecen los `useEffect` encadenados de turnos (`isPlayerTurn`, `isWaiting`, `setTimeout`) y las llamadas a `attack`/`addLevel`.
4. `MisPokemons` en modo combate: el swap pasa a ser `act({type:"swap", pokemonId})`.
5. Al montar la app, si `GET /battle/current` devuelve un combate, ir directamente a esa pantalla.

### 2.6 Tests
- Motor: unitarios (2.1).
- Integración con supertest:
  - combate salvaje completo hasta la victoria,
  - captura,
  - huida,
  - gimnasio completo que sube `maxLevel`,
  - acción sobre un combate ajeno → 403,
  - acción sobre un combate terminado → 409.

✅ Hecho cuando: desde el cliente es imposible atacar dos veces seguidas, subir nivel sin ganar o subir `maxLevel` sin terminar el gimnasio, y se puede elegir movimiento.

---

## Fase 3 — PvP en servidor (rama `feat/pvp-servidor`)

Ahora el estadio (`StadiumCombatComponent.jsx`) se coordina entre los dos clientes: cada uno llama a `/attack` y avisa al otro por socket. Cualquiera puede emitir `combat-end` y ganar.

1. Añadir `kind: "pvp"` a `Battle`, con `users: [A, B]` y `pendingActions: { A?, B? }`.
2. Flujo de sockets (todo autenticado con la F1.6):
   - `challenge` → `challenge-received` → `challenge-accept` → el servidor crea el `Battle` y une a los dos sockets a la sala `battle:<id>`.
   - `action` (mismo formato que la F2.3). Cuando están las dos, el servidor llama a `resolveTurn` en modo simultáneo y emite `turn-result` a la sala.
   - Desconexión: 30 s de gracia; después, victoria para el otro jugador.
   - Se elimina el `combat-end` que envía el cliente.
3. Decidir si el PvP usa los Pokémon reales (y su HP queda dañado) o copias. Recomendación: **copias** con HP lleno y nivel normalizado (por ejemplo, 50), para no castigar al perdedor y para que el combate sea justo.
4. El motor (2.1) necesita `resolveSimultaneousTurn(state, actionA, actionB, rng)`, que reutiliza el orden por prioridad y velocidad.
5. Frontend: `StadiumCombatComponent.jsx` reutiliza `useBattle` con un "transporte" por socket en lugar de HTTP.

✅ Hecho cuando: un cliente modificado no puede alterar el resultado de un combate PvP.

---

## Fase 4 — Infraestructura (rama `chore/infra`)

1. **Node**: pasar de `node:18.17.1` (sin soporte desde abril de 2025) a `node:22-alpine` o `node:24-alpine`. Añadir `.nvmrc` en los dos repos.
2. **Dockerfile de producción** en `apps/api`:
   - multi-stage, `npm ci --omit=dev`, `CMD ["node","src/index.js"]`, usuario sin root;
   - quitar `nodemon` y el volumen `.:/app` de `docker-compose.prod.yml`.
3. **Mongo**:
   - ya está fijada a `mongo:7`. Para pasar a `mongo:8`: con `mongo:7` arrancado, `db.adminCommand({ setFeatureCompatibilityVersion: "7.0", confirm: true })`, comprobar que todo va bien y entonces cambiar la imagen. Hacerlo antes en una copia de los datos.
   - activar la autenticación (`MONGO_INITDB_ROOT_USERNAME/PASSWORD`) y crear un usuario de aplicación;
   - en dev no exponer el puerto si no hace falta;
   - backups con `mongodump` fuera del árbol del repo (antes había dumps y `.tar.gz` dentro de `nodejsmon/`; el `.gitignore` de la raíz ya los excluye).
4. **Frontend en producción**: un contenedor `nginx` con el `dist/`, o el hosting estático que uses hoy.
5. **CI (GitHub Actions)**: un workflow con dos jobs filtrados por ruta (`paths: apps/api/**` y `apps/web/**`): `npm ci` + `npm test` en `apps/api`; `npm ci` + `npm run lint` + `npm run build` en `apps/web`.
6. **Precargar PokeAPI**: `GET /pokemon/fetch/all` (cualquier usuario logueado puede lanzarlo) debe pasar a ser un script `npm run seed`, o como mínimo ir bajo `isAdmin`.
7. **Migrar el servidor de producción al monorepo** (cuando toque desplegar):
   1. `mongodump` de la base de datos de producción.
   2. Apuntar el volumen de Mongo a una ruta absoluta fuera del repo (por ejemplo, `/srv/reactmon/mongo`) y copiar allí el `data/` actual. Si no, al lanzar el compose desde `apps/api` Mongo arrancará vacío.
   3. Clonar el monorepo, copiar el `.env` a `apps/api/.env` y lanzar `docker-compose.prod.yml` desde `apps/api`.
   4. Archivar `LdMe/nodejsmon` en GitHub (antes, revisar la rama `feature/gym`, que no se importó).
8. **Opcional: npm workspaces** (`package.json` raíz con `"workspaces": ["apps/*", "packages/*"]`) cuando haga falta código compartido (`packages/shared`: tabla de tipos, constantes, esquemas de acciones de combate).
9. Quitar `console.log` de depuración en el servidor (hay muchos en `index.js` y `userController.js`) o usar un logger (`pino`).

---

## Fase 5 — Jugabilidad

**Estado:** hecho todo menos React Router. Resumen de lo implementado:
- Estados alterados (quemadura, veneno, parálisis, sueño, congelación) con inmunidades por tipo, etapas de estadísticas (-6..+6, también precisión y evasión), drenaje, retroceso y curación propia. Los movimientos guardan `meta` de PokeAPI; **tras desplegar hay que ejecutar `npm run seed` una vez** para completar los movimientos antiguos (sin ello los efectos de estado de los movimientos antiguos no se aplican, aunque los cambios de estadísticas sí).
- Experiencia: L²+10·L para subir; 12·nivel del rival × diferencia de nivel (0,5–2) × 1,5 contra entrenadores. `apps/api/src/battle/experience.js`.
- Al aprender un quinto movimiento el jugador elige cuál olvidar (aviso en el mapa).
- Dinero, tienda y mochila (`apps/api/src/items.js`): pociones, cura total, revivir, tres balls, cinco piedras y cable de enlace. Capturar gasta una ball y, si falla, el combate sigue.
- Medallas (en `user.badges`) y clasificación (medallas, capturas, victorias PvP).
- Arreglado de paso: `evolve()` devolvía a su forma anterior a los pokemon que evolucionan con piedra o intercambio.

**Limitación conocida:** la cadena evolutiva guardada solo tiene la primera rama, así que Eevee solo evoluciona con Piedra agua (Vaporeon), y Gloom con Piedra hoja.

**Pendiente — React Router:** hoy la navegación es un estado (`gameStates`) sin URLs. Pasar a rutas toca todas las vistas y el flujo de `App.jsx`; aporta el botón "atrás" y enlaces directos, pero no cambia la jugabilidad. Se puede hacer de forma incremental: primero `/`, `/combate`, `/estadio`, `/tienda`... con un `<Routes>` que renderice los mismos componentes, y después quitar `gameStates`.

Ideas originales de esta fase, para referencia:

Ordenadas de menor a mayor esfuerzo:

1. **Experiencia real**: cada victoria da XP según el nivel del rival, en lugar del "+1 nivel si el rival era más fuerte". El campo `xp` se añade a `Pokemon`.
2. **Medallas visibles** en el perfil: ya existe un modelo `badge.js` sin usar.
3. **Efectos de estado** (veneno, parálisis, quemadura, sueño) y cambios de estadísticas: los datos ya están en `Move.meta` y `stat_changes`.
4. **Objetos**: pociones, Poké Balls con distintos multiplicadores de captura. Una moneda que se gana en combates y una tienda en la Metrópolis Luminosa.
5. **Elegir qué movimiento olvidar** al aprender uno nuevo (hoy `addMove` lo decide solo).
6. **Clasificación**: por medallas, Pokédex capturada y victorias PvP.
7. **React Router** en lugar de `gameStates`: que funcionen el botón "atrás" y las URLs (`/combate`, `/pokedex`).
8. **Evoluciones por piedra o intercambio**: ahora se bloquean al pasar de nivel 35 (`evolutionController.js`).

---

## Checklist general

- [x] Monorepo (`chore/monorepo`)
- [x] F0: tests en verde, lint sin errores
- [x] F1: ownership, cookie, socket auth, captura en servidor, zona validada, `resetUser`, errores async
- [x] F2: motor + `Battle` + endpoints + frontend con selector de movimientos; rutas antiguas borradas
- [x] F3: PvP en servidor
- [x] F4: Node 24, Docker de producción, Mongo con auth, CI (ver docs/DESPLIEGUE.md)
- [x] F5: estados alterados y etapas, experiencia, elegir movimiento a olvidar, objetos/dinero/tienda, medallas, clasificación, piedras y cable de enlace
- [ ] F5.7: React Router (pendiente, ver abajo)
- [ ] Economía, PC, cría y mercado (diseño en docs/ECONOMIA-Y-CRIA.md)

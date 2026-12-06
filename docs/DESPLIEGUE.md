# Despliegue

Producción se levanta con [`docker-compose.prod.yml`](../docker-compose.prod.yml) desde la raíz del repo:

| Servicio | Qué es | Notas |
|---|---|---|
| `mongo` | MongoDB 7 con autenticación | Datos en `MONGO_DATA_DIR`, fuera del repo. Sin puertos publicados. |
| `api` | API (Node 24, `node src/index.js`, usuario sin privilegios) | Detrás de `nginx-proxy` en `API_HOST`. Healthcheck en `/api/health`. |
| `web` | Frontend estático con nginx | **Opcional** (`--profile web`). Detrás de `nginx-proxy` en `WEB_HOST`. |

Todo se configura con un único `.env` en la raíz (plantilla: [`.env.prod.example`](../.env.prod.example)).
Requisito en el servidor: la red externa `nginx-proxy` que ya usa el despliegue actual.

---

## Migrar desde el despliegue antiguo (`nodejsmon`)

El despliegue actual es el repo `nodejsmon` con su `docker-compose.prod.yml`: contenedores `mongo_nodejsmon` y `nodejsmon`, y los datos de Mongo en `nodejsmon/data`. El plan:

1. Copiar los datos a un directorio fuera del repo.
2. Activar la autenticación de Mongo.
3. Levantar el monorepo.

El directorio antiguo no se toca, así que volver atrás es inmediato.

Tiempo de corte estimado: 5–10 minutos (pasos 4 a 7).

### 0. Comprobar la versión de Mongo de producción

```bash
docker exec mongo_nodejsmon mongod --version | head -1
docker exec mongo_nodejsmon mongosh --quiet --eval 'db.adminCommand({getParameter:1, featureCompatibilityVersion:1}).featureCompatibilityVersion.version'
```

- Mongo 6.x o 7.x con compatibilidad 6.0 o 7.0 (lo esperable: la copia local está en 6.0): **sigue tal cual**. `mongo:7` abre esos datos.
- Mongo 8.x con compatibilidad 8.0: cambia `image: mongo:7` por `image: mongo:8` en `docker-compose.prod.yml` antes del paso 6. Mongo no puede volver a una versión anterior.

### 1. Copia de seguridad (sin parar nada)

```bash
docker exec mongo_nodejsmon mongodump --archive --gzip > ~/reactmon-backup-$(date +%F).gz
ls -lh ~/reactmon-backup-*.gz   # que no pese 0 bytes
```

### 2. Clonar el monorepo y preparar el `.env`

```bash
git clone git@github.com:LdMe/reactmon.git /srv/reactmon/app
cd /srv/reactmon/app
cp .env.prod.example .env
```

Rellenar `.env`:
- `JWT_SECRET`: el mismo que el `.env` antiguo, para que las sesiones abiertas sigan valiendo. O uno nuevo (`openssl rand -hex 32`), y todo el mundo tendrá que volver a entrar.
- `MONGO_ROOT_PASSWORD` y `MONGO_APP_PASSWORD`: nuevas, **solo letras y números** (van dentro de la URI de conexión).
- `DB_NAME`: el `DB_NAME` del `.env` antiguo (normalmente `nodejsmon`).
- `API_HOST`, `FRONTEND_URL`, `LETSENCRYPT_EMAIL`: los mismos valores que hoy.

### 3. Construir las imágenes (sin parar nada)

```bash
docker compose -f docker-compose.prod.yml build
```

### 4. Parar el despliegue antiguo (empieza el corte)

```bash
cd /ruta/a/nodejsmon
docker compose -f docker-compose.prod.yml down
```

### 5. Copiar los datos de Mongo fuera del repo

```bash
sudo mkdir -p /srv/reactmon
sudo cp -a /ruta/a/nodejsmon/data /srv/reactmon/mongo   # = MONGO_DATA_DIR
```

Se copian, no se mueven: `nodejsmon/data` queda intacto para volver atrás.

### 6. Crear los usuarios de Mongo y arrancar

```bash
cd /srv/reactmon/app
sh deploy/mongo-create-users.sh        # crea root y el usuario de la app (idempotente)
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps   # mongo y api "healthy"
```

### 7. Comprobar

```bash
curl -s https://$API_HOST/api/health        # {"ok":true,"db":true}
docker compose -f docker-compose.prod.yml logs --tail 50 api
```

Completar los datos que faltan (efectos de los movimientos guardados antes de la Fase 5). Solo hace falta una vez y tarda unos segundos:

```bash
docker compose -f docker-compose.prod.yml exec api npm run seed
```

Después, entrar en el juego con una cuenta existente y jugar un combate.

### 8. Frontend

La URL de la API se fija al compilar. Hay dos opciones:

- **En este mismo servidor**, con el contenedor `web`. Rellena `WEB_HOST` en el `.env`; si el frontend ya se sirve desde aquí con otro contenedor, páralo antes.
  ```bash
  docker compose -f docker-compose.prod.yml --profile web up -d --build
  ```
- **Donde se aloja ahora**: compilar y subir `apps/web/dist` como hasta ahora.
  ```bash
  cd apps/web && npm ci && VITE_BACKEND_HOST=https://$API_HOST npm run build
  ```

### Volver atrás

```bash
cd /srv/reactmon/app && docker compose -f docker-compose.prod.yml --profile web down
cd /ruta/a/nodejsmon && docker compose -f docker-compose.prod.yml up -d
```

Lo que se haya jugado con el despliegue nuevo se pierde, porque el antiguo sigue usando su `data/`. Si hace falta conservarlo, restaura un `mongodump` del nuevo.

### Cuando todo funcione (unos días después)

- Archivar el repo `LdMe/nodejsmon` en GitHub. Antes, revisar la rama `feature/gym`, que no se importó.
- Borrar `/ruta/a/nodejsmon/data` y los `.tar.gz` y dumps viejos.

---

## Actualizar

```bash
cd /srv/reactmon/app
git pull
docker compose -f docker-compose.prod.yml up -d --build   # añadir --profile web si se usa
```

Tras actualizar, completa lo que haga falta (datos e imágenes nuevos) con:

```bash
docker compose -f docker-compose.prod.yml exec api npm run setup
```

Es idempotente: lo que ya está no se vuelve a descargar ni a crear (ver [Rellenar la base de datos y las imágenes](#rellenar-la-base-de-datos-y-las-imágenes)).

Sin opciones, el seed solo crea lo que falta y no pisa nada. Para actualizar contenido que ya existe:

```bash
docker compose -f docker-compose.prod.yml exec api npm run seed -- --force --dry-run   # ver qué cambiaría
docker compose -f docker-compose.prod.yml exec api npm run seed -- --force             # aplicarlo
```

| Opción | Qué hace |
|---|---|
| `--update-gyms` | Sobrescribe los gimnasios de las zonas por defecto y la Liga con `content/gen1.js` (las medallas ganadas siguen valiendo). Quita el gimnasio de las zonas que ya no deben tenerlo. |
| `--update-zones` | Sobrescribe descripción, especies, entrenadores y requisitos de las zonas por defecto (no imágenes ni rarezas). |
| `--update-packs` | Devuelve los sobres por defecto a sus valores actuales (los creados en el panel no se tocan). |
| `--force` | Las tres anteriores. |
| `--dry-run` | Enseña lo que cambiaría, sin guardar nada. |

**Ojo con el `-f docker-compose.prod.yml`:** sin él, `docker compose` usa el `docker-compose.yml` de desarrollo y falla porque busca `apps/api/.env`, que en el servidor no existe. Para no tener que escribirlo, añade `COMPOSE_FILE=docker-compose.prod.yml` al `.env` de la raíz (está en `.env.prod.example`).

### Rellenar la base de datos y las imágenes

Un solo comando deja el juego con todo lo que necesita para no depender de PokeAPI ni de GitHub mientras se juega:

```bash
docker compose -f docker-compose.prod.yml exec api npm run setup
```

Hace, por orden (y en local igual, con `npm run setup` en `apps/api`):

| Paso | Qué hace |
|---|---|
| `npm run seed` | Pokemon (1-`MAX_POKEMON`), especies, tipos, evoluciones, hábitats, **todos los movimientos que pueden aprender con su descripción**, zonas y contenido de la 1ª generación. Las opciones del seed se pasan igual: `npm run setup -- --update-packs`. |
| `npm run fetch-sprites` | Copia local de las imágenes de pokemon (animadas de Negro/Blanco y fijas, normales y shiny, de frente y de espaldas) y de los iconos de objetos, en el volumen `sprites`. La API las sirve en `/api/sprites/...`. |
| `npm run check-data` | Comprueba que no falta nada y lo dice. |

- **Solo descarga lo que falta.** La primera vez tarda (miles de peticiones; unos 50–60 MB de imágenes); después, segundos. Si se corta, se vuelve a ejecutar y sigue donde se quedó.
- Las imágenes que no existen en PokeAPI se apuntan en `.missing.json` (dentro del volumen) para no volver a pedirlas.
- Mientras una imagen no esté en la copia local, el juego usa la de GitHub: nada se rompe si aún no se ha ejecutado.
- Los sprites de entrenadores van en el repositorio (`apps/web/public/trainers`), no hace falta descargarlos.
- Copia de seguridad del volumen de imágenes: como la de `uploads` (abajo), con `reactmon_sprites`. Aunque no hace falta: se pueden volver a descargar con `npm run setup`.

### Imágenes subidas desde el panel (zonas de día y de noche)

Las imágenes que se suben en *Admin > Zonas* se guardan en el volumen de Docker `uploads` (`/app/uploads` dentro de la API) y se sirven en `https://<API_HOST>/api/uploads/...`. El volumen se crea solo al hacer `up -d --build`; no se borra al reconstruir, solo con `docker compose down -v` (no uses `-v`).

El navegador las reduce y las pasa a WebP antes de subirlas (suelen quedar por debajo de 200 KB), así que no hace falta tocar el límite de nginx-proxy (1 MB por defecto). La API acepta como mucho 3 MB y solo PNG, JPG o WebP.

Para incluirlas en una copia de seguridad:

```bash
docker run --rm -v reactmon_uploads:/data -v "$PWD":/backup alpine tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

(El nombre del volumen lleva delante el del proyecto de compose: compruébalo con `docker volume ls | grep uploads`.)

### Tres generaciones (MAX_POKEMON=386)

Desde esta versión el juego tiene las especies 1-386. Si el `.env` del servidor tiene `MAX_POKEMON=151`, cámbialo a `386` (o quita la línea: es el valor por defecto) y, tras actualizar, descarga las especies nuevas y actualiza los hábitats (tarda unos minutos):

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec api npm run seed
```

Para comprobar qué valor usa de verdad la API (si sale `151`, el `.env` sigue sin cambiar o falta reconstruir):

```bash
docker compose -f docker-compose.prod.yml exec api printenv MAX_POKEMON
```

*Admin > Resumen > Especies* muestra cuántas hay descargadas de cada generación y en cuántas zonas salen, y avisa si `MAX_POKEMON` es menor que 386 o si faltan especies por descargar.

Las zonas que ya existen siguen solo con la 1ª generación. Para que salgan pokemon de otras generaciones, márcalas en *Admin > Zonas > Generaciones*, o crea zonas nuevas.

## Copias de seguridad

```bash
docker compose -f docker-compose.prod.yml exec -T mongo \
  sh -c 'mongodump -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --archive --gzip' \
  > /srv/reactmon/backups/reactmon-$(date +%F).gz
```

Restaurar: lo mismo con `mongorestore --archive --gzip --drop` y el fichero por la entrada estándar.

## Instalación nueva (sin datos)

Con `MONGO_DATA_DIR` apuntando a un directorio vacío, Mongo crea solo los dos usuarios (`deploy/mongo-init/`). Después hay que descargar los datos y las imágenes y crear las zonas (tarda un buen rato la primera vez):

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec api npm run setup
```

Las zonas, los gimnasios y los ajustes del juego (zona y objetos iniciales, multiplicadores, precios de la tienda) se configuran desde el **panel de administración** (botón *Admin* del mapa). El primer administrador hay que crearlo en la base de datos; los siguientes, desde el propio panel (*Jugadores > Rol*):

```bash
docker compose -f docker-compose.prod.yml exec mongo \
  sh -c 'mongosh -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin "$DB_NAME" \
  --eval "db.users.updateOne({ username: \"TU_USUARIO\" }, { \$set: { role: \"admin\" } })"'
```

---

## Pasar de Mongo 7 a Mongo 8

Es opcional y conviene hacerlo **en un paso aparte**, no junto con la migración. Probado sobre una copia de los datos reales; el orden importa:

- `mongo:8` ya es la 8.3, que solo abre datos que estén en compatibilidad 8.0.
- Por eso hay que pasar antes por `mongo:8.0`.

```bash
C="docker compose -f docker-compose.prod.yml"
ROOT='-u root -p <MONGO_ROOT_PASSWORD> --authenticationDatabase admin'

# 0. copia de seguridad (ver arriba)
# 1. con mongo:7 en marcha: compatibilidad 7.0
$C exec mongo mongosh --quiet $ROOT --eval 'db.adminCommand({ setFeatureCompatibilityVersion: "7.0", confirm: true })'
# 2. image: mongo:8.0 en docker-compose.prod.yml, y arrancar
$C up -d mongo
# 3. compatibilidad 8.0
$C exec mongo mongosh --quiet $ROOT --eval 'db.adminCommand({ setFeatureCompatibilityVersion: "8.0", confirm: true })'
# 4. image: mongo:8 (o la 8.x que toque) y arrancar todo
$C up -d
```

Una vez en compatibilidad 8.0 no se puede volver a Mongo 7 con esos datos; para eso está la copia del paso 0.

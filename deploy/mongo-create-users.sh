#!/bin/sh
# Activa la autenticación en una base de datos que YA tiene datos (migración desde el
# despliegue antiguo, que no usaba usuarios). Arranca mongod sin --auth dentro de un
# contenedor temporal sobre MONGO_DATA_DIR, crea los usuarios del .env y lo apaga.
# Idempotente. Ejecutar desde la raíz del repo, con el resto de servicios parados:
#   sh deploy/mongo-create-users.sh
set -eu
# COMPOSE permite añadir opciones (otro --env-file, un override, -p ...)
COMPOSE=${COMPOSE:-docker compose -f docker-compose.prod.yml}
$COMPOSE run --rm --no-deps \
  -v "$(pwd)/deploy/mongo-create-users.js:/tmp/create-users.js:ro" \
  --entrypoint sh mongo -c '
    mongod --dbpath /data/db --bind_ip 127.0.0.1 --fork --logpath /tmp/mongod.log &&
    mongosh --quiet /tmp/create-users.js &&
    mongod --dbpath /data/db --shutdown'

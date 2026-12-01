# Reactmon

Juego web de combates inspirado en Pokémon. Monorepo con frontend y backend.

**Jugar:** https://reactmon.lafuentedanel.com

| Carpeta | Qué es | Stack |
|---|---|---|
| [`apps/web`](apps/web) | Frontend | React 18, Vite, Sass, socket.io-client |
| [`apps/api`](apps/api) | Backend (antes repo `nodejsmon`) | Node 24, Express 5, MongoDB/Mongoose, socket.io, JWT (jose) |

Los combates (contra la máquina y PvP) se resuelven en el servidor: el cliente solo envía la acción elegida y anima el resultado.

## Desarrollo local

Requisitos: Node 24 (`nvm use`) y Docker.

```bash
# 1. Mongo + API (con recarga automática)
cp apps/api/.env.example apps/api/.env   # y rellénalo
docker compose up --build                # desde la raíz
# primera vez con la base de datos vacía (descarga PokeAPI, unos minutos):
docker compose exec node npm run seed

# 2. Frontend
cd apps/web
cp .env.example .env                     # VITE_BACKEND_HOST=http://localhost:3006
npm install
npm run dev
```

Tests de la API (no necesitan Docker ni red: Mongo en memoria): `cd apps/api && npm test`

## Documentación

- [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md): producción, migración desde el despliegue antiguo, copias de seguridad y actualización de Mongo.
- [docs/GUIA-MEJORAS.md](docs/GUIA-MEJORAS.md): plan de mejoras por fases y su estado.

## Historial

El historial de `nodejsmon` se importó completo en `apps/api` (`git log --follow apps/api/...`).

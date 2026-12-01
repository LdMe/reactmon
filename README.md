# Reactmon

Juego web de combates inspirado en Pokémon. Monorepo con frontend y backend.

**Jugar:** https://reactmon.lafuentedanel.com

| Carpeta | Qué es | Stack |
|---|---|---|
| [`apps/web`](apps/web) | Frontend | React 18, Vite, Sass, socket.io-client |
| [`apps/api`](apps/api) | Backend (antes repo `nodejsmon`) | Node, Express, MongoDB/Mongoose, socket.io, JWT |

## Desarrollo local

```bash
# 1. Backend + Mongo
cp apps/api/.env.example apps/api/.env   # y rellénalo
docker compose up --build                # desde la raíz

# 2. Frontend
cd apps/web
cp .env.example .env                     # VITE_BACKEND_HOST=http://localhost:3006
npm install
npm run dev
```

Más detalles en el README de cada app.

## Historial

El historial de `nodejsmon` se importó completo en `apps/api` (`git log --follow apps/api/...`).

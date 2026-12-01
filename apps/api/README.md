# Nodejsmon Backend


Nodejsmon is the backend service for the Reactmon game, providing a robust API built with Node.js and MongoDB. This project demonstrates modern backend development practices, including containerization with Docker and environment-based configuration.

## 🚀 Features

- RESTful API for Pokémon game mechanics
- User authentication and authorization
- Database integration with MongoDB
- Dockerized for easy deployment and scaling

## 🛠️ Technologies Used

- Node.js
- Express.js
- MongoDB
- Docker
- JWT for authentication

## 🏗️ Setup

Forma parte del monorepo `reactmon`: ver el [README de la raíz](../../README.md) para el entorno de desarrollo
y [docs/DESPLIEGUE.md](../../docs/DESPLIEGUE.md) para producción.

```bash
npm test        # tests (Mongo en memoria, sin red)
npm run dev     # nodemon
npm start       # node src/index.js
npm run seed    # descarga PokeAPI y crea hábitats y zonas (idempotente)
```

## 🌐 API

- REST bajo `/api` (rutas en `src/routes`). Combates contra la máquina: `/api/battle`.
- Socket.io (autenticado con la cookie de sesión) para el estadio PvP: ver `src/socket.js`.
- Motor de combate puro en `src/battle/engine.js`.
- `GET /api/health` para el healthcheck.

## 🔐 Variables de entorno

| Variable | Para qué |
|---|---|
| `MONGO_URI` | URI completa de Mongo. Si no está, se construye con `DB_HOST` y `DB_NAME`. |
| `DB_HOST`, `DB_NAME` | Host y base de datos (desarrollo con docker-compose). |
| `DB_PORT`, `APP_PORT` | Puertos publicados en el host por el compose de desarrollo. |
| `JWT_SECRET` | Obligatoria. Firma las sesiones. |
| `FRONTEND_URL`, `FRONTEND_TEST_URL` | Orígenes permitidos por CORS. |
| `NODE_ENV` | `production` activa cookies `secure` + `sameSite=none`. |
| `PORT` | Puerto interno (3000 por defecto). |
| `MAX_POKEMON` | Pokémon disponibles (151 por defecto). |
| `PVP_GRACE_MS` | Margen para volver a un PvP tras desconectarse (30000 por defecto). |

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/LdMe/nodejsmon/issues).

## 📦 Deployment

This application is containerized using Docker, making it easy to deploy to various cloud platforms or your own infrastructure.

## 📬 Contact

If you have any questions about the project or would like to connect, feel free to reach out:

- LinkedIn: https://www.linkedin.com/in/danel-lafuente/
- Portfolio: https://lafuentedanel.com
---

Happy coding and may your servers always be up! 🎉
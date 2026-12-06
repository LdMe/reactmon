# Imagen de la API. Dos objetivos:
#   dev  -> todas las dependencias y nodemon (docker-compose.dev.yml monta el código)
#   prod -> solo dependencias de producción, usuario sin privilegios, node directamente
FROM node:24-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS dev
RUN npm ci
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

FROM base AS prod
ENV NODE_ENV=production
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY scripts ./scripts
COPY zones.json ./
COPY content ./content
# Carpetas de imágenes subidas y de sprites (volúmenes en docker-compose.prod.yml): del usuario node para poder escribir
RUN mkdir -p /app/uploads /app/sprites && chown node:node /app/uploads /app/sprites
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "src/index.js"]

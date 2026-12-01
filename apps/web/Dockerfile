# Frontend estático: se compila con Vite y se sirve con nginx.
# La URL de la API se fija al compilar: --build-arg VITE_BACKEND_HOST=https://api.ejemplo.com
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_BACKEND_HOST
RUN test -n "$VITE_BACKEND_HOST" || (echo "Falta --build-arg VITE_BACKEND_HOST" && exit 1)
ENV VITE_BACKEND_HOST=$VITE_BACKEND_HOST
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

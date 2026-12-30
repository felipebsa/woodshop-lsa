# Monta o site com Node e serve os arquivos com o Caddy. O Railway usa este arquivo sozinho.
FROM node:22-alpine AS montar
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG RAILWAY_PUBLIC_DOMAIN
ARG SITE_URL
ARG PUBLIC_SISTEMA_URL
ENV RAILWAY_PUBLIC_DOMAIN=$RAILWAY_PUBLIC_DOMAIN SITE_URL=$SITE_URL PUBLIC_SISTEMA_URL=$PUBLIC_SISTEMA_URL
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=montar /app/dist /srv

# syntax=docker/dockerfile:1.7
# Build context: repository root (see docker-compose.yml).

FROM node:24-alpine AS build
ENV CI=true PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN npm install -g pnpm@12.15.0
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/frontend/package.json apps/frontend/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter frontend...
COPY apps/frontend apps/frontend
RUN pnpm --filter frontend build

# Static files served by unprivileged nginx (port 8080).
# /api, /health and /ready are proxied to the backend (API_UPSTREAM).
FROM nginxinc/nginx-unprivileged:1.29-alpine AS runner
ENV API_UPSTREAM=http://backend:3000 \
    API_BASE_URL="" SUPABASE_URL="" SUPABASE_ANON_KEY="" DEV_AUTH=false
COPY apps/frontend/docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY --chmod=755 apps/frontend/docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
COPY --from=build /repo/apps/frontend/dist/frontend/browser /usr/share/nginx/html
USER root
RUN touch /usr/share/nginx/html/config.json && chown nginx /usr/share/nginx/html/config.json
USER nginx
EXPOSE 8080

# syntax=docker/dockerfile:1.7
# Build context: repository root (see docker-compose.yml).
# Targets: `migrate` (one-shot `prisma migrate deploy`) and `runner` (the API).

FROM node:24-alpine AS base
ENV CI=true PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN npm install -g pnpm@12.15.0 && apk add --no-cache libc6-compat
WORKDIR /repo

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/backend/package.json apps/backend/
COPY packages/database/package.json packages/database/
COPY packages/crypto/package.json packages/crypto/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter backend...

FROM deps AS build
COPY packages/crypto packages/crypto
COPY packages/database packages/database
COPY apps/backend apps/backend
RUN pnpm --filter backend... build \
 && pnpm --filter backend deploy --prod --legacy /out

# One-shot migrations (Prisma CLI + schema + migrations). Exits when done.
# Local compose overrides the command to also run the fictitious seed.
FROM build AS migrate
WORKDIR /repo/packages/database
CMD ["pnpm", "migrate:deploy"]

FROM node:24-alpine AS runner
ENV NODE_ENV=production PORT=3000
WORKDIR /app
RUN apk add --no-cache libc6-compat tini \
 && addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /out ./
USER app
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]

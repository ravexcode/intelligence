# Intelligence

**Intelligence by Ravexcode**: un SaaS para desarrollar apps con AI. Junta issues, GitHub Workflows, repos y una
puerta de merge con revisión humana en un solo lugar. Producto, alcance y fechas: [`docs/ROADMAP.md`](docs/ROADMAP.md).

Este repositorio es un monorepo con la API, la web y la base de datos.

| Paquete                                  | Stack                                                                   | Puerto local     |
| ---------------------------------------- | ----------------------------------------------------------------------- | ---------------- |
| [`apps/backend`](apps/backend)           | NestJS 12 + Fastify 5, Zod, Prisma 7, auth propio con GitHub OAuth      | `3000` (`/docs`) |
| [`apps/frontend`](apps/frontend)         | Angular 22, cliente solo de la API (UI provisional hasta el Figma)      | `4200`           |
| [`packages/database`](packages/database) | PostgreSQL 17 + Prisma (migraciones con rollback, RLS por organización) | `54322`          |
| [`packages/crypto`](packages/crypto)     | Cifrado por campo (envelope AES-256-GCM), índice ciego HMAC, UUIDv7     | —                |

## Requisitos

- Node **24** (`.nvmrc`) y **pnpm 12** (`corepack enable` o `npm i -g pnpm@12`)
- Docker con Compose v2
- Opcional: [Engram](https://github.com/Gentleman-Programming/engram), memoria persistente para agentes (`.mcp.json`)

## Inicio rápido

```bash
pnpm install
pnpm setup:local      # genera .env locales con secretos ALEATORIOS (ningún ejemplo trae secretos)
pnpm db:generate      # compila @intelligence/crypto y @intelligence/database
pnpm docker:up        # db → migrate (+ seed ficticio) → backend → frontend
```

- Web: http://localhost:4200 (entra con el acceso local de desarrollo)
- API: http://localhost:3000/api/v1 · Swagger: http://localhost:3000/docs · Salud: `/health`, `/ready`
- Login local (usuario ficticio, solo con `AUTH_DEV_LOGIN=true`):
  `curl -X POST localhost:3000/api/v1/auth/dev-login -H 'Origin: http://localhost:4200' -H 'Content-Type: application/json' -d '{"username":"dev-user"}'`
- GitHub OAuth: crea una OAuth App con callback `http://localhost:4200/api/v1/auth/github/callback` y pon
  `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` en `.env` y `apps/backend/.env`.

## Desarrollo con hot reload

```bash
pnpm docker:db                  # solo Postgres en :54322
pnpm db:deploy && pnpm db:seed  # migraciones (RLS incluido) + datos ficticios cifrados
pnpm --filter backend dev       # API :3000
pnpm --filter backend test:e2e  # matriz de permisos, aislamiento RLS, sesiones y audit contra la DB real
```

## Base de datos: local, Supabase o Neon

El schema es Postgres estándar (sin `auth.*` ni `storage.*`), así que corre igual en local, Supabase o Neon
(decisión de producción pendiente). `DATABASE_URL` = conexión con pooler (runtime), `DIRECT_URL` = directa
(migraciones). Detalle en [`packages/database/AGENTS.md`](packages/database/AGENTS.md).

## Scripts de raíz

| Script                                                            | Qué hace                                                 |
| ----------------------------------------------------------------- | -------------------------------------------------------- |
| `pnpm setup:local`                                                | genera `.env` locales con secretos aleatorios            |
| `pnpm dev`                                                        | backend y frontend en modo watch                         |
| `pnpm build` · `pnpm test` · `pnpm lint` · `pnpm typecheck`       | lo mismo que corre CI, para todo el workspace            |
| `pnpm db:migrate` · `pnpm db:deploy` · `pnpm db:down`             | crear / aplicar / revertir migraciones                   |
| `pnpm db:test-rollback`                                           | aplica, revierte todo, verifica schema vacío y re-aplica |
| `pnpm db:seed` · `pnpm db:studio`                                 | seed ficticio, Prisma Studio                             |
| `pnpm docker:up` · `docker:down` · `docker:reset` · `docker:logs` | stack local (`reset` borra la DB)                        |

## Arquitectura

```
Cliente (web / Zed / MCP / agente) ──► NestJS + Fastify (:3000) ──► PostgreSQL
                                        │ AccessTokenGuard → Throttler → modules/* (dominio)
                                        │ TenantService: SET LOCAL ROLE intelligence_app + app.user_id → RLS
                                        │ FieldCrypto (envelope AES-256-GCM, KEK fuera de la DB) · audit append-only
                                        └ services/* (integraciones): GitHub OAuth, webhooks firmados
```

- **Dominio** en `apps/backend/src/modules` (auth, users, organizations, projects, repos, issues).
  **Integraciones** en `apps/backend/src/services`. Rutas `/api/v1/organizations/:orgId/...`.
- **Seguridad**: todo privado salvo `@Public()`; roles por organización verificados en el service **y** en Postgres
  (RLS); refresh token rotativo en cookie httpOnly; datos sensibles cifrados por campo; audit en la misma transacción.
- **Errores**: `{ statusCode, code, message, details?, requestId }`.
- Decisiones: [`docs/adr/0002-auth-tenancy-encryption.md`](docs/adr/0002-auth-tenancy-encryption.md).
  Requisitos por área: [`docs/back.md`](docs/back.md), [`docs/database.md`](docs/database.md), [`docs/front.md`](docs/front.md).

## CI/CD (`.github/workflows`)

- **CI** (`ci.yml`): format, lint, typecheck, tests y build; en Postgres limpio: rollback completo de migraciones,
  drift del schema, RLS en todas las tablas, seed y e2e de la API (con claves efímeras generadas en el job);
  build de imágenes Docker y `pnpm audit`.
- **PR title** (`pr-title.yml`): Conventional Commits. **Dependabot**: npm, Actions y Docker, semanal.

La rama `master` se protege con [`.github/branch-protection.json`](.github/branch-protection.json) (PR obligatorio,
1 aprobación de CODEOWNERS, checks de CI en verde, historial lineal, sin force-push). Aplicar: `./scripts/protect-master.sh`
(en repos privados requiere GitHub Pro o Team).

## Agentes de AI

- [`AGENTS.md`](AGENTS.md) en la raíz (`CLAUDE.md` lo importa) e instrucciones propias en cada paquete. Desde la raíz,
  los `AGENTS.md` de los paquetes se ignoran.
- Skills por ámbito en `.agents/skills` (con enlaces en `.claude/skills`), fijadas en `skills-lock.json`.
  Para restaurarlas: `npx skills experimental_install`.
- Plantilla de oneshot: [`docs/agents/ONESHOT.md`](docs/agents/ONESHOT.md). Decisiones de arquitectura: [`docs/adr`](docs/adr).

## Licencia

Software propietario. Consulta [`LICENSE.md`](LICENSE.md).

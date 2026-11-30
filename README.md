# Intelligence

**Intelligence by Ravexcode**: un SaaS para desarrollar apps con AI. Junta issues, GitHub Workflows, repos y una
puerta de merge con revisión humana en un solo lugar. Producto, alcance y fechas: [`docs/ROADMAP.md`](docs/ROADMAP.md).

Este repositorio es un monorepo con la API, la web y la base de datos.

| Paquete                                  | Stack                                                       | Puerto local     |
| ---------------------------------------- | ----------------------------------------------------------- | ---------------- |
| [`apps/backend`](apps/backend)           | NestJS 12 + Fastify 5, Zod, Prisma 7, Supabase Auth (JWT)   | `3000` (`/docs`) |
| [`apps/frontend`](apps/frontend)         | Angular 22 (zoneless, signals), GSAP, nginx en producción   | `4200`           |
| [`packages/database`](packages/database) | PostgreSQL de Supabase + Prisma (migraciones, RLS, storage) | `54322`          |

## Requisitos

- Node **24** (`.nvmrc`) y **pnpm 12** (`corepack enable` o `npm i -g pnpm@12`)
- Docker con Compose v2
- Opcional: [Engram](https://github.com/Gentleman-Programming/engram), memoria persistente para agentes (`.mcp.json`)

## Inicio rápido: todo en Docker

```bash
cp .env.example .env          # ajusta SUPABASE_JWT_SECRET
pnpm install
pnpm db:generate             # compila @intelligence/database (cliente Prisma)
pnpm docker:up                # db → migrate → backend → frontend
```

- Web: http://localhost:4200
- API: http://localhost:3000/api/v1 · Swagger: http://localhost:3000/docs · Salud: `/health`, `/ready`

Para iniciar sesión en local, genera un token de desarrollo y pégalo en `/login`:

```bash
pnpm --filter backend token:dev
```

## Desarrollo con hot reload

```bash
pnpm db:generate                                 # cliente Prisma + tipos (tras cada install/cambio de schema)
pnpm docker:db                                   # solo Postgres (Supabase) en :54322
cp packages/database/.env.example packages/database/.env
cp apps/backend/.env.example apps/backend/.env
pnpm db:deploy && pnpm db:seed                   # migraciones + RLS + storage + datos demo
pnpm dev                                         # API :3000 + web :4200 (proxy /api)
```

## Supabase: local y Cloud

|                            | Local (Docker)                                            | Supabase Cloud                                                    |
| -------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------- |
| `DATABASE_URL` (runtime)   | `postgresql://postgres:postgres@localhost:54322/postgres` | Transaction pooler `:6543` + `?pgbouncer=true&connection_limit=1` |
| `DIRECT_URL` (migraciones) | igual                                                     | Session pooler `:5432` o conexión directa                         |
| Verificación de JWT        | `SUPABASE_JWT_SECRET` (HS256)                             | `SUPABASE_URL` (JWKS), con HS256 como respaldo                    |
| OAuth (GitHub, etc.)       | no disponible (usa `token:dev`)                           | `SUPABASE_URL` + `SUPABASE_ANON_KEY` en el front                  |
| Storage (buckets)          | se omite: la imagen no trae el schema `storage`           | `pnpm db:deploy` crea buckets y políticas                         |

Para tener Auth y Storage completos en local puedes usar la CLI de Supabase (`supabase start`) y apuntar
`DATABASE_URL`/`DIRECT_URL` a su base.

## Scripts de raíz

| Script                                                            | Qué hace                                      |
| ----------------------------------------------------------------- | --------------------------------------------- |
| `pnpm dev`                                                        | backend y frontend en modo watch              |
| `pnpm build` · `pnpm test` · `pnpm lint` · `pnpm typecheck`       | lo mismo que corre CI, para todo el workspace |
| `pnpm format` / `pnpm format:check`                               | Prettier                                      |
| `pnpm db:migrate`                                                 | crea y aplica una migración (dev)             |
| `pnpm db:deploy`                                                  | aplica migraciones y `storage.sql`            |
| `pnpm db:seed` · `pnpm db:studio` · `pnpm db:storage`             | seed, Prisma Studio, re-aplicar storage       |
| `pnpm docker:up` · `docker:down` · `docker:reset` · `docker:logs` | stack local (`reset` borra la DB)             |

## Arquitectura

```
Browser ──► nginx (frontend :8080→4200) ──/api, /health──► NestJS/Fastify (:3000) ──► Postgres (Supabase)
               │ SPA Angular + /config.json en runtime           │ Guard JWT global → Throttler → services/*
               └─ OAuth con Supabase Auth (Cloud)                 └─ Prisma 7 (adapter pg)     RLS en todas las tablas
```

- **API (MSC)**: cada servicio conectado es un módulo en `apps/backend/src/services/<nombre>` con Module, Service y
  Controller, y se registra en `services.module.ts`. Las rutas viven en `/api/v1/...`.
- **Seguridad**: todas las rutas son privadas salvo que lleven `@Public()`. Cada query se filtra por dueño. Las
  entradas se validan con Zod estricto. Helmet, CORS con lista de orígenes, límite de body de 1 MiB, rate limiting por
  usuario o IP con respuesta 429 y `Retry-After`, y RLS en Postgres como segunda línea de defensa.
- **Errores**: todos usan la forma `{ statusCode, code, message, details?, requestId }`. El front traduce `code`
  a mensajes en español.

## CI/CD (`.github/workflows`)

- **CI** (`ci.yml`): format, lint, typecheck, tests unitarios y e2e, y build. Además aplica las migraciones sobre
  Postgres limpio, revisa el drift del schema, comprueba que todas las tablas tengan RLS, corre el seed, construye las
  imágenes Docker y ejecuta `pnpm audit`.
- **PR title** (`pr-title.yml`): exige títulos en formato Conventional Commits.
- **Dependabot**: npm, GitHub Actions y Docker, cada semana.

La rama `master` se protege con [`.github/branch-protection.json`](.github/branch-protection.json): PR obligatorio, 1 aprobación de CODEOWNERS, los 5 checks de CI en verde, historial lineal, conversaciones resueltas, sin force-push ni borrado y reglas aplicadas también a admins. Para aplicarla: `./scripts/protect-master.sh`. En repos privados hace falta GitHub Pro o Team.

## Agentes de AI

- [`AGENTS.md`](AGENTS.md) en la raíz (`CLAUDE.md` lo importa) e instrucciones propias en cada paquete. Desde la raíz,
  los `AGENTS.md` de los paquetes se ignoran.
- Skills por ámbito en `.agents/skills` (con enlaces en `.claude/skills`), fijadas en `skills-lock.json`.
  Para restaurarlas: `npx skills experimental_install`.
- Plantilla de oneshot: [`docs/agents/ONESHOT.md`](docs/agents/ONESHOT.md). Decisiones de arquitectura: [`docs/adr`](docs/adr).

## Licencia

Software propietario. Consulta [`LICENSE.md`](LICENSE.md).

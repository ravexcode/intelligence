# AGENTS.md — Raíz del monorepo `intelligence`

> **Alcance de este archivo: solo la raíz.**
> Desde la raíz, **ignora los demás `AGENTS.md`** (`apps/backend/`, `apps/frontend/`, `packages/database/`).
> Esos archivos aplican únicamente cuando la sesión o la tarea se ejecuta **dentro** de esa carpeta
> (sesión abierta ahí o subtarea delegada a ella). No los combines con este ni los leas "por si acaso":
> si una tarea de raíz necesita tocar una app, delega esa parte a un agente que trabaje en esa carpeta.

## Qué es

**Intelligence by Ravexcode**: SaaS para desarrollar apps con AI (issues, GitHub Workflows, repos y
puerta de merge con revisión humana). Contexto de producto y fechas: [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Stack fijado (no cambiar sin ADR)

| Capa          | Tecnología                                                                                  | Carpeta              |
| ------------- | ------------------------------------------------------------------------------------------- | -------------------- |
| Back          | NestJS 12 + Fastify 5 (ESM), Zod, Prisma 7                                                  | `apps/backend`       |
| Front         | Angular 22 (zoneless, signals, standalone)                                                  | `apps/frontend`      |
| Base de datos | PostgreSQL 17 agnóstico (local Docker; prod Supabase o Neon) + Prisma, RLS por organización | `packages/database`  |
| Cifrado       | Envelope AES-256-GCM por campo, índice ciego HMAC (`@intelligence/crypto`)                  | `packages/crypto`    |
| Infra local   | Docker Compose: `db` + `migrate` + `backend` + `frontend`                                   | `docker-compose.yml` |
| Monorepo      | pnpm 12 workspaces, Node 24                                                                 | raíz                 |

Agentes: **Claude Code** es el único que escribe código. **Codex** revisa PRs y bloquea ante hallazgos críticos.

## Mapa del repo

```
.
├── AGENTS.md / CLAUDE.md     # este archivo (CLAUDE.md lo importa)
├── docs/                     # ROADMAP, ADRs, plantilla de oneshot
├── .github/                  # CI, dependabot, CODEOWNERS, plantilla de PR
├── docker-compose.yml        # stack local completo
├── apps/backend/             # API (Module → Service → Controller) — tiene su AGENTS.md
├── apps/frontend/            # UI Angular, solo habla con la API (UI provisional hasta el Figma) — tiene su AGENTS.md
├── packages/database/        # Prisma schema, migraciones + down.sql, RLS por organización, seed — tiene su AGENTS.md
├── packages/crypto/          # cifrado por campo, índice ciego, UUIDv7 (lo usan database y backend)
├── brand/                    # tokens de marca v3 y logo (el SVG oficial aún falta)
└── scripts/                  # setup-local (secretos locales aleatorios), protect-master
```

## Comandos de raíz

```bash
pnpm install                 # dependencias de todo el workspace
pnpm setup:local             # genera .env locales con secretos aleatorios (los ejemplos van vacíos)
pnpm db:generate             # compila @intelligence/crypto + @intelligence/database; necesario antes de typecheck/dev
pnpm docker:up               # stack completo → http://localhost:4200 (API :3000, DB :54322)
pnpm docker:db               # solo la DB, para desarrollo con hot reload
pnpm db:deploy               # migraciones contra DIRECT_URL
pnpm db:test-rollback        # aplica → revierte todo → verifica → re-aplica (CI)
pnpm dev                     # backend (:3000) + frontend (:4200, proxy /api)
pnpm lint && pnpm typecheck && pnpm test && pnpm build   # = lo que corre CI
pnpm docker:reset            # borra el volumen de la DB local
```

## Reglas de la raíz

1. **Cambios transversales** (contratos API ↔ front, schema ↔ servicios) se hacen en este orden:
   `packages/crypto` → `packages/database` → `apps/backend` → `apps/frontend`. Un PR por cambio lógico.
   Prioridad actual: **backend primero**; el front se rehace después sobre el diseño de Figma.
2. El contrato API vive en el backend (`*.schemas.ts`); el front lo refleja en `src/app/services/**/models.ts`.
   Si cambia uno, cambia el otro en el mismo PR.
3. Nunca commitear `.env`. Los `*.env.example` van **sin valores secretos**. Secretos en GitHub Secrets / plataforma.
   Ningún dato real en local, seeds ni tests: solo datos ficticios.
4. `master` está protegida: todo entra por PR con CI verde y revisión humana. Sin `--force`, sin `--no-verify`.
5. Commits: Conventional Commits (`feat(backend): ...`, `fix(frontend): ...`, `chore(db): ...`).
6. Antes de dar algo por terminado: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
   Si tocaste Docker o migraciones: `pnpm docker:up` y comprobar `/ready`.

## Protocolo oneshot (tareas completas en una pasada)

Para que una tarea salga bien a la primera, el pedido debe traer (o el agente debe completar antes de codear)
la plantilla [`docs/agents/ONESHOT.md`](docs/agents/ONESHOT.md):

1. **Objetivo** en una frase y **criterios de aceptación** verificables.
2. **Alcance**: carpetas que se tocan (`database` / `backend` / `frontend`) y las que NO.
3. **Contrato**: endpoints, payloads, códigos de error, modelos Prisma afectados.
4. **Verificación**: comandos exactos que deben pasar.

Flujo: spec → (si falta info crítica, preguntar una vez) → implementar por capas → verificar → resumir.
Decisiones de arquitectura nuevas → ADR en `docs/adr/` (skill `documentation-and-adrs`).

## Memoria persistente (Engram)

`.mcp.json` registra el servidor MCP de [Engram](https://github.com/Gentleman-Programming/engram)
(`engram mcp --tools=agent --project intelligence`). Requiere el binario `engram` instalado.

- Al empezar: buscar contexto previo del área (`mem_search` / `mem_context`).
- Al terminar algo no obvio (decisión, bug raro, convención nueva): guardarlo (`mem_save`).
- No guardar secretos ni datos personales. La memoria no reemplaza la documentación del repo:
  si algo es una regla, va a un `AGENTS.md` o a un ADR (skill `engram-docs-alignment`).

## Skills de raíz (`.agents/skills`, enlazadas en `.claude/skills`)

| Skill                     | Úsala para                                                    |
| ------------------------- | ------------------------------------------------------------- |
| `engram-memory-protocol`  | Cuándo y cómo leer/guardar memoria persistente                |
| `engram-docs-alignment`   | Mantener memoria y docs sincronizadas                         |
| `spec-driven-development` | Convertir un pedido en spec + plan antes de codear (oneshots) |
| `context-engineering`     | Armar el contexto mínimo correcto para un agente/subagente    |
| `documentation-and-adrs`  | README, ADRs, docs de decisiones                              |
| `agents-md`               | Crear o mantener archivos `AGENTS.md`                         |
| `skill-creator`           | Crear skills propias del proyecto                             |

Restaurar skills tras clonar: `npx skills experimental_install` en la raíz y en cada carpeta con `skills-lock.json`.

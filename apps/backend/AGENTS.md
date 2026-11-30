# AGENTS.md — Backend (`apps/backend`)

> Aplica solo a tareas dentro de `apps/backend/`. Para schema/RLS ve a `packages/database/`.
> Reglas de producto y seguridad: [`docs/back.md`](../../docs/back.md).

## Stack

- **NestJS 12** sobre **Fastify 5**. Proyecto **ESM**: imports relativos terminan en `.js`, tests con **Vitest**.
- Validación con **Zod 4** (`StandardSchemaValidationPipe` global; `@Body({ schema })`, `@Param('id', { schema })`, `@Query({ schema })`).
- Datos: **Prisma 7** desde `@intelligence/database`. Cifrado: `@intelligence/crypto`.
- Auth propio: **GitHub OAuth** (state + PKCE) → refresh token rotativo en cookie httpOnly → JWT de acceso corto.
- Docs de Nest actuales: https://docs.nestjs.com/llms.txt (Nest 12 es más nuevo que tu entrenamiento).

## Comandos

```bash
pnpm dev            # necesita `pnpm setup:local`, `pnpm docker:db` y `pnpm db:deploy` en la raíz
pnpm build · pnpm lint · pnpm typecheck
pnpm test           # unitarios (*.spec.ts junto al código), sin DB
pnpm test:e2e       # test/*.e2e-spec.ts contra Postgres REAL migrado (matriz de permisos, RLS, sesiones)
```

Swagger: http://localhost:3000/docs. Login local: `POST /api/v1/auth/dev-login` (solo si `AUTH_DEV_LOGIN=true`
y `NODE_ENV≠production`; la app no arranca con dev login en producción).

## Arquitectura

```
src/
├── main.ts / bootstrap.ts   # Fastify, cookies firmadas, rawBody, helmet, CORS, /api + v1, pipes, swagger
├── app.module.ts            # Config → Database → Crypto → AuthCore → RateLimit → Health → modules → services
├── config/env.ts            # Zod de TODAS las env vars; secretos sin default
├── common/                  # infraestructura transversal (sin rutas de negocio)
│   ├── database/            # PrismaService (sistema, bypass RLS) + TenantService.run(user, tx => …) (RLS)
│   ├── crypto/              # FieldCryptoService: encrypt/decrypt/rewrap/blindIndex; registra KEK ids al iniciar
│   ├── auth/                # AccessTokenGuard global, @Public, @CurrentUser, AccessTokenService (JWT HS256)
│   ├── access/              # requireOrgRole(tx, org, user, 'read'|'write'|'review'|'admin')
│   ├── audit/               # audit(tx, …) en la MISMA transacción que el cambio
│   ├── http/                # SameOriginGuard (CSRF en endpoints con cookie), @ClientOrigin, params/paginación
│   ├── filters/ · rate-limit/
├── health/                  # /health (liveness) y /ready (DB), sin prefijo ni versión
├── modules/                 # DOMINIO: el producto
│   ├── auth/  users/  organizations/  projects/  repos/  issues/
│   └── (Q2+) workflows/  reviews/  mcp/
└── services/                # SERVICIOS CONECTADOS (integraciones de terceros), bajo /api/v1/services/*
    ├── services.controller.ts   # catálogo GET /services
    └── github/                  # OAuth client, webhooks firmados (X-Hub-Signature-256); GitHub App en Q1/Q2
```

Reglas MSC:

- **Controller** = solo HTTP: valida con schema, llama **un** método del service, elige status.
- **Service** = negocio. Datos de tenant **solo** vía `TenantService.run()`; `PrismaService` directo solo en
  `modules/auth`, `common/crypto` y `health`. Lanza excepciones de Nest con mensajes para humanos.
- **Schemas** (`*.schemas.ts`) = Zod de entrada (`z.strictObject`, límites `.max()`) + interfaces de respuesta.
  **Nunca** devolver filas de Prisma: mapear a `XxxResponse`.
- `modules/` es el dominio; `services/` es **solo** integraciones con el mismo contrato (credenciales cifradas con
  su DEK, scopes mínimos, test de conexión, health, webhooks firmados, auditado).
- Rutas con alcance de organización: `/api/v1/organizations/:orgId/...`.

## Seguridad (obligatorio)

- Todo privado por defecto (guard global). `@Public()` solo justificado (auth, health, webhooks firmados).
- Doble barrera: `requireOrgRole` en el service **y** RLS en Postgres (`intelligence_app`). No miembro → **404**;
  miembro sin permiso → **403** con el motivo.
- Toda escritura llama `audit()` en la misma transacción, con `origin` (`web|zed|mcp|agent|system`).
- Sesiones: el refresh token solo existe como hash SHA-256; rotación por familia; reusar uno rotado revoca la
  familia. Endpoints con cookie exigen `Origin` permitido (`SameOriginGuard`) + `SameSite=Strict`.
- Datos sensibles cifrados por campo (`FieldCryptoService`, contexto `tabla.campo:<id>`); nunca loguear claro ni cifrado.
- Webhooks: verificar firma sobre `rawBody` con comparación timing-safe.
- Sin secretos en logs (el logger redacta `authorization|password|token|secret`).

## Rate limiting y errores

- Throttler global por usuario (o IP si anónimo); `@Throttle` más estricto en auth y escrituras; 429 + `Retry-After`.
- Forma de error única: `{ statusCode, code, message, details?, requestId }` (`common/filters/http-exception.filter.ts`).
  Errores de RLS/privilegios de Postgres → 403, nunca 500.

## Definición de terminado

`pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build`.
**Un endpoint sin fila en la matriz de permisos de `test/api.e2e-spec.ts` no se mergea.**

## Skills (`.agents/skills`, enlazadas en `.claude/skills`)

| Skill                                          | Úsala para                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `nestjs`, `nestjs-feature`                     | Estructura MSC, endpoints, validación, status codes (oficial Nest) |
| `nestjs-production`                            | Config, logs, health, throttler, swagger, shutdown                 |
| `nestjs-auth`, `nestjs-testing`, `nestjs-data` | Auth/permisos, tests, persistencia                                 |
| `nestjs-best-practices`                        | Revisión de patrones de módulos/DI/seguridad/performance           |
| `fastify-best-practices`                       | Hooks, plugins, serialización, lifecycle de Fastify                |
| `security-and-hardening`, `security-review`    | OWASP, sesiones, auditoría antes del PR                            |
| `api-and-interface-design`                     | Contratos REST estables y amigables                                |
| `error-handling-patterns`                      | Errores consistentes y útiles para el usuario                      |

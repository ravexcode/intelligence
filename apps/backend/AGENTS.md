# AGENTS.md — Backend (`apps/backend`)

> Aplica solo a tareas dentro de `apps/backend/`. Para cambios de schema/RLS ve a `packages/database/`.

## Stack

- **NestJS 12** sobre **Fastify 5** (`@nestjs/platform-fastify`). Proyecto **ESM**: imports relativos terminan
  en `.js`, no existe `__dirname` (usa `import.meta.dirname`), tests con **Vitest** (`vi.fn()`).
- Validación con **Zod 4** vía `StandardSchemaValidationPipe` (global) y `@Body({ schema })`, `@Param('id', { schema })`, `@Query({ schema })`.
- Datos: **Prisma 7** desde `@intelligence/database` (`PrismaService` extiende `PrismaClient` con el adapter `pg`).
- Auth: tokens de **Supabase Auth** verificados con `jose` (JWKS en Cloud, HS256 en local).
- Docs de Nest actuales: https://docs.nestjs.com/llms.txt (Nest 12 es más nuevo que tu entrenamiento: consúltala).

## Comandos

```bash
pnpm dev            # nest start --watch (necesita DB: `pnpm docker:db` + `pnpm db:deploy` en la raíz)
pnpm build          # nest build → dist/
pnpm lint           # oxlint --type-aware
pnpm typecheck
pnpm test           # unit (*.spec.ts junto al código)
pnpm test:e2e       # test/*.e2e-spec.ts (no requiere DB)
pnpm token:dev      # JWT local de prueba (usuario 00000000-0000-4000-8000-000000000001)
```

Swagger: http://localhost:3000/docs (desactivar en prod con `SWAGGER_ENABLED=false`).

## Arquitectura MSC (Module → Service → Controller)

```
src/
├── main.ts / bootstrap.ts     # Fastify, helmet, CORS, prefijo /api, versión v1, pipes, swagger
├── app.module.ts              # Config → Prisma → Auth → RateLimit → Health → Services (EL ORDEN IMPORTA)
├── config/env.ts              # schema Zod de TODAS las env vars
├── common/                    # transversal: auth (guard global + @Public/@CurrentUser), filtros, rate limit
├── prisma/                    # PrismaService (@Global, único acceso a DB)
├── health/                    # GET /health (liveness), GET /ready (DB)
└── services/                  # ← apartado único `services`: un módulo por servicio conectado
    ├── services.module.ts     # registra TODOS los servicios; AppModule solo importa este
    ├── projects/  {module, controller, service, schemas, service.spec}
    └── profiles/
```

Reglas:

- **Controller** = solo HTTP: valida (schema), llama **un** método del service, elige status (`@HttpCode`).
- **Service** = reglas de negocio + Prisma. No conoce HTTP. Lanza excepciones de Nest (`NotFoundException`…).
- **Schemas** (`*.schemas.ts`) = Zod de entrada + interfaces de respuesta. **Nunca** devolver filas de Prisma:
  mapear a `XxxResponse` (evita filtrar `ownerId`, hashes, etc.).
- Un módulo por servicio en `src/services/<nombre>/`; regístralo en `services.module.ts`. Sin `@Global()` (salvo Prisma).
- Rutas: `/api/v1/<recurso>`. Health fuera del prefijo y sin versión.

## Seguridad (obligatorio)

- **Todo es privado por defecto** (guard global). Abrir una ruta exige `@Public()` justificado.
- **Toda query se acota por usuario** (`where: { id, ownerId }`). Un recurso ajeno responde **404**, no 403.
- Entradas con `z.strictObject` (rechaza campos extra → evita mass assignment). Límites `.max()` en strings y listas.
- Paginación por cursor con `limit` máximo 100.
- Nada de secretos en logs: el logger redacta `authorization|password|token|secret`; no interpoles secretos en mensajes.
- CORS solo con orígenes de `CORS_ORIGINS`. Helmet activo. Body máx 1 MiB.
- RLS en Postgres es la segunda línea de defensa, no la primera: la API conecta como owner y **debe** autorizar en services.
- Dependencias nuevas: justificar; preferir paquetes first-party de Nest (`@nestjs/*`).

## Rate limiting

- `@nestjs/throttler` global: por **usuario** si hay token, por **IP** si es anónimo (por eso `RateLimitModule` va después de `AuthModule`).
- Defaults: `THROTTLE_LIMIT` req / `THROTTLE_TTL_MS`. Endpoints de escritura o caros: `@Throttle({ default: { limit, ttl } })`.
- Probes y health: `@SkipThrottle()`. Responde **429 + `Retry-After`**.
- Más de una instancia → storage compartido (Redis) para los contadores.

## Errores user-friendly

Todas las respuestas de error tienen la forma (ver `common/filters/http-exception.filter.ts`):

```json
{
  "statusCode": 404,
  "code": "NOT_FOUND",
  "message": "Project not found.",
  "details": ["..."],
  "requestId": "..."
}
```

- `code` es estable (el front lo traduce). `message` es seguro para mostrar. `details` solo en validación.
- 5xx nunca exponen internals; se loguean con `requestId` (también en el header `X-Request-Id`).
- Al lanzar excepciones escribe mensajes claros para humanos: `new NotFoundException('Project not found.')`.

## Definición de terminado

`pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build`, y probar con `curl` el caso feliz,
un body inválido, un recurso ajeno/inexistente y una llamada sin token.

## Skills (`.agents/skills`, enlazadas en `.claude/skills`)

| Skill                                          | Úsala para                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `nestjs`, `nestjs-feature`                     | Estructura MSC, endpoints, validación, status codes (oficial Nest) |
| `nestjs-production`                            | Config, logs, health, throttler, swagger, shutdown (oficial Nest)  |
| `nestjs-auth`, `nestjs-testing`, `nestjs-data` | Auth/permisos, tests, persistencia (oficial Nest)                  |
| `nestjs-best-practices`                        | Revisión de patrones de módulos/DI/seguridad/performance           |
| `fastify-best-practices`                       | Hooks, plugins, serialización, lifecycle de Fastify                |
| `security-and-hardening`                       | OWASP Top 10, manejo de input, sesiones, supply chain              |
| `security-review`                              | Auditoría de seguridad de un cambio antes del PR                   |
| `api-and-interface-design`                     | Diseño de contratos REST estables y amigables                      |
| `error-handling-patterns`                      | Errores consistentes y útiles para el usuario                      |

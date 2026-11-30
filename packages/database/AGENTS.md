# AGENTS.md — Base de datos (`packages/database`)

> Aplica solo a tareas dentro de `packages/database/`. Paquete `@intelligence/database`: schema, migraciones
> (con rollback), RLS por organización, seed ficticio y el cliente Prisma que consume `apps/backend`.
> Reglas de producto y seguridad: [`docs/database.md`](../../docs/database.md).

## Stack

- **PostgreSQL 17 agnóstico**: local `postgres:17-alpine` en Docker (puerto **54322**). Producción: **Supabase o
  Neon (decisión pendiente)**. Nada en el schema depende del proveedor (ni `auth.*`, ni `storage.*`, ni roles de Supabase).
- **Prisma 7** (`prisma-client`, ESM, adapter `@prisma/adapter-pg`). Config en `prisma.config.ts`.
- Cliente generado en `src/generated/prisma` (ignorado por git; `pnpm build`). Cifrado: `@intelligence/crypto`.

## Conexiones

| Variable       | Uso                         | Local (`pnpm setup:local`)                           | Supabase                                 | Neon               |
| -------------- | --------------------------- | ---------------------------------------------------- | ---------------------------------------- | ------------------ |
| `DATABASE_URL` | Runtime de la API           | `postgresql://postgres:<generada>@localhost:54322/…` | Transaction pooler `:6543` + `pgbouncer` | Endpoint `-pooler` |
| `DIRECT_URL`   | CLI (migrate, seed, studio) | igual                                                | Session pooler `:5432` / directa         | Endpoint directo   |

Los `.env.example` van **vacíos**: los secretos locales los genera `pnpm setup:local` en la raíz.

## Comandos

```bash
pnpm build                     # prisma generate + tsc → dist/
pnpm migrate:dev --create-only --name <cambio>   # crea migración (añade SQL a mano si hace falta)
pnpm migrate:deploy            # aplica migraciones
pnpm migrate:down [n]          # ejecuta down.sql de las últimas n migraciones aplicadas
pnpm migrate:test-rollback     # deploy → rollback TOTAL → verifica schema vacío → deploy (lo corre CI)
pnpm seed                      # datos FICTICIOS, emails cifrados (se niega en production)
pnpm lint                      # validate + format --check + "toda migración tiene down.sql"
```

Desde la raíz: `pnpm db:deploy`, `pnpm db:down`, `pnpm db:test-rollback`, `pnpm db:seed`.

## Modelo (Q1)

`encryption_keys` · `users` · `auth_sessions` · `organizations` · `organization_members` · `projects` · `repos` ·
`issues` · `audit_logs`. Q2+: `workflows`, `workflow_runs`, `reviews`, `review_decisions`, `mcp_tokens`, `connected_services`.

- `snake_case` en DB (`@@map`/`@map`), PK **UUIDv7** (`@default(uuid(7))`), `timestamptz(3)`.
- **Todo dato de negocio lleva `organization_id`** (tenant). Índices compuestos que empiezan por `organization_id`.
- Strings con `@db.VarChar(n)` coherentes con los `max()` de Zod del backend. FKs con `onDelete` explícito.
- `audit_logs` sin FKs a propósito (sobrevive a borrados) y **append-only** (trigger bloquea UPDATE/DELETE/TRUNCATE).

## Cifrado por campo

- Envelope **AES-256-GCM**, una DEK por valor, envuelta con la KEK activa (`ENCRYPTION_KEKS`, fuera de la base).
  Columnas `*_encrypted bytea` + `*_key_id` (FK a `encryption_keys`) por registro. Contexto AAD = `tabla.campo:<id>`.
- Búsqueda exacta con **índice ciego** HMAC-SHA256 (`*_blind_index bytea UNIQUE`, `BLIND_INDEX_KEY` separada).
- Rotación: nueva KEK `kek-v2` → activa; las viejas quedan `decrypt_only`; `rewrap` re-envuelve sin tocar datos.
  Nunca se reemplaza una key en sitio.

## RLS por organización (obligatorio)

- Migración `20261201000100_tenant_security`. **Todas** las tablas tienen RLS (CI falla si una no).
- La API se conecta como owner y, por transacción, hace `SET LOCAL ROLE intelligence_app` +
  `set_config('app.user_id', <uuid>, true)` (`withTenant()` en `src/index.ts`). Ese rol no es owner → RLS aplica
  aunque una query olvide filtrar por `organization_id`. Funciona con poolers en modo transacción.
- Helpers en schema `app`: `current_user_id()`, `member_role(org)`, `has_role(org, ...)`, `shares_org(user)`
  (SECURITY DEFINER, `search_path` fijo). `intelligence_app` **no** tiene acceso a `auth_sessions` ni `encryption_keys`.
- Matriz: miembros leen; `owner`/`developer` escriben; `reviewer` cambia estado de issues; solo `owner` borra y
  administra miembros. Debe coincidir con `apps/backend/src/common/access/org-access.ts`.
- Prueba manual:
  ```sql
  begin; set local role intelligence_app;
  select set_config('app.user_id', '<uuid>', true);
  select count(*) from projects;   -- solo proyectos de sus organizaciones
  rollback;
  ```

## Reglas

- **Una migración sin `down.sql` probado no se aplica**: cada carpeta lleva `migration.sql` + `down.sql`
  (`pnpm lint` lo verifica; CI corre `migrate:test-rollback`).
- Nunca editar una migración ya mergeada: crear una nueva. Destructivas en dos pasos (expand → migrate → contract).
- Nada de secretos ni datos reales en migraciones, seeds o tests. Solo datos ficticios.
- Tras cambiar el schema: `pnpm build` aquí, `pnpm typecheck` y `pnpm test:e2e` en `apps/backend`.

## Skills (`.agents/skills`, enlazadas en `.claude/skills`)

| Skill                                                 | Úsala para                                             |
| ----------------------------------------------------- | ------------------------------------------------------ |
| `supabase-postgres-best-practices`                    | Índices, RLS performante, tipos, seguridad de Postgres |
| `supabase`                                            | Solo si se elige Supabase para producción              |
| `prisma-orm-setup`, `prisma-cli`, `prisma-client-api` | Prisma 7: config/conexión, migraciones, queries        |
| `database-schema-designer`                            | Diseño/normalización de tablas e índices               |
| `oauth`                                               | Flujos OAuth 2.0/2.1 + PKCE                            |

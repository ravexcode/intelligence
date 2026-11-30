# AGENTS.md — Base de datos (`packages/database`)

> Aplica solo a tareas dentro de `packages/database/`. Paquete `@intelligence/database`: schema, migraciones,
> RLS, storage y el cliente Prisma que consume `apps/backend`.

## Stack

- **PostgreSQL de Supabase**: local con `supabase/postgres:17` en Docker (puerto **54322**), Cloud en producción.
- **Prisma 7** (`prisma-client` generator, ESM, driver adapter `@prisma/adapter-pg`). Config en `prisma.config.ts`.
- Cliente generado en `src/generated/prisma` (ignorado por git; se crea con `pnpm generate` / `pnpm build`).

## Conexiones

| Variable       | Uso                         | Local                                                     | Supabase Cloud                                                      |
| -------------- | --------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------- |
| `DATABASE_URL` | Runtime de la API           | `postgresql://postgres:postgres@localhost:54322/postgres` | Transaction pooler **:6543** + `?pgbouncer=true&connection_limit=1` |
| `DIRECT_URL`   | CLI (migrate, studio, seed) | igual que arriba                                          | Session pooler **:5432** o conexión directa                         |

Copia `.env.example` → `.env`. Nunca uses el pooler de transacciones (6543) para migraciones.

## Comandos

```bash
pnpm generate          # genera el cliente
pnpm build             # generate + tsc → dist/
pnpm migrate:dev --name <cambio>   # crea y aplica migración (local)
pnpm migrate:deploy    # aplica migraciones + prisma/sql/storage.sql (CI/Docker/Cloud)
pnpm storage           # re-aplica buckets y políticas de storage (idempotente)
pnpm seed              # datos locales (se niega en production)
pnpm studio
pnpm lint              # prisma validate + format --check
```

Desde la raíz: `pnpm db:migrate`, `pnpm db:deploy`, `pnpm db:seed`, `pnpm db:storage`.

## Estructura de datos (convenciones)

- Tablas y columnas en `snake_case` (`@@map` / `@map`), modelos Prisma en `PascalCase`, campos en `camelCase`.
- PK `uuid` (`@default(uuid(7))`, ordenable por tiempo). Timestamps `timestamptz(3)` `created_at`/`updated_at`.
- `profiles.id` = `auth.users.id` (el `sub` del JWT). Toda tabla de usuario lleva `owner_id uuid` (o FK a una que lo tenga).
- Índice compuesto para cada patrón de lectura (`@@index([ownerId, createdAt(sort: Desc)])`). FKs con `onDelete` explícito.
- Strings con límite (`@db.VarChar(n)`) coherente con los `max()` de Zod en el backend.
- Datos sensibles: el roadmap exige cifrado por campo; no guardes secretos/tokens de terceros en claro.

## RLS (obligatorio)

- **Toda tabla en `public` debe tener RLS habilitado en la misma migración que la crea.** Sin política = sin acceso.
- Políticas por operación (`select/insert/update/delete`), `TO authenticated`, usando `(SELECT auth.uid())`
  (el `SELECT` evita reevaluar por fila). `REVOKE ALL ... FROM anon` salvo que sea público a propósito.
- La API conecta como owner (bypass de RLS) y autoriza en services; RLS protege el acceso directo vía
  Supabase (PostgREST/Realtime/Storage). Ambas capas deben coincidir.
- Prisma no genera RLS: crea la migración con `pnpm migrate:dev --create-only --name <x>`, añade el SQL
  y luego aplícala. Ejemplo completo: `prisma/migrations/20261130000100_rls_storage/migration.sql`.
- Los shims de compatibilidad (roles, `auth.uid()`) solo se crean si faltan (shadow DB / CI); no los modifiques.
- Verificación manual:
  ```sql
  begin; set local role authenticated;
  select set_config('request.jwt.claim.sub', '<uuid>', true);
  select * from public.projects;  -- solo filas de <uuid>
  rollback;
  ```

## Storage (buckets)

- Definidos en `prisma/sql/storage.sql` (idempotente). El schema `storage` lo crea Supabase Storage, así que en la
  DB Docker "pelada" el script no hace nada (NOTICE); en Cloud o con `supabase start` crea buckets y políticas.
- Buckets **privados** por defecto, con `file_size_limit` y `allowed_mime_types`. Ruta de objetos `<auth.uid()>/<archivo>`.
- Políticas sobre `storage.objects` filtrando `bucket_id` y `(storage.foldername(name))[1] = auth.uid()::text`.
- Archivos públicos solo con bucket público dedicado y decisión explícita.

## OAuth (Supabase Auth)

- Proveedores (GitHub, Google…) se configuran en Supabase Dashboard → Authentication → Providers
  (local: `supabase/config.toml` si se usa la CLI). Redirect URLs: `http://localhost:4200/**` y el dominio de prod.
- El front inicia el flujo con `supabase.auth.signInWithOAuth`; la API solo verifica el JWT resultante.
- Tokens de proveedor (p. ej. GitHub para leer repos) nunca en texto plano en tablas públicas.

## Reglas

- Nunca editar una migración ya aplicada/mergeada: crear una nueva.
- Migraciones destructivas (drop/rename) en dos pasos (expand → migrate → contract) y anotadas en el PR.
- Tras cambiar el schema: `pnpm build` aquí y `pnpm typecheck` en `apps/backend`.

## Skills (`.agents/skills`, enlazadas en `.claude/skills`)

| Skill                                                 | Úsala para                                                     |
| ----------------------------------------------------- | -------------------------------------------------------------- |
| `supabase`                                            | Auth (OAuth), Storage (buckets), RLS, CLI, Cloud vs local      |
| `supabase-postgres-best-practices`                    | Índices, RLS performante, tipos, seguridad de Postgres         |
| `prisma-orm-setup`, `prisma-cli`, `prisma-client-api` | Prisma 7: config/conexión, migraciones, queries                |
| `database-schema-designer`                            | Diseño/normalización de tablas e índices                       |
| `oauth`                                               | Flujos OAuth 2.0/2.1 + OIDC, PKCE, validación de JWT (Fastify) |

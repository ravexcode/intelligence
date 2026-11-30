# ADR 0001 — Monorepo y stack base

- Estado: aceptado
- Fecha: 2026-11-30

## Contexto

El roadmap (`docs/ROADMAP.md`) fija Nest + Fastify, Angular y PostgreSQL de Supabase, con Docker Compose para
desarrollo local y un apartado único `services` en la API. El equipo es pequeño y los agentes (Claude Code)
escriben el código, por lo que el repo debe ser predecible y autodocumentado.

## Decisión

- Monorepo **pnpm workspaces**: `apps/backend`, `apps/frontend`, `packages/database`.
- **NestJS 12 + Fastify 5** (ESM, Zod con `StandardSchemaValidationPipe`, throttler, terminus, swagger).
- **Angular 22** zoneless con signals y `httpResource`; nginx en producción con `/config.json` de runtime.
- **Prisma 7** con driver adapter `pg`; migraciones SQL versionadas con RLS dentro de cada migración.
- Auth con **Supabase Auth**; la API verifica JWT (JWKS en Cloud, HS256 en local).
- Local: `supabase/postgres` en Docker. Storage/Auth completos de Supabase disponibles con `supabase start` si se necesitan.

## Consecuencias

- Un solo `pnpm install`, un solo lockfile y un solo CI.
- Las políticas RLS no viven en `schema.prisma`: se revisan en las migraciones y CI verifica que toda tabla tenga RLS.
- Cambiar de framework o de ORM requiere un ADR nuevo.

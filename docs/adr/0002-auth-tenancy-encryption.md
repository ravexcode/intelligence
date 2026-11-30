# ADR 0002 — Auth propio, aislamiento por organización y cifrado por campo

- **Estado:** aceptado
- **Fecha:** 2026-11-30
- **Sustituye en parte a:** ADR 0001 (Supabase Auth, RLS por `auth.uid()`, Supabase como base fija)

## Contexto

La revisión de `docs/back.md`, `docs/front.md` y `docs/database.md` contra el bootstrap encontró conflictos:

1. El front guardaba el token de Supabase en storage del navegador; las reglas prohíben tokens en el front.
2. La API conectaba como owner: el RLS por `auth.uid()` no protegía el camino real (API → DB).
3. El modelo era por usuario (`owner_id`); el producto es multi-equipo (organizaciones con roles).
4. Producción sigue entre **Supabase y Neon**: el schema no puede depender de `auth.*`/`storage.*`.
5. Se exige cifrado por campo con KEK fuera de la base, audit append-only y migraciones con rollback probado.

## Decisión

- **Auth propio con GitHub OAuth** (state + PKCE, scopes mínimos `read:user user:email`). El token de GitHub se usa
  una vez y se descarta. Sesión = refresh token opaco en cookie `httpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`,
  guardado solo como SHA-256, rotado en cada uso con familias y revocación por reuso. Acceso = JWT HS256 de 10 min
  en memoria del cliente. CSRF: `Origin` en lista blanca para endpoints con cookie.
- **Tenancy por organización** con roles `owner/developer/reviewer/viewer`. Cada request de negocio corre en una
  transacción con `SET LOCAL ROLE intelligence_app` + `set_config('app.user_id')`. El rol no es owner de las tablas,
  así que RLS aplica siempre. El service además verifica el rol (404 si no es miembro, 403 si no le alcanza).
- **Postgres agnóstico**: `postgres:17-alpine` en local, sin objetos de Supabase. Compatible con poolers en modo
  transacción (todo es `LOCAL`).
- **Cifrado por campo**: envelope AES-256-GCM, una DEK por valor, KEKs versionadas en env (`kek-v1`, `kek-v2`…),
  `key_id` por registro, `rewrap` para rotar. Índice ciego HMAC con key separada (`@intelligence/crypto`).
- **Audit append-only** con trigger, escrito en la misma transacción que el cambio.
- **Migraciones con `down.sql`** obligatorio; CI aplica, revierte todo, verifica schema vacío y re-aplica.
- **`services/` = solo integraciones** (GitHub hoy; correo, storage, observabilidad, Slack, Stripe después);
  el dominio vive en `modules/`.

## Consecuencias

- El front deberá implementar el flujo nuevo (token en memoria + `/auth/refresh` al iniciar). El front actual en
  `master` aún usa Supabase y queda **pendiente de rehacer** sobre el diseño de Figma.
- Storage de archivos deja de ser buckets de Supabase: será un `service` (S3 compatible o el del proveedor elegido).
- Las KEKs se gestionan fuera del repo (GitHub Secrets / plataforma; KMS cuando exista). Perder una KEK = perder
  los datos que protege: hay que respaldarlas.
- `@intelligence/crypto` y `packages/database` son la única fuente de estas reglas; el back no reimplementa crypto.

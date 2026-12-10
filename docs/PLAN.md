# Plan de construcción del frontend

Fuente de requisitos: `PREPARATIONS.md`. Contrato de API: `../backend/src/*/schemas.ts` y `router.ts` (prefijo `/v1`). El frontend consume ese contrato, no lo redefine.

## Stack fijado

- Preact 11, `@preact/signals`, `preact-router`, TypeScript 7 estricto.
- Vite 8 con `@preact/preset-vite`. Bun como gestor de paquetes (`bun.lock`).
- Vitest + happy-dom + `@testing-library/preact` para unitarias e integración.
- Alias `@/` apunta a `src/`.

- Playwright + axe para E2E, accesibilidad y filtración en navegador real (Chrome instalado).

Comandos: `bun run dev`, `bun run dev:mock` (datos ficticios), `bun run typecheck`, `bun run test`, `bun run build`, `bun run check:dist` (presupuesto y filtración del build), `bun run test:e2e`.

## Hallazgos del contrato de API que afectan al frontend

| Tema | Lo que hace la API hoy | Decisión en el frontend |
|---|---|---|
| Sesión | `GET /v1/auth/github/callback` y `POST /v1/auth/refresh` devuelven tokens en JSON; el refresh token viaja en el body. No hay cookie `httpOnly`. | Tokens solo en memoria (signal), nunca en `localStorage`/`sessionStorage`. Recargar la página obliga a volver a entrar. **Pendiente:** pedir al backend sesión por cookie `httpOnly` para cumplir PREPARATIONS. El transporte de sesión queda aislado en `core/session-store.ts` para cambiarlo sin tocar vistas. |
| Errores | `{ error: { code, message, details?, requestId? } }` con códigos fijos (`validation_failed`, `unauthenticated`, `forbidden`, `not_found`, `conflict`, `idempotency_conflict`, `rate_limited`, `review_required`, `service_unavailable`, `internal_error`). | `core/api.ts` normaliza a `ApiError` y la interfaz muestra textos propios por código. |
| Paginación | Keyset: `?limit=&cursor=` y respuesta `{ items, nextCursor }`. No devuelve total. | Las listas muestran "cargar más" y el conteo cargado. El total queda pendiente del backend. |
| Origen | Cabecera `X-Intelligence-Surface`. | El cliente web envía `web` en toda petición. |
| Creaciones | Cabecera `Idempotency-Key`. | Toda mutación `POST` envía una clave generada por intento. No se reintenta en silencio. |
| Roles | `owner`, `developer`, `reviewer`, `viewer` con permisos en `auth/permissions.ts`. | Se replica la tabla de permisos solo para mostrar u ocultar acciones. La API sigue siendo la autoridad y un `403` siempre se maneja. |

## Secciones y orden

Cada sección es un dominio en `src/<dominio>/` con `api.ts` (hooks de datos), vistas, componentes y pruebas en `test/`.

### Ola 0 — Scaffold (hecho)

Vite, TypeScript, Vitest, `config.ts` con error visible si falta `VITE_API_URL`, estructura de carpetas.

### Ola 1 — Cimientos (hecho)

1. **Design system V3.2 + logo + layout** (`src/design-system`, `src/assets/logo`, `src/layout`, `public/favicon.svg`): tokens CSS, Inter y Mono, liquid glass, Button, Panel, Card, Divider, Input, Textarea, Select, Checkbox, Switch, Search, Table, Badge, Chip de origen, Modal, Menu, Toast, ConfirmDialog, Skeleton, EmptyState, ErrorBlock, Logo en tres modos, AppShell con header y navegación.
2. **Core** (`src/core`, `src/shared`, `src/mocks`): tipos del contrato, wrapper `fetch` con errores uniformes, cancelación, reintentos de lectura, refresh único ante `401`, contexto de sesión, guarda de ruta, permisos por rol, organización activa con limpieza de caché, modo mock con datos ficticios, hooks genéricos `useQuery`/`useMutation`/`usePaginated`.

### Ola 2 — Fase 1 MVP (hecho)

3. **Auth + onboarding**: `/login`, `/auth/callback`, logout, `/onboarding`.
4. **Projects**: `/projects`, `/projects/:id` multi-repo, conectar repo.
5. **Issues**: `/projects/:id/issues` con filtros en URL, crear sin recargar, `/projects/:id/issues/:issueId`.

Puerta de salida: crear un issue, verlo en la lista y abrirlo sin recargar.

### Ola 3 — Fase 2 (hecho)

6. **Workflows**: lista por repo, runs, detalle de run con enlace a GitHub.
7. **Reviews**: cola y puerta de merge con checks y comentarios antes de decidir.
8. **Activity + Services + Settings**: audit trail, servicios sin credenciales, organización, miembros y roles.

### Ola 4 — Fases 3 y 4 (hecho, salvo los pendientes de abajo)

Chip de origen en todo, audit por issue, endurecimiento de sesión expirada, virtualización, pruebas E2E, accesibilidad y filtración, presupuesto de bundle, CI.

## Pendientes que no dependen de este repo

| Falta | Efecto en la interfaz hoy | Quién |
|---|---|---|
| Sesión por cookie `httpOnly` | Recargar la página termina la sesión | Backend |
| `GET` de un run y de una revisión | Se leen con un cursor keyset justo por encima de su id, dentro de su workflow o issue (`?workflow=`, `?issue=`). Sin ese parámetro se buscan en los 25 más recientes | Backend |
| Diff, y enlace entre run e issue o commit | La puerta de merge muestra el último run de cada workflow del repo y enlaza a GitHub | Backend |
| Pasos de un run | La vista de run enlaza a GitHub | Backend |
| Auditoría por proyecto o issue, y para roles distintos de Owner | Se filtra en el cliente sobre lo cargado. Solo Owner la ve | Backend |
| Totales en listas | Se muestra lo cargado | Backend |
| Quitar miembros, cambiar roles y listar accesos a un proyecto | Ajustes solo añade | Backend |
| Logo oficial en SVG | Placeholder marcado con `TODO(brand)` | Marca |

En este repo quedan sin hacer: lint, pruebas de regresión visual, métricas de uso para el admin y envío de errores del cliente.

## Reglas para cada sección

- Solo Preact. Ningún otro framework ni librería de UI.
- Ninguna vista llama a `fetch`: usa los hooks de su `api.ts`, que usan `core/api.ts`.
- Ningún dominio importa vistas de otro dominio.
- Toda vista implementa los seis estados: cargando, vacío, error, sin permisos, sesión expirada, éxito.
- Ningún color, fuente o radio fuera de los tokens V3.2.
- Ningún `console.log` de datos de la API. Ningún token en storage.
- Datos de mocks y tests siempre ficticios.

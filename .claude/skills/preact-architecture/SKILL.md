---
name: preact-architecture
description: Arquitectura del frontend de Intelligence en Preact (P0). Úsala antes de crear o cambiar rutas, capa de datos, hooks, signals, contexto, sesión, guardas o estructura de carpetas en src/. Cubre core/api.ts, preact-router, lazy por ruta, signals vs hooks y reglas entre dominios.
---

# Arquitectura Preact de Intelligence

Fuente: `PREPARATIONS.md` y `docs/PLAN.md`. Contrato de API: `../backend/src/<dominio>/schemas.ts` y `router.ts`, prefijo `/v1`. El frontend consume el contrato, nunca lo redefine ni lo inventa. Si un campo no existe en el schema del backend, no lo uses.

## Stack fijo

- Preact 11, `@preact/signals`, `preact-router`, TypeScript 7 estricto, Vite 8, Vitest + happy-dom.
- Solo Preact. Prohibido instalar React, `preact/compat` para librerías React, stores externos (Redux, Zustand), librerías de UI o CSS-in-JS.
- Alias `@/` = `src/`. Importa con `@/core/api`, nunca rutas relativas largas.
- No edites `package.json` desde un subagente. Si necesitas una dependencia, repórtalo.

## Capas

```
vista (src/<dominio>/*View.tsx)
  └─ hooks de dominio (src/<dominio>/api.ts)   useIssues, useCreateIssue...
       └─ hooks genéricos (src/core/query.ts)  useQuery, useMutation, usePaginated
            └─ wrapper fetch (src/core/api.ts) sesión, errores, cancelación, reintentos
```

- Ninguna vista llama a `fetch` ni a `apiRequest`. Solo hooks de su dominio.
- Ningún dominio importa vistas o componentes de otro dominio. Comunicación por rutas (URL) y por su capa de datos. Lo compartido va en `src/shared` (sin conocimiento de dominio) o `src/design-system`.
- Tipos del contrato en `src/core/types.ts`, copiados fielmente de los schemas zod del backend.

## core/api.ts (contrato del cliente)

- Base: `readConfig().apiBase`. Nunca URL escrita a mano en un componente.
- Cabeceras: `Authorization: Bearer <access>` desde memoria, `X-Intelligence-Surface: web`, `Idempotency-Key` en todo POST de creación (una clave por intento del usuario).
- Errores: la API responde `{ error: { code, message, details?, requestId? } }`. Normaliza a `ApiError { status, code, details, requestId }`. La interfaz muestra textos propios por `code`, jamás `message` del servidor ni el cuerpo crudo.
- `401`: un solo intento de `POST /v1/auth/refresh`; si falla, sesión a `expired`, guarda `returnTo` y navega a `/login`.
- Reintentos: solo GET y solo ante fallo de red/`503`/`429`, máximo 3, espera creciente. Nunca reintentar mutaciones en silencio.
- Cancelación: cada petición acepta `AbortSignal`; los hooks abortan al desmontar o cambiar de ruta.
- Paginación keyset: `?limit=&cursor=` y respuesta `{ items, nextCursor }`. No hay total: muestra "cargados N" y "cargar más".

## Estado

- Local de componente: `useState`, `useMemo`, `useEffect`.
- Compartido entre vistas: signals de `@preact/signals` en módulos `store.ts` del dominio o de `core`, o contexto de Preact.
- Sesión: tokens solo en memoria (signal privada en `core/session-store.ts`). Prohibido `localStorage`, `sessionStorage`, `IndexedDB` o cookies escritas desde JS para tokens.
- Cambio de organización: limpia toda caché de queries, filtros y signals de dominio. Ningún dato de una org queda visible en otra.

## Rutas

- `preact-router` con rutas en `src/routes.tsx`. Cada vista de dominio se carga con `lazy(() => import("@/issues/IssuesView").then(m => ({ default: m.IssuesView })))` y `Suspense` de `preact/compat` (es parte de Preact; no se usa para librerías React). El fallback de `Suspense` es un `Skeleton`.
- Toda vista protegida va dentro de `RequireSession`: primero se confirma sesión, después se renderiza contenido.
- Filtros y búsqueda viven en la query string para poder compartir la URL.

## Pruebas

- `test/unit` para hooks, api y componentes; `test/integration` para vistas contra respuestas ficticias (mock de `fetch`).
- Cada vista prueba sus seis estados: cargando, vacío, error, sin permisos (403), sesión expirada (401), éxito.
- Datos siempre ficticios. Nunca datos reales.

## Verificación antes de terminar

`bun run typecheck && bun run test && bunx vite build` en verde.

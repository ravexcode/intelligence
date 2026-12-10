---
name: preact-website-development
description: Construcción de vistas y componentes Preact de Intelligence (P0). Úsala al crear una vista de dominio (issues, projects, workflows, reviews, services, activity, settings, auth, onboarding) o un componente, para cumplir estructura, seis estados, permisos y pruebas.
---

# Construir vistas y componentes en Preact

Carga antes `preact-architecture` e `intelligence-design-system`. Para formularios, `public-form-engineering`. Para teclado y lectores, `preact-accessibility`.

## Estructura de un dominio

```
src/<dominio>/
  api.ts             hooks de datos del dominio (únicos que tocan core)
  <Nombre>View.tsx   una vista por ruta, export nombrado
  components/        componentes del dominio
  <dominio>.css      estilos del dominio con tokens V3.2
test/unit/<dominio>/        hooks y componentes
test/integration/<dominio>/ vistas contra fetch mockeado
```

## Componentes

- Funciones de Preact con props tipadas. Sin clases.
- Primitivas solo de `@/design-system`. No crees un botón o modal propio en un dominio.
- Texto de la interfaz en español, directo, sin promesas (ver `marketing-copy-integrity`).
- Contenido de usuario o GitHub siempre como texto (JSX escapa). Prohibido `dangerouslySetInnerHTML` salvo saneamiento revisado.
- Enlaces externos: solo a GitHub en pestaña nueva, con `rel="noopener noreferrer"`.
- Fechas en zona del usuario con `Intl.DateTimeFormat`. Duraciones, hashes e IDs en `--font-mono`.

## Seis estados obligatorios por vista

| Estado | Implementación |
|---|---|
| Cargando | `Skeleton` con la forma final, sin saltos de layout |
| Vacío | `EmptyState` con logo, una frase y la acción para salir |
| Error de API | `ErrorBlock` con texto propio por `code`, `requestId` en mono si existe, botón Reintentar |
| Sin permisos (403) | Explica qué rol se necesita. No muestra datos no entregados |
| Sesión expirada (401) | Aviso; conserva el trabajo en curso en memoria; vuelve sin perderlo |
| Éxito | Toast breve y el dato nuevo visible en su lista sin recargar |

## Permisos

- Usa `useCan(permission)` de `@/core`. Oculta o deshabilita acciones no permitidas y explica la razón cuando aporte.
- Ocultar no es seguridad: maneja siempre un `403` aunque la acción se haya mostrado.

## Origen

Issues y revisiones muestran `OriginChip` (web, zed, mcp, agent) según el campo de origen que entrega la API. Lo creado fuera de la web se ve igual.

## Listas

Paginación keyset con "cargar más". Virtualiza desde ~200 filas. Filtros en la query string.

## Hecho cuando

- Seis estados con prueba de integración cada uno.
- `bun run typecheck && bun run test && bunx vite build` en verde.
- Sin `console.log`, sin `fetch` en vistas, sin imports cruzados entre dominios.

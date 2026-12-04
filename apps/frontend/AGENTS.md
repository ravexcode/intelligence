# AGENTS.md — Frontend (`apps/frontend`)

> Aplica solo a tareas dentro de `apps/frontend/`. El contrato de la API lo define `apps/backend`.
> Reglas de producto: [`docs/front.md`](../../docs/front.md).

> **UI provisional.** Las vistas actuales son funcionales pero no son el diseño final: la UI se rehará sobre el
> diseño de Figma. No inventes diseño nuevo sin ese Figma; sí se pueden arreglar bugs y mantener el cliente de API.

## Regla principal: el front solo habla con la API

- **Toda** lectura/escritura pasa por la API Nest (`/api/v1/...`). Nunca SDKs de base de datos, Supabase, Neon,
  ni ningún servicio de terceros directo desde el navegador. Integraciones = `apps/backend/src/services`.
- Ningún secreto, token o dato cifrado en el front: ni en código, ni en `localStorage`/`sessionStorage`, ni en logs.
  `/config.json` solo lleva settings públicos (`apiBaseUrl`).

## Stack

- **Angular 22**: standalone, **zoneless**, **signals**, control flow, `httpResource`, `withViewTransitions()`.
- Tests: Vitest vía `ng test`. Build: `@angular/build` (esbuild). Fuentes: `@fontsource/poppins`, `@fontsource/fira-sans`.

## Comandos

```bash
pnpm dev          # sincroniza brand/ y ng serve con proxy: /api, /health → http://localhost:3000
pnpm build        # dist/frontend/browser
pnpm test · pnpm typecheck · pnpm lint
```

`brand/` (raíz) es la fuente de tokens y logo; `pnpm brand` lo copia a `src/brand/` (ignorado por git).

## Auth (sin tokens persistidos)

- Access token **solo en memoria** (`core/auth/auth.service.ts`). Al iniciar, `POST /api/v1/auth/refresh` lo
  obtiene usando la cookie httpOnly de refresh (JS nunca la lee). Se renueva antes de expirar.
- Login: `GET /api/v1/auth/github` (redirect) → `/auth/callback` → refresh. Local: `POST /api/v1/auth/dev-login`.
- `errorInterceptor`: ante 401 hace **un** refresh y reintenta; si falla, `/login?next=...`.
- Redirecciones post-login solo a rutas internas (`safeNext`).

## Estructura

```
src/app/
├── core/       # config (/config.json), auth, http (interceptores), api-error, theme, motion
├── services/   # un consumidor por módulo del backend: users, organizations, projects, repos, issues, integrations
├── ui/         # piezas base: logo, badge, estados (loading/empty/error), modal (<dialog> nativo)
└── features/   # páginas lazy: login, auth-callback, home, organization, project, issue, coming-soon (landing pública, excepción aprobada), not-found
```

- Los modelos de `services/**` reflejan `apps/backend/src/modules/**/**.schemas.ts`: si cambia uno, cambia el otro.
- Lecturas con `httpResource()`; escrituras con `HttpClient`. Componentes no llaman `HttpClient` directo.
- Errores llegan como `ApiError` con mensaje en español (`core/api/api-error.ts`).

## UI / UX

- Cada vista con datos: **cargando**, **vacío**, **error** (con "Reintentar") y éxito.
- Accesibilidad: HTML semántico, `label` en cada control, foco visible, `role="alert"` en errores, idioma `es`.
- `<select>`: marca la opción con `[selected]` en cada `<option>` (no `[value]` en el select: se asigna antes de
  que el `@for` pinte las opciones).
- CSP la define nginx (`docker/default.conf.template`, `script-src 'self'`): sin scripts inline ni CDNs.
  Por eso `inlineCritical` está desactivado en `angular.json`.

## Definición de terminado

`pnpm lint && pnpm typecheck && pnpm test && pnpm build`, y probar el flujo contra la API real (`pnpm docker:up`).

## Skills (`.agents/skills`, enlazadas en `.claude/skills`)

| Skill                                                                   | Úsala para                                                  |
| ----------------------------------------------------------------------- | ----------------------------------------------------------- |
| `modern-web-guidance`                                                   | **Primero** en cualquier tarea de HTML/CSS/JS de cliente    |
| `angular-developer`                                                     | Guía oficial de Angular: signals, `httpResource`, routing   |
| `frontend-design`, `ui-ux-pro-max`, `emil-design-eng`                   | Cuando exista el Figma: implementación fiel y detalle de UI |
| `improve-animations`, `animation-vocabulary`, `motion-design`, `gsap-*` | Motion                                                      |

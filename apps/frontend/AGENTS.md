# AGENTS.md — Frontend (`apps/frontend`)

> Aplica solo a tareas dentro de `apps/frontend/`. El contrato de la API lo define `apps/backend`.

## Stack

- **Angular 22**: standalone, **zoneless**, **signals**, control flow (`@if/@for/@switch`), `httpResource`,
  animaciones nativas `animate.enter` / `animate.leave` (sin `@angular/animations`), `withViewTransitions()`.
- Tests: Vitest vía `ng test`. Build: `@angular/build` (esbuild).
- Motion: CSS + **GSAP** (lazy, `core/motion/reveal.ts`). Auth: `@supabase/supabase-js` (lazy) para OAuth.

## Comandos

```bash
pnpm dev          # ng serve con proxy: /api, /health, /ready → http://localhost:3000
pnpm build        # dist/frontend/browser
pnpm test         # ng test --watch=false
pnpm typecheck
pnpm lint         # prettier --check
```

## Estructura

```
src/app/
├── app.ts / app.html / app.css / app.config.ts / app.routes.ts
├── core/                       # infraestructura, sin UI de negocio
│   ├── config/app-config.ts    # /config.json en runtime (Docker lo genera desde env)
│   ├── auth/                   # AuthService (signals), authGuard
│   ├── http/                   # authInterceptor (Bearer solo a /api), errorInterceptor (→ ApiError)
│   ├── api/api-error.ts        # códigos del backend → mensajes en español
│   └── motion/reveal.ts        # entrada escalonada con GSAP, respeta reduced-motion
├── services/                   # ← espejo del apartado `services` del backend (MSC)
│   ├── projects/ {projects.service.ts, projects.models.ts}
│   ├── profiles/  health/
└── features/                   # páginas (lazy) que consumen services
    ├── home/  login/  projects/
```

## Consumir servicios MSC del backend

- **Un service Angular por módulo del backend** en `src/app/services/<nombre>/`, con sus `*.models.ts`
  copiando los tipos de `apps/backend/src/services/<nombre>/<nombre>.schemas.ts` (mantener sincronizados).
- Lecturas: `httpResource()` (reactivo, `isLoading/hasValue/error/reload`). Escrituras: `HttpClient` → Observable.
- URLs siempre vía `AppConfigStore.api('/api/v1/...')`. Nunca hardcodear hosts.
- Componentes **no** llaman `HttpClient` directo: pasan por `services/`.
- Errores llegan ya normalizados como `ApiError` (`message` amigable en español, `details`, `requestId`,
  `retryAfterSeconds`). Muéstralos tal cual; para un código nuevo, agrégalo en `core/api/api-error.ts`.
- Un 401 cierra sesión y redirige a `/login?next=...` automáticamente.

## UI / UX

- Estados obligatorios en cada vista con datos: **cargando** (skeleton), **vacío** (mensaje + siguiente paso),
  **error** (mensaje + "Reintentar"), **éxito**.
- Accesibilidad: HTML semántico, `label` en cada input, foco visible, objetivos táctiles ≥ 44px,
  `role="alert"` en errores, `aria-busy` en cargas, contraste AA, skip link. Idioma `es`.
- Tokens de diseño en `src/styles.css` (`--bg`, `--fg`, `--accent`…), claro/oscuro con `light-dark()`.
  Estilos de componente pequeños (presupuesto 4 kB por componente).
- Copys en español, cortos y accionables ("Crear", "Reintentar", "Eliminar"). Confirmar acciones destructivas.

## Motion

- Duraciones 150–300 ms UI, 400–700 ms entradas de hero. Easing de salida `--ease-out`.
- Solo animar `transform` y `opacity`. Listas: `animate.enter="enter"` / `animate.leave="leave"`.
- **Siempre** respetar `prefers-reduced-motion` (ya hay un reset global; GSAP comprueba la media query).
- GSAP se importa dinámicamente (`await import('gsap')`) para no inflar el bundle inicial.

## Seguridad

- Nunca `innerHTML` con datos del usuario ni `bypassSecurityTrust*`.
- El token solo viaja a URLs de la API (interceptor). `devAuth` debe ser `false` en producción.
- Redirecciones post-login solo a rutas internas (`/` y no `//`).
- CSP la define nginx (`docker/default.conf.template`): no agregar scripts inline ni CDNs sin actualizarla.

## Definición de terminado

`pnpm lint && pnpm typecheck && pnpm test && pnpm build` sin errores ni warnings de presupuesto, y revisar
la vista en claro/oscuro, móvil (≤ 375 px) y con reduced-motion.

## Skills (`.agents/skills`, enlazadas en `.claude/skills`)

| Skill                                                                  | Úsala para                                                                              |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `modern-web-guidance`                                                  | **Primero** en cualquier tarea de HTML/CSS/JS de cliente (APIs web actuales)            |
| `angular-developer`                                                    | Guía **oficial** de Angular: signals, `httpResource`, componentes, routing, a11y, tests |
| `frontend-design`, `ui-ux-pro-max`                                     | Dirección visual, layout, sistema de diseño, UX                                         |
| `emil-design-eng`                                                      | Detalle de interfaces, micro-interacciones                                              |
| `improve-animations`, `animation-vocabulary`, `motion-design`          | Animaciones web y motion graphics                                                       |
| `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-performance` | GSAP                                                                                    |

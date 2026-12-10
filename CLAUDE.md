# Intelligence frontend

Requisitos: `PREPARATIONS.md`. Plan por secciones: `docs/PLAN.md`. Contrato de API: `../backend/src/<dominio>/schemas.ts` y `router.ts` (prefijo `/v1`).

- Solo Preact 11 + `@preact/signals` + `preact-router`, TypeScript estricto, Vite. Ningún otro framework.
- Bun es el gestor de paquetes. Comandos: `bun run dev`, `bun run dev:mock`, `bun run typecheck`, `bun run test`, `bun run build`, `bun run check:dist`, `bun run test:e2e`.
- Skills del proyecto en `.claude/skills/`. Carga la que aplique antes de trabajar: `preact-architecture`, `intelligence-design-system`, `preact-website-development`, `public-form-engineering`, `preact-accessibility`, `website-performance`, `marketing-copy-integrity`, `website-seo-optimization`, `liquid-glass-design`.
- Ninguna vista llama a `fetch`. Tokens solo en memoria. Sin secretos en el cliente. Datos ficticios en mocks y tests.
- Antes de terminar un cambio: `bun run typecheck && bun run test && bunx vite build` en verde.

# Intelligence website

Alcance y reglas de contenido: `AGENTS.md`. Estado, pendientes y contrato del formulario: `docs/PLAN.md`. Este repo es solo el sitio público; el prototipo de la app vive en la rama `feat/phases-2-4`.

- Solo Preact 11 + `@preact/signals` + `preact-router`, TypeScript estricto, Vite. Ningún otro framework.
- Bun es el gestor de paquetes. Comandos: `bun run dev`, `bun run dev:mock`, `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`, `bun run check:dist`, `bun run test:e2e`, `bun run test:visual:update`.
- Skills del proyecto en `.claude/skills/`. Carga la que aplique antes de trabajar: `intelligence-design-system`, `marketing-copy-integrity`, `website-seo-optimization`, `public-form-engineering`, `preact-accessibility`, `website-performance`, `liquid-glass-design`. `preact-architecture` y `preact-website-development` describen el prototipo de la app.
- Todo envío de formulario pasa por `src/core/forms.ts`. Título y descripción de cada página: `src/pages/meta.ts`.
- El sitio no promete funciones, fechas ni precios sin confirmar. Sin secretos en el cliente. Datos ficticios en mocks y tests.
- Antes de terminar un cambio: `bun run lint && bun run typecheck && bun run test && bunx vite build` en verde.

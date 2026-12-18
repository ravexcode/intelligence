# AGENTS.md

Guidance for coding agents working in this repository.

## Project

Intelligence frontend: the marketing site, auth screens and product workspace for
the Intelligence platform. Static Astro output with Preact islands.

## Tooling

- **Bun** is the package manager and runner. Never use npm, yarn or pnpm.
  - `bun install`, `bun run <script>`, `bunx <pkg>`, `bun <file>`.
- TypeScript is strict (`astro/tsconfigs/strict`); `@/*` maps to `src/*`.
- Do not commit `node_modules/`, `dist/`, `.astro/`, `.env` or generated test
  reports.

## Commands

```bash
bun install
bun run dev        # http://localhost:4321
bun run build
bun run preview
bun run check      # astro check (types + templates)
```

## Architecture

```text
src/
  components/          Astro UI (Logo, Icon, nav, footer)
  components/islands/  Preact islands (BlackHole, ActivityChart, auth/user/product widgets)
  data/site.ts         Navigation, landing page facts, workspace data collections
  layouts/             Base, Marketing, App (sidebar) and Auth layouts
  lib/api.ts           Typed client for the Express backend in ../backend
  pages/               Astro routes (landing, auth, dashboard, user, legal, product)
  scripts/             Client-side scripts (Lenis smooth scroll)
  styles/              Global design tokens and shared UI primitives
```

- `.astro` files handle routing, layout and static markup.
- Interactive UI goes in `components/islands/` as Preact (`.tsx`) islands and is
  hydrated from an Astro page with a `client:*` directive.
- Backend calls go through `src/lib/api.ts`; the base URL comes from
  `PUBLIC_API_URL` (see `.env.example`).

## Conventions

- Match the existing dark "liquid glass" design system in `src/styles/global.css`.
  Use its tokens and primitives instead of hard-coded colors or spacing.
- Keep islands small and focused; prefer Astro for anything static.
- Import icons from `lucide-preact`.
- Use `import type` for type-only imports.
- Comments and identifiers in English; user-facing copy follows the language of
  the surrounding page.

## Skills

Installed agent skills live in `.agents/skills/` (Astro and Three.js). Read the
relevant `SKILL.md` before working in that area.

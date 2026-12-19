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
bun run typecheck  # astro check (types + templates)
bun run test       # Jest unit tests
bun run test:e2e   # Playwright end-to-end tests
```

## Architecture

```text
src/
  components/          Astro UI (Logo, Icon, nav, footer)
  components/islands/  Preact islands (BlackHole, auth and product widgets)
  components/islands/app/  Workspace views, one per section
  data/site.ts         Navigation, landing page facts, workspace data collections
  layouts/             Base, Marketing, App (sidebar) and Auth layouts
  i18n/                English and Spanish copy, locale paths
  lib/api.ts           Typed client for the Express backend in ../backend
  lib/scene.ts         Workflow steps to and from Excalidraw scenes
  lib/session.ts       Session, selected workspace, sign-in redirects
  pages/               Astro routes (landing, auth, dashboard, user, legal, product)
  scripts/             Client-side scripts (Lenis smooth scroll)
  styles/              Global design tokens and shared UI primitives
```

- `.astro` files handle routing, layout and static markup.
- Interactive UI goes in `components/islands/` as Preact (`.tsx`) islands and is
  hydrated from an Astro page with a `client:*` directive.
- Backend calls go through `src/lib/api.ts`; the base URL comes from
  `API_URL` (see `.env.example`) and is injected by `BaseLayout.astro`, not
  exposed as a `PUBLIC_*` client variable.

## Conventions

- Match the existing dark "liquid glass" design system in `src/styles/global.css`.
  Use its tokens and primitives instead of hard-coded colors or spacing.
- The workspace and `/get-started` use the `.app-ui` theme in `src/styles/app.css`,
  which overrides those tokens to follow the Penpot dashboard design.
- Keep islands small and focused; prefer Astro for anything static.
- Import icons from `lucide-preact`.
- Use `import type` for type-only imports.
- Comments and identifiers in English.
- Every user-facing text goes through `t('English text')` and needs a Spanish entry
  in `src/i18n/es-pages.ts` (pages) or `src/i18n/es-app.ts` (islands);
  `test/i18n.test.ts` fails when one is missing. Wrap internal links in `l('/path')`.
- Every page is also served under `/es` by the integration in `astro.config.mjs`.
  Islands receive the locale as a `lang` prop.

## Testing

- `bun run typecheck` → `astro check`.
- `bun run test` → Jest (`ts-jest` ESM preset, jsdom environment). Unit tests live
  in `test/`. Despite the generic Bun guidance in `CLAUDE.md`, this repository
  uses Jest for unit tests and Playwright for E2E; follow the `package.json`
  scripts.
- `bun run test:e2e` → Playwright, tests in `e2e/`. The config builds the site and
  serves it with `astro preview --ignore-lock`. Install the browser once with
  `bunx playwright install chromium`.

## Skills

Installed agent skills live in `.agents/skills/` (Astro and Three.js). Read the
relevant `SKILL.md` before working in that area.

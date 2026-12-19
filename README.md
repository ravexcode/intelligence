# Intelligence Frontend

[![CI](https://github.com/ravexcode/intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/ravexcode/intelligence/actions/workflows/ci.yml)

Astro + Preact frontend for Intelligence: the workflow, agent and code-review platform.

## Stack

- **Astro 7** for routing, layouts and static content
- **Preact 11** islands for interactive UI (auth forms, charts, filters, pricing toggle)
- **Three.js** for the raymarched black hole on the landing page
- **CSS scroll-driven animations** for the landing page reveals
- **bun** as package manager and runner (never npm / npx)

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

## Environment

Copy `.env.example` to `.env`:

```env
API_URL=http://localhost:3000/api/v1
```

`API_URL` is read server-side by `BaseLayout.astro` and injected into the page as
a meta tag, so it is not exposed through Astro's `PUBLIC_*` convention. The
browser still needs the endpoint to call the API, so it is visible in the served
HTML.

Production deploys run on Netlify: `netlify.toml` sets `API_URL` to the deployed
Vercel backend for the build.

`src/lib/api.ts` is a typed client for the Express backend in `../backend`
(`/auth/register`, `/auth/login`, `/auth/me`). Workspace data endpoints are not
connected yet, so workspace views start empty and do not include seeded records.

## Structure

```text
src/
  components/          Astro UI (Logo, Icon, nav, footer)
  components/islands/  Preact islands (BlackHole, ActivityChart, auth/user/product widgets)
  data/site.ts         Navigation, landing page facts, empty workspace data collections
  layouts/             Base, Marketing, App (sidebar) and Auth layouts
  lib/api.ts           Backend API client
  pages/
    index.astro        Landing (Three.js black hole, product sections, roadmap)
    auth/              signin, signup, recovery, verify
    dashboard/         index + [section] (workflows, runs, agents, kanban, repositories, erd, approvals, usage)
    user/              settings, profile, profiles, search
    legal/             terms, privacy
    product/           pricing, about, mcp
    404.astro, 500.astro
  styles/global.css    Design tokens and shared UI primitives
.agents/skills/        Installed agent skills (astro, threejs-*)
```

## Design

Dark "liquid glass" system: near-black surfaces, blurred translucent panels,
thin white borders, large Space Grotesk display type, Inter for UI and JetBrains
Mono for metadata. The orange accent is reserved for live state and primary
emphasis. Landing is cinematic; dashboard is restrained and functional.

## Testing

- **Typecheck** runs `astro check` over `.astro`, `.ts` and `.tsx` sources.
- **Unit tests** use Jest with `ts-jest` (ESM) and a jsdom environment. Tests live
  in `test/` and can cover both plain modules and Preact islands.
- **End-to-end tests** use Playwright. Tests live in `e2e/` and run against the
  built site served by `astro preview` (Playwright starts it automatically).

Install the browser once before running E2E locally:

```bash
bunx playwright install chromium
```

## Notes

- Workspace data collections remain empty until their backend endpoints are connected.
- Astro output is static by default. To run data endpoints at the edge, add an
  adapter (`@astrojs/vercel`, `@astrojs/cloudflare`, …) and server endpoints
  under `src/pages/api/`.
- Agent and contributor conventions live in [`AGENTS.md`](./AGENTS.md).

## License

Read-only license © 2026 Ravexcode. See [`LICENSE`](./LICENSE) for the full
terms: the code may be read and studied, but copying, modifying, running or
redistributing it requires written permission.

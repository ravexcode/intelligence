# AGENTS.md — Intelligence by Ravexcode frontend

## 1. Project scope

This repository contains the **Intelligence web application**: the authenticated client for projects, repositories, issues, workflows, reviews, services, activity and settings.

The specification lives in `PREPARATIONS.md`. The plan, decisions and open gaps live in `docs/PLAN.md`. The API contract is owned by the backend repository.

### Out of scope

- The public marketing website (landing, product, roadmap, early-access form, legal pages). An earlier version of this file specified it; that specification remains in the git history. Where that website lives is an open decision.
- Backend, database and API behavior. The app consumes the API and does not redefine it.

If a request falls outside this scope, do not implement it implicitly. Flag the conflict for clarification.

## 2. Fixed technical decisions

These decisions are requirements, not suggestions:

- Language: strict TypeScript.
- UI framework: **Preact only**.
- Component model: functional Preact components.
- Local state: Preact hooks such as `useState`, `useEffect`, and `useMemo`.
- Shared state: Preact Signals or Preact context when genuinely needed.
- Build tool: Vite using the Preact preset, with versions pinned in the repository.
- Routing: Preact Router, with a dedicated URL for each view.
- Code splitting: lazy-load views using Preact's supported lazy-loading mechanism.
- Design system: Intelligence V3.2.
- Typography: Inter for general text; Mono for figures and tabular data.
- Main colors: Signal Red `#E10600` over Void `#010101`.
- Visual treatment: restrained liquid glass over a near-black background.
- Brand mark: the approved vectorized slanted logo, used according to its approved variants.
- Code ownership: Claude Code is the only agent authorized to write or modify implementation code.
- Review ownership: Codex reviews changes. Codex can block a merge for critical findings. Codex and Muse verify relevant security, scope, and content-integrity requirements.

Do not introduce React, Angular, Next.js, Vue, Svelte, or another frontend framework. Do not add a second state-management framework. Do not replace Preact Router or the Vite Preact setup without an explicit change to the project specification.

Use the package manager and exact dependency versions already pinned in the repository. Do not install global tools or silently upgrade the toolchain.

## 3. Repository and implementation principles

Organize code by domain, not by file type:

```text
src/
  main.tsx, app.tsx, routes.tsx, config.ts
  core/            # API client, session, permissions, query cache, errors
  shared/          # Reusable hooks and view helpers
  design-system/   # V3.2 tokens, primitives, and Preact components
  layout/          # App shell and navigation
  auth/ onboarding/ projects/ issues/ workflows/ reviews/ services/ activity/ settings/
  mocks/           # Fictional API for local development and tests
test/
  unit/ integration/ accessibility/ e2e/
```

- No view calls `fetch`. Every request goes through `core/api.ts` and the domain's `api.ts`.
- A domain must not import another domain's views or components. Sharing data hooks through `api.ts` is allowed.
- Never invent an API field, endpoint or capability. When the API does not offer something, say so in the interface and record it in `docs/PLAN.md`.
- Component-local state uses Preact hooks. Shared state uses Preact Signals or Preact context.
- Extract abstractions when they remove real duplication; do not create layers without a use case.

## 4. Content accuracy

- Never present an unbuilt feature as available.
- Never invent a date, release commitment, price, plan, customer, testimonial, metric or integration status.
- Copy is direct and specific, in Spanish. Follow `.claude/skills/marketing-copy-integrity`.

## 5. Environment and configuration

- The README documents the exact start, stop, mock and test commands.
- Every Vite-exposed variable is public. Never put secrets, API keys, credentials, private tokens or signing keys in client variables.
- Do not hardcode staging or production endpoints. The API URL comes from `VITE_API_URL`.
- Fail clearly when required public configuration is missing, naming the variable and never printing values.
- Use fictitious data only in fixtures, mocks and tests. The mock API never reaches the production bundle.

## 6. Open decisions — do not invent answers

| Open decision | Interim rule |
|---|---|
| Where the public marketing website lives | Do not add its pages here. |
| Production API URL | Configure it by environment variable. Do not write a presumed URL in code. |
| Linter | None is installed yet. Adding one needs an explicit decision on the tool. |
| Visual regression tests | Not in place yet. Review screenshots by hand on visual changes. |

## 7. Design system V3.2

The Brand Guidelines V3.2 and the tokens below are the source of truth. Components must not invent colors, fonts, radii, or spacing values outside this system without an explicit design-system decision.

### Color usage

Target color ratio: **52 · 24 · 14 · 10** — 52% Void, 24% Graphite 700, 14% Paper, and 10% Signal Red.

| Token | Name | Value | Usage |
|---|---|---|---|
| `bg-0` | Void | `#010101` | Main app background |
| `bg-1` | Elevated | `#171615` | Elevated panels |
| `accent` | Signal Red | `#E10600` | Primary accent and primary action |
| `ink` | Paper | `#F3F1EC` | Main text on dark backgrounds |
| `border` | — | `#242220` | Base panel borders and dividers |
| `border-strong` | — | `#3A3835` | Control borders and stronger separation |
| `panel-base` | — | `#0B0A09` | Solid base beneath glass surfaces |

Page background: linear gradient at 168° from `#080707` to `#010101` at 52%, then to `#050303`, with subtle radial Signal Red glows.

Text colors on dark backgrounds:

- Secondary text: `#BFBDB9`.
- Muted text and specifications: `#A3A19D`.

Color scales:

| Scale | Values |
|---|---|
| Paper | 50 `#F3F1EC`, 100 `#EDEBE6`, 200 `#D9D7D2`, 300 `#BFBDB9`, 400 `#A3A19D`, 500 `#74726D`, 600 `#4F4D49`, 700 `#33312E`, 800 `#1A1917`, 900 `#010101` |
| Graphite | 50 `#F8F7F4`, 100 `#ECEBE8`, 200 `#D9D7D4`, 300 `#BFBDBB`, 400 `#A3A19F`, 500 `#74726E`, 600 `#4F4D4A`, 700 `#2E2C2A`, 800 `#171615`, 900 `#010101` |
| Crimson | 50 `#FEF3F2`, 100 `#FFE3DF`, 200 `#FFC8C3`, 300 `#FF8A80`, 400 `#FF4D42`, 500 `#E8261A`, 600 `#E10600`, 700 `#B00500`, 800 `#7A0300`, 900 `#4D0200` |

Use Crimson 600 (`#E10600`) as the main accent, Crimson 400 (`#FF4D42`) for brighter text/details on dark backgrounds, and Crimson 200 (`#FFC8C3`) for the logo's secondary shape. Never use pure `#000000`. Do not introduce another accent color.

### Typography

- Inter: all general text.
- Mono: figures and tabular data.

| Style | Size | Weight | Tracking | Usage |
|---|---:|---:|---|---|
| Display H1 | 44pt | 800 | `-0.04em` | Main page headline |
| Section Heading | 16pt | 700 | `-0.03em` | Section heading |
| Interface Body | 11.5pt | 400 | — | Interface copy, line-height 1.65 |
| Meta | 9pt | 700 | `+0.18em` | Uppercase labels in `#FF4D42` |
| Eyebrow | 8.5pt | 700 | `+0.22em` | Section labels in `#A3A19D` |

Use responsive sizing where needed while preserving the hierarchy and visual intent. Do not interpret the design-system values as permission to make mobile text unreadable.

### Liquid glass, radius, and spacing

Glass surfaces are translucent over the near-black background, with a very subtle white gradient, a light upper edge, and background blur.

| Property | Value |
|---|---|
| Panel background | Very subtle white gradient, ending with Signal Red at 4% |
| Panel border | `1px solid rgba(255, 255, 255, 0.16)` |
| Glass panel radius | `18px` |
| Panel blur | `blur(18px) saturate(1.5)` |
| Surface blur | `blur(12px) saturate(1.4)` |
| Button blur | `blur(10px) saturate(1.4)` |

Radius tokens:

- `4px`: keycap.
- `8px`: button.
- `12px`: panel.
- `18px`: glass panel.
- `999px`: pill and chip.

Spacing uses a **4px base**: 4, 8, 16, 24, 32, and 48px. Use 24px as the reference spacing between content blocks.

Maintain the brand DNA: Quiet 38%, Engineered 84%, Dark 16%, Sharp 82%. Avoid visual noise, soft/indistinct geometry, or unnecessarily bright surfaces.

### Logo rules

The approved logo is the vectorized slanted mark: primary shape in Signal Red `#E10600`, secondary parallelogram in Crimson 200 `#FFC8C3`, on a transparent background.

| Mode | Background | Primary shape | Secondary shape |
|---|---|---|---|
| Graphite | `#010101` | `#E10600` | `#FFC8C3` |
| Crimson | `#E10600` | `#F3F1EC` | `#FFC8C3` |
| Paper | `#F3F1EC` | `#E10600` | `#FF4D42` |

- Use the approved vector SVG, never the original black-background PNG in the app.
- The 4096×4096 transparent PNG is for uses outside the app only.
- Header, favicon, and empty states use the same SVG with the appropriate approved mode.
- Minimum on-screen logo size: 48px.
- Minimum clear space: the width of the parallelogram on each side.
- Never distort, rotate, or recolor outside the three approved surface modes.
- Do not place the logo over photographs or unrelated gradients.

### Base UI primitives

Build the shared primitives before building views:

- Primary, Secondary, and Ghost pill buttons, each with hover, focus, active, disabled, and loading states.
- Glass panel, elevated panel, card, and divider.
- Input, textarea, select, checkbox, and search field, with visible labels and associated errors.
- Modal, menu, toast, and confirmation components.
- Reusable skeleton, applicable empty state, and error block.
- Shared header with navigation.

Only build primitives that a view needs.

## 8. View states

Every view implements loading, empty, error, no permission, expired session and success. No view may fail into a blank screen.

- Loading uses a skeleton that matches the final content and avoids layout shifts.
- Errors show a safe message, the error code and a retry when appropriate. Never show stack traces, internal URLs, tokens or raw response bodies.
- Forms prevent duplicate submissions, keep entered values after an error and point to the field that failed.

## 9. Client security and privacy

- Access and refresh tokens live in memory only. Never write them to `localStorage`, `sessionStorage`, cookies, URLs or logs.
- The only login data in `sessionStorage` is the OAuth `state`, the single-use PKCE verifier and the return path. They are removed on return.
- Hiding a control is never the protection. The API checks every permission, and the interface handles a `403`.
- Switching organization clears lists, filters and cache.
- Render user and GitHub content as text, never as HTML. External links use `rel="noopener noreferrer"`.
- Never log issue, comment or response contents.
- Security headers and the Content Security Policy live in `vercel.json`. Verify them in the deployed environment.
- Audit dependencies on each change; critical vulnerabilities block merge.

## 10. Accessibility

Accessibility is a release gate from the first phase.

- Meet WCAG AA contrast for all text and controls on Void and glass panels. Verify actual rendered combinations, not approximate token pairs.
- Keep a visible focus indicator on every interactive element. Never remove focus outlines without a visible replacement.
- Support complete keyboard navigation through header, navigation, tables, forms, links, menus, and dialogs.
- Use semantic HTML elements and a logical heading hierarchy.
- Associate every form control with a label. Associate field errors with their inputs and announce submission outcomes to assistive technology.
- Every icon-only control must have an accessible name. Avoid controls represented only by an unexplained glyph.
- Respect `prefers-reduced-motion`; disable glass animations and transitions when requested.
- Ensure all views remain usable at 200% zoom without horizontal scrolling.
- Do not communicate state through color alone.

## 11. Performance

- Lazy-load each route.
- `bun run check:dist` enforces the gzip budget: entry 30 kB, each route chunk 25 kB, total CSS 20 kB. A change that exceeds it must be justified and reviewed before merge.
- Paginate long lists with the API and virtualize from 200 rows.
- Keep dependencies few and client JavaScript lean.

## 12. Testing requirements

| Test type | Required coverage |
|---|---|
| Unit | Components, hooks, session, permissions, validation and safe error mapping. |
| Integration | Every view with fictitious API responses, in all its states. |
| E2E | Sign in, project, issue, workflow, review, approval and ready, against the mock API. |
| Accessibility | Keyboard, focus, contrast, semantics, reflow at 200% zoom and axe on the main views. |
| Client leakage | Built assets, browser storage, cookies, URL and console contain no secret or token. |

Use the test tools already pinned in the repository. A failure in functionality, accessibility or leakage blocks merge.

## 13. Agent responsibilities and review gates

### Claude Code — implementation owner

- Claude Code is the only agent authorized to write or modify code in this repository.
- Implement only within the scope and fixed technology decisions.
- Run relevant checks and report exactly what was run and what passed or failed.

### Codex — reviewer and merge gate

- Review every change before merge.
- Block merge for critical security, scope, accessibility, content-accuracy or correctness findings.
- Check that no unconfirmed capability, date, price or promise has entered the copy.
- Check view states, permissions, accessibility, performance budgets and test coverage.

### Muse — additional verification

Where available, Muse verifies client leakage, scope boundaries and content accuracy. Muse does not override the code-ownership rule or Codex's review gate.

### Continuous integration

The pipeline runs strict typecheck, tests, production build, bundle and leakage checks, browser and accessibility tests, secret scan and dependency audit. Lint joins it when a linter is chosen. No failing check reaches the main branch.

## 14. Definition of done

- It stays within scope and uses the pinned toolchain only.
- `bun run typecheck && bun run test && bun run build && bun run check:dist` pass, and `bun run test:e2e` when a flow or layout changes.
- It follows V3.2 and the logo rules.
- It includes every applicable view state, works on mobile and at 200% zoom, and passes keyboard checks.
- It exposes no secret, token or private data, and invents no capability, date, price or promise.
- Claude Code reports the checks, and Codex completes the required review.

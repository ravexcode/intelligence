# AGENTS.md — Intelligence by Ravexcode Website

## 1. Project scope

This repository contains **only the public website** for Intelligence by Ravexcode. It explains the project, communicates its current status, and captures visitor interest before the SaaS product exists.

The website is a public marketing and information surface. It is not the Intelligence application.

### Explicitly out of scope

Do not design, scaffold, or implement any product-app functionality in this repository:

- No product dashboard, workspace, or daily-use application screens.
- No product login, user sessions, account registration, roles, or application permissions.
- No issue-management, repository-management, GitHub Workflow, review, merge, or project-management interfaces.
- No private user data or authenticated application routes.
- No app shell, app navigation, or components intended for a future application.

The future application must have its own specification and repository decisions. Nothing in this website specification defines or constrains that future application.

If a request appears to introduce app functionality, treat it as out of scope. Do not implement it implicitly; flag the scope conflict for clarification.

## 2. Product context and website goal

**Intelligence by Ravexcode** is a SaaS in preparation for developing applications with AI. Its intended problem space includes registering issues, managing GitHub Workflows, and managing projects with one or more repositories.

The go-to-market strategy is to validate interest and communicate the project before building the product. The website must help a visitor understand, in under one minute:

1. What Intelligence is.
2. Who it is for.
3. What problem it intends to solve.
4. What stage the project is actually in.
5. How to register interest in early access.

The website must communicate the real state of the project. Do not present planned, proposed, or unbuilt functionality as available.

## 3. Fixed technical decisions

These decisions are requirements, not suggestions:

- Language: strict TypeScript.
- UI framework: **Preact only**.
- Component model: functional Preact components.
- Local state: Preact hooks such as `useState`, `useEffect`, and `useMemo`.
- Shared state: Preact Signals or Preact context when genuinely needed.
- Build tool: Vite using the Preact preset, with versions pinned in the repository.
- Routing: Preact Router, with a dedicated URL for each public page.
- Code splitting: lazy-load pages using Preact's supported lazy-loading mechanism.
- Design system: Intelligence V3.2.
- Typography: Inter for general text; Mono for figures and tabular data.
- Main colors: Signal Red `#E10600` over Void `#010101`.
- Visual treatment: restrained liquid glass over a near-black background.
- Brand mark: the approved vectorized slanted logo, used according to its approved variants.
- Code ownership: Claude Code is the only agent authorized to write or modify implementation code.
- Review ownership: Codex reviews changes. Codex can block a merge for critical findings. Codex and Muse verify relevant security, scope, and content-integrity requirements.

Do not introduce React, Angular, Next.js, Vue, Svelte, or another frontend framework. Do not add a second state-management framework. Do not replace Preact Router or the Vite Preact setup without an explicit change to the project specification.

Use the package manager and exact dependency versions already pinned in the repository. Do not install global tools or silently upgrade the toolchain.

## 4. Repository and implementation principles

Organize code by public page and shared website capability, not by generic file type.

Target structure:

```text
src/
  main.tsx                 # Mount Preact on the root element
  app.tsx                  # Root component, routes, and shared site layout
  routes.tsx               # Public routes and lazy page loading
  core/
    forms.ts               # Centralized public-form validation and submission
  shared/                  # Reusable components, hooks, and framework-neutral utilities
  design-system/           # V3.2 tokens, primitives, and Preact components
  layout/                  # Header, navigation, footer, and logo
  pages/
    home/                  # Main landing page
    producto/              # Product concept and problem statement
    roadmap/               # Public project roadmap and status
    acceso-anticipado/     # Public interest / early-access form
    legal/                 # Website privacy and terms pages
  assets/
    logo/                  # Approved vector logo and favicon assets
  config.ts                # Public environment configuration

test/
  unit/                    # Preact components, hooks, and form validation
  integration/             # Pages using mock form-submission responses
  e2e/                     # Public navigation and form submission
  accessibility/           # Keyboard, focus, contrast, and screen-reader checks
```

The exact file layout may evolve, but preserve these boundaries:

- A page must not import another page's implementation. Pages share reusable UI through `shared`, `design-system`, or `layout`.
- All form submissions go through `core/forms.ts`. Never implement one-off submission logic inside a page component.
- Components are functional Preact components.
- Component-local state uses Preact hooks. Shared state uses Preact Signals or Preact context, not a store from another framework.
- No API or external-service behavior beyond the explicitly approved public interest form.
- No database access from the browser.
- No product-app routes, screens, or components.
- Keep components small and semantic. Extract abstractions when they remove real duplication or clarify responsibility; do not create abstraction layers without a use case.

## 5. Public routes

The website may expose only these defined public routes:

| Route | Page | Purpose |
|---|---|---|
| `/` | Home / landing | Explain Intelligence, intended audience, current stage, and the early-interest CTA. Show a coming-soon version while the full website is not ready. |
| `/producto` | Product | Explain the problem, proposal, and intended outcomes without claiming unconfirmed features. |
| `/roadmap` | Public roadmap | Communicate project phases from January through June 2027, with the stated target close of June 30, 2027. Do not turn roadmap targets into guaranteed product availability. |
| `/acceso-anticipado` | Early access | Explain the public interest form, what information is collected, why it is collected, and the submission result. |
| `/privacidad` | Privacy | Explain how website data is collected and handled, especially data submitted through the interest form. |
| `/terminos` | Terms | State the terms governing use of the public website. |
| `/*` | 404 | Explain that the requested page was not found and link back to the home page. |

Every page must have a page-specific title, description, and primary heading. Keep URLs clean and stable.

The header and footer are shared across public pages. Include navigation to the public pages, legal links, and the site's single primary call to action.

### CTA policy

The single primary call to action throughout the website is to register interest through the early-access form.

Do not add a product login, app entry point, account-registration flow, or CTA implying that the SaaS can already be used.

## 6. Content accuracy and claims control

Content integrity is a release requirement.

- Never claim that an unbuilt feature is available.
- Never invent a launch date, release commitment, price, plan, customer, testimonial, metric, integration status, or product capability.
- Distinguish clearly between current state, work in progress, intended direction, and future possibility.
- The public roadmap may show the specified January–June 2027 project phases and June 30, 2027 target close, but must not imply guaranteed availability of the app or a confirmed commercial launch.
- Do not publish a FAQ answer unless the answer is confirmed by project materials.
- Do not use fabricated screenshots of an application that has not been designed.
- Do not use product UI mockups that could mislead visitors into believing the app exists.
- When source material does not confirm a claim, omit it or mark it as undecided. Do not fill gaps with assumptions.
- Keep the landing page focused: a visitor should understand the project and its actual stage in less than one minute.

Copy should be direct, specific, and consistent with the approved project positioning. Avoid empty superlatives and unsupported claims such as "the best", "fully automated", or "available now".

## 7. Environment and configuration

The website must run locally with one documented start command and one documented stop command. Keep the exact commands in the repository README.

Provide a local mock mode so the public interest form and its states can be tested without depending on an external service for every change.

Public client configuration may contain only values that are safe to expose in the browser. Expected configuration categories:

- Public URL of the interest-form endpoint or receiving service, once confirmed.
- Environment name: local, staging, or production.
- Public client-error reporting destination, provided it receives no sensitive data.

Rules:

- Every Vite-exposed environment variable is public. Never put secrets, API keys, service credentials, private tokens, or signing keys in client variables.
- Do not hardcode staging or production endpoints in page components.
- If the form destination has not been confirmed, use a test/mock destination. Do not publish an active form that collects real visitor data until the receiving destination and handling process are confirmed.
- Fail clearly in development when required public configuration is missing. Never print secret values; there should be no client secrets to print.
- Use fictitious data only in fixtures, mocks, and tests.

## 8. Open decisions — do not invent answers

The following decisions remain open. Continue work that does not depend on them, and keep dependent behavior behind configuration or a documented placeholder.

| Open decision | What it blocks | Interim rule |
|---|---|---|
| Production hosting | Public deployment and hosting setup | Define local and staging environments without assuming a provider. |
| Final website domain | Public links, SEO canonical URLs, and confirmation emails | Use the staging URL; do not publish a presumed final domain. |
| Interest-form destination | Where real submissions are delivered | Build and test against a mock/test destination; do not collect real leads until confirmed. |
| Applying V3.2 across every repository asset | Consolidation of shared tokens, templates, and logo | New website work uses V3.2 only; do not mix older v3 values into new components. |
| Typography of the already-merged PR #12 landing headings | Whether those headings remain Poppins or move to Inter | Inter is authoritative for this website. Do not modify that landing until the decision is made. |
| When the application will be designed | Any app route, screen, or workflow | Completely outside this website scope. |

Do not silently resolve these decisions in code, copy, metadata, or deployment configuration.

## 9. Design system V3.2

The Brand Guidelines V3.2 and the tokens below are the source of truth. Components must not invent colors, fonts, radii, or spacing values outside this system without an explicit design-system decision.

### Color usage

Target color ratio: **52 · 24 · 14 · 10** — 52% Void, 24% Graphite 700, 14% Paper, and 10% Signal Red.

| Token | Name | Value | Usage |
|---|---|---|---|
| `bg-0` | Void | `#010101` | Main website background |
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

- Inter: all general website text.
- Mono: figures and tabular data.

| Style | Size | Weight | Tracking | Usage |
|---|---:|---:|---|---|
| Display H1 | 44pt | 800 | `-0.04em` | Main page headline |
| Section Heading | 16pt | 700 | `-0.03em` | Section heading |
| Interface Body | 11.5pt | 400 | — | Website copy, line-height 1.65 |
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

- Use the approved vector SVG, never the original black-background PNG in the website.
- The 4096×4096 transparent PNG is for uses outside the website only.
- Header, favicon, and empty states use the same SVG with the appropriate approved mode.
- Minimum on-screen logo size: 48px.
- Minimum clear space: the width of the parallelogram on each side.
- Never distort, rotate, or recolor outside the three approved surface modes.
- Do not place the logo over photographs or unrelated gradients.

### Base UI primitives

Build the shared primitives before building out the public pages:

- Primary, Secondary, and Ghost pill buttons, each with hover, focus, active, disabled, and loading states.
- Glass panel, elevated panel, card, and divider.
- Input, textarea, select, checkbox, and search field, with visible labels and associated errors.
- Modal, menu, toast, and confirmation component where the public website needs them.
- Reusable skeleton, applicable empty state, and error block.
- Shared header with navigation and footer with legal links.
- Shared CTA block leading to the early-access form.

Only build primitives that are needed by the public website. Do not create app-specific controls or components.

## 10. Public page states

Every page/component must implement the states that apply to its behavior. No page may fail into a blank screen.

| State | Required behavior |
|---|---|
| Loading | Skeleton matching the final content shape; avoid layout shifts. |
| Empty | Branded, direct explanation and a useful next action when a section depends on content. |
| Error | User-facing message without internal data, a readable error code where useful, and retry when appropriate. |
| Form submitting | Disable submit and show progress; prevent duplicate submissions. |
| Form error | Preserve entered values, identify the specific invalid/failed field, and explain correction or retry. |
| Form success | Clear confirmation. Do not promise a response time, launch date, or access that has not been confirmed. |

Never show stack traces, internal URLs, tokens, raw service response bodies, or implementation details in user-facing errors.

## 11. Public interest / early-access form

The only visitor data collected by the website is the information needed by the interest / early-access form. Keep collection minimal.

- Centralize validation, submission, cancellation, and error mapping in `core/forms.ts`.
- Validate required fields and formats in the browser and again at the receiving service.
- Prevent duplicate submissions while a request is pending.
- Never show raw error text from the receiving service. Map failures to clear, safe messages.
- Preserve form values after submission errors.
- Cancel an in-flight submission when leaving the relevant page/view where cancellation is supported and appropriate.
- Do not request information needed only by a future product account.
- Add proportionate anti-spam protection without unnecessary friction for genuine visitors.
- Do not log form contents or raw form responses in production code.
- Use fictitious submissions in local development and tests.
- Do not activate real lead collection until the receiving destination and handling process are confirmed.

A successful form response must mean only that the submission was accepted by the configured receiver. Do not imply that acceptance guarantees an invitation, product access, a launch date, or a personal response unless that promise is separately confirmed.

## 12. Client security and privacy

The website is public and does not manage user sessions or private user data.

- No secrets, tokens, API keys, credentials, or signing keys in source code, client environment variables, build output, logs, visible errors, or analytics.
- No login, session, or token storage. Do not add `localStorage` or `sessionStorage` for authentication; there is no authentication scope in this website.
- Do not log submitted form content or raw receiving-service responses.
- Render user- and third-party-provided text as text, not executable HTML.
- If third-party HTML is ever necessary, require explicit sanitization and review before rendering it.
- External links must use safe link attributes when opened in a new tab (including `rel="noopener noreferrer"` as applicable).
- Verify security headers and Content Security Policy in the deployed environment, not only locally.
- Audit dependencies on each change; critical vulnerabilities block merge.
- Do not add analytics that expose form content or personal data. Any analytics decision must be explicit and privacy-reviewed.
- Privacy copy must describe the actual fields collected and actual handling. Do not publish speculative practices or unsupported legal claims.

## 13. Accessibility

Accessibility is a release gate from the first phase.

- Meet WCAG AA contrast for all text and controls on Void and glass panels. Verify actual rendered combinations, not approximate token pairs.
- Keep a visible focus indicator on every interactive element. Never remove focus outlines without a visible replacement.
- Support complete keyboard navigation through header, navigation, forms, links, CTAs, menus, and dialogs.
- Use semantic HTML elements and a logical heading hierarchy.
- Associate every form control with a label. Associate field errors with their inputs and announce submission outcomes to assistive technology.
- Every icon-only control must have an accessible name. Avoid controls represented only by an unexplained glyph.
- Respect `prefers-reduced-motion`; disable glass animations and transitions when requested.
- Ensure all primary pages remain usable at 200% zoom without horizontal scrolling.
- Do not communicate state through color alone.

## 14. Performance, responsive behavior, and SEO

The website is mobile-first. It must work well on phones, not merely shrink a desktop layout.

- Lazy-load each public route using Preact-supported lazy loading.
- Set and enforce a per-route bundle budget in the repository. A change that exceeds it must be justified and reviewed before merge.
- Avoid large assets on the first screen. Use SVG for the logo and suitable optimized formats for other imagery.
- Reserve space for asynchronously loaded content to prevent layout shifts.
- Keep client JavaScript lean and avoid unnecessary dependencies.
- Every public page needs a unique title, meta description, canonical URL only after the final domain is confirmed, and appropriate social-sharing metadata.
- Do not publish a guessed final domain or canonical URL. Use the staging domain until the production domain is confirmed.
- Ensure public routes return appropriate not-found behavior and do not create broken internal links.
- Verify mobile layout, navigation, typography, form usability, and loading performance.

## 15. Testing requirements

The test suite must cover the public website only.

| Test type | Required coverage |
|---|---|
| Unit | Base Preact components, hooks, form validation, and safe error mapping. |
| Integration | Public pages with fictitious form-service responses, including applicable page and form states. |
| E2E | Visit home, navigate to product and roadmap, open early access, submit the form, and verify success/error behavior. |
| Accessibility | Keyboard navigation, focus, contrast, semantics, form labels/errors, and accessible names on primary pages. |
| Visual | Base components and public pages against V3.2 in Graphite and Paper modes where those modes apply. |
| Client leakage | Search built assets, logs, and browser storage for secrets, tokens, and sensitive data; expected result is zero. |
| Scope | Verify that no app route, app view, login, dashboard, product workspace, or app-only component exists in the website. |

Use the test tools already installed and pinned in the repository. Do not introduce a new test framework without explaining why the existing setup cannot meet the requirement and obtaining review.

Accessibility, client-leakage, and scope checks must run on every relevant change, not only before release. A failure in functionality, accessibility, leakage, or scope blocks merge.

## 16. Agent responsibilities and review gates

### Claude Code — implementation owner

- Claude Code is the only agent authorized to write or modify code in this repository.
- Implement only within the website scope and fixed technology decisions.
- Do not delegate implementation to another agent or accept code changes written by another agent as if they were authorized.
- Run relevant checks and report exactly what was run and what passed or failed.

### Codex — reviewer and merge gate

- Review every change before merge.
- Block merge for critical security, scope, accessibility, content-accuracy, or correctness findings.
- Check that no unconfirmed capability, date, price, or promise has entered public copy.
- Check that no app UI or app-specific functionality has entered the website.
- Check that new components include applicable loading, empty, and error states.
- Check responsive behavior, accessibility, performance budgets, SEO metadata, and test coverage.

### Muse — additional verification

Where available, Muse participates in verification of client leakage, public-scope boundaries, and content accuracy. Muse does not override the code-ownership rule or Codex's review gate.

### Continuous integration

The CI pipeline must run the repository's lint, strict typecheck, tests, accessibility checks, client-leakage/scope checks, and production build. No failing check reaches the main branch.

## 17. Implementation phases

The website roadmap runs from January through June 2027, with a target close of June 30, 2027. These are project phases, not a promise that the future app will launch on that date.

### Phase 1 — Foundations and landing

- Create the Preact-only TypeScript/Vite project.
- Establish lazy public routing and centralized form handling.
- Apply V3.2 tokens, typography, glass panels, pill buttons, chips, and shared primitives.
- Add the approved vector logo, favicon, and header.
- Build the coming-soon home page, explaining what Intelligence is and its actual status.
- Build minimum privacy and terms pages.
- Exit condition: a visitor understands the proposal and can submit interest from a phone without errors. If the real form destination is not confirmed, test only with mock data.

### Phase 2 — Complete public website

- Complete Product and public Roadmap pages.
- Complete the early-access form's success, error-preservation, and anti-spam behavior.
- Review SEO and social-sharing metadata on every page.
- Exit condition: all pages navigate without dead routes and pass accessibility AA checks.

### Phase 3 — Content and trust

- Publish content that supports early interest, including an accurate project status and FAQs only where answers are confirmed.
- Improve accessibility and loading states.
- Review mobile performance against the route bundle budget.
- Exit condition: the website can be shared publicly without claiming anything unconfirmed.

### Phase 4 — Hardening and close

- Harden submission errors, 404 behavior, broken links, and final copy.
- Run final client-leakage and scope checks; the repository must still contain no app functionality.
- Exit condition: the website is published, fast, accessible, and accurate about project status by the target close of June 30, 2027, subject to the unresolved hosting/domain/form decisions.

## 18. Definition of done

A change is not done until all applicable items are true:

- It remains within the public-website scope.
- It uses Preact and the pinned Vite/Preact toolchain only.
- TypeScript strict checks pass.
- It follows the V3.2 design system and approved logo rules.
- It does not invent a product capability, date, price, or promise.
- It does not expose secrets, tokens, form contents, or private data.
- It includes applicable loading, empty, error, and form states.
- It works on mobile and at 200% zoom.
- It passes relevant keyboard and accessibility checks.
- It has suitable tests and does not exceed the route bundle budget without approval.
- Relevant lint, typecheck, tests, accessibility, leakage, scope, and build checks pass.
- Claude Code reports implementation checks, and Codex completes the required review.

## 19. Final governing principle

This repository exists to **explain the project and capture interest before the product is built**. Keep the website lightweight, credible, accessible, and visually consistent with V3.2. Be precise about what exists and what is still being prepared. Do not let the website evolve into an unfinished product application. The future app will be specified separately.
